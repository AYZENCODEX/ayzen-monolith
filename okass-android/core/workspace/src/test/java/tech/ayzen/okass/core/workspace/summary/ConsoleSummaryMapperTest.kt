package tech.ayzen.okass.core.workspace.summary

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

class ConsoleSummaryMapperTest {
    private fun map(body: String) = ConsoleSummaryMapper.toDomain(ConsoleSummaryParser.parse(body)!!)

    @Test
    fun aFullAnswerBecomesTheDomainModel() {
        val s = map(summaryBody())!!
        assertEquals("Alpha Coaching", s.workspaceName)
        assertEquals("owner", s.role)
        assertEquals(Counts(42, 5, 3), s.counts)
        assertEquals(Money(11, 48_500, 4, 120_000, 2, 6_000), s.money)
        assertEquals(AttendanceSummary(20, 15, 2, 3, 85), s.attendance)
        assertEquals(MessageStatus(1, 0, 30, 2), s.messages)
        assertEquals(TestSummary(2, 71), s.tests)
        assertEquals(
            listOf(DayPoint(LocalDate.of(2026, 12, 11), 0, null), DayPoint(LocalDate.of(2026, 12, 12), 3500, 90)),
            s.series,
        )
        assertEquals(listOf(AbsenceRow(9, "Sample Student", null, 3, 8)), s.absences)
    }

    @Test
    fun withoutAWorkspaceBlockThereIsNoSummary() {
        assertNull(map("""{"counts":{"students":1}}"""))
        assertNull(map("""{"workspace":{"name":"A"}}"""))
        assertNull(map("""{"workspace":{"role":"owner"}}"""))
    }

    @Test
    fun zeroStaysZeroAndMissingStaysNull() {
        val s = map("""{"workspace":{"name":"A","role":"owner"},"counts":{"students":0},"money":{"duesTotal":0}}""")!!
        assertEquals(0L, s.counts.students)
        assertNull(s.counts.activeBatches)
        assertEquals(0L, s.money.duesTotal)
        assertNull(s.money.collectedThisMonth)
        assertNull(s.messages.failed)
        assertNull(s.tests.thisMonth)
        assertEquals(emptyList<DayPoint>(), s.series)
    }

    @Test
    fun negativeFiguresAreNotBelieved() {
        val s = map(
            """{"workspace":{"name":"A","role":"owner"},"counts":{"students":-1},
                "money":{"duesTotal":-500,"collectedThisMonth":-1},"tests":{"thisMonth":-2,"averagePct":-5}}""",
        )!!
        assertNull(s.counts.students)
        assertNull(s.money.duesTotal)
        assertNull(s.money.collectedThisMonth)
        assertNull(s.tests.thisMonth)
        assertNull(s.tests.averagePercent)
    }

    @Test
    fun noAttendanceRecordedIsNotZeroPresent() {
        for (block in listOf(
            """{"marked":0,"present":0,"late":0,"absent":0,"presentPct":null}""",
            """{"present":3,"late":0,"absent":1,"presentPct":75}""",
            """{"marked":null,"present":3}""",
            "null",
        )) {
            assertEquals(block, AttendanceSummary(null, null, null, null, null), map(summaryBody(attendance = block))!!.attendance)
        }
        assertEquals(
            AttendanceSummary(null, null, null, null, null),
            map("""{"workspace":{"name":"A","role":"owner"}}""")!!.attendance,
        )
    }

    @Test
    fun attendanceWithRecordsKeepsEachFigureThatIsValid() {
        val s = map(summaryBody(attendance = """{"marked":10,"present":8,"late":0,"absent":-1,"presentPct":80}"""))!!
        assertEquals(AttendanceSummary(10, 8, 0, null, 80), s.attendance)
    }

    @Test
    fun aPercentageIsKeptOnlyBetweenZeroAndAHundred() {
        for ((pct, expected) in listOf(0L to 0, 100L to 100, 101L to null, -1L to null, 5_000_000_000L to null)) {
            val s = map(summaryBody(attendance = """{"marked":10,"presentPct":$pct}"""))!!
            assertEquals("$pct", expected, s.attendance.presentPercent)
        }
    }

    @Test
    fun aTestAverageMayPassAHundred() {
        assertEquals(104, map("""{"workspace":{"name":"A","role":"owner"},"tests":{"averagePct":104}}""")!!.tests.averagePercent)
    }

    @Test
    fun aMissingPercentageIsNeverCalculated() {
        val s = map(summaryBody(attendance = """{"marked":10,"present":8,"late":1,"absent":1}"""))!!
        assertNull(s.attendance.presentPercent)
    }

    @Test
    fun seriesPointsThatCannotBeReadAreLeftOut() {
        val s = map(
            """{"workspace":{"name":"A","role":"owner"},"series":[
                {"day":"2026-12-10","collected":1},{"day":"10/12/2026","collected":2},{"day":"2026-02-30","collected":3},
                {"collected":4},{"day":"2026-12-12","collected":5,"attendancePct":150}]}""",
        )!!
        assertEquals(
            listOf(DayPoint(LocalDate.of(2026, 12, 10), 1, null), DayPoint(LocalDate.of(2026, 12, 12), 5, null)),
            s.series,
        )
    }

    @Test
    fun theTrendIsBoundedToTheServersLimit() {
        val points = (1..200).joinToString(",") { """{"day":"2026-01-01","collected":$it}""" }
        val s = map("""{"workspace":{"name":"A","role":"owner"},"series":[$points]}""")!!
        assertEquals(ConsoleSummaryMapper.MAX_SERIES_POINTS, s.series.size)
        assertEquals(1L, s.series.first().collected)
    }

    @Test
    fun absenceRowsNeedEveryRequiredFieldAndAreBounded() {
        val many = (1..50).joinToString(",") { """{"id":$it,"name":"S$it","absences":1,"marked":2}""" }
        val s = map(
            """{"workspace":{"name":"A","role":"owner"},"absences":[
                {"id":1,"name":"Ok","nickname":"  ","absences":0,"marked":4},
                {"name":"No id","absences":1,"marked":1},{"id":2,"name":" ","absences":1,"marked":1},
                {"id":3,"name":"No count","marked":1},{"id":4,"name":"Negative","absences":-1,"marked":1},$many]}""",
        )!!
        assertEquals(AbsenceRow(1, "Ok", null, 0, 4), s.absences.first())
        assertEquals(ConsoleSummaryMapper.MAX_ABSENCES, s.absences.size)
        assertEquals(listOf(1L, 1L, 2L), s.absences.take(3).map { it.studentId })
    }
}
