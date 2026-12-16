package tech.ayzen.okass.core.workspace.summary

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class ConsoleSummaryParserTest {
    private fun parse(body: String) = ConsoleSummaryParser.parse(body)

    @Test
    fun aFullAnswerIsReadFieldForField() {
        val dto = parse(summaryBody())!!
        assertEquals("Alpha Coaching", dto.workspace?.name)
        assertEquals("owner", dto.workspace?.role)
        assertEquals(42L, dto.counts?.students)
        assertEquals(48_500L, dto.money?.duesTotal)
        assertEquals(6_000L, dto.money?.pendingClaimsAmount)
        assertEquals(85L, dto.attendance?.presentPct)
        assertEquals(30L, dto.messages?.sentLast7Days)
        assertEquals(71L, dto.tests?.averagePct)
        assertEquals(2, dto.series?.size)
        assertNull(dto.series?.first()?.attendancePct)
        assertEquals(3500L, dto.series?.last()?.collected)
        assertEquals(9L, dto.absences?.single()?.id)
        assertNull(dto.absences?.single()?.nickname)
    }

    @Test
    fun unknownFieldsAreIgnored() {
        assertNotNull(parse(summaryBody(extra = ""","future":{"a":1},"counts2":[]""")))
    }

    @Test
    fun missingBlocksAreNullNotEmpty() {
        val dto = parse("""{"workspace":{"name":"A","role":"owner"}}""")!!
        assertNull(dto.counts)
        assertNull(dto.money)
        assertNull(dto.attendance)
        assertNull(dto.messages)
        assertNull(dto.tests)
        assertNull(dto.series)
        assertNull(dto.absences)
        assertNull(dto.workspace?.planKey)
    }

    @Test
    fun aNumberOfTheWrongKindIsNullNeverZero() {
        val dto = parse(
            """{"counts":{"students":"42","activeBatches":4.5,"newStudentsThisMonth":null},
                "money":{"duesTotal":true,"openInvoices":[1],"overdueCount":{"a":1}}}""",
        )!!
        assertNull(dto.counts?.students)
        assertNull(dto.counts?.activeBatches)
        assertNull(dto.counts?.newStudentsThisMonth)
        assertNull(dto.money?.duesTotal)
        assertNull(dto.money?.openInvoices)
        assertNull(dto.money?.overdueCount)
    }

    @Test
    fun aRealZeroStaysZero() {
        assertEquals(0L, parse("""{"counts":{"students":0}}""")!!.counts?.students)
    }

    @Test
    fun aTextFieldOfTheWrongKindIsNull() {
        val dto = parse("""{"workspace":{"name":5,"role":null,"planKey":["go"]}}""")!!
        assertNull(dto.workspace?.name)
        assertNull(dto.workspace?.role)
        assertNull(dto.workspace?.planKey)
    }

    @Test
    fun listEntriesThatAreNotObjectsAreSkipped() {
        val dto = parse("""{"series":[1,"x",null,{"day":"2026-12-12","collected":5}],"absences":["a",[],{"id":1,"name":"N"}]}""")!!
        assertEquals(1, dto.series?.size)
        assertEquals(1, dto.absences?.size)
    }

    @Test
    fun aBlockOfTheWrongShapeIsNull() {
        val dto = parse("""{"counts":[],"money":"x","series":{"a":1},"absences":5}""")!!
        assertNull(dto.counts)
        assertNull(dto.money)
        assertNull(dto.series)
        assertNull(dto.absences)
    }

    @Test
    fun aBodyThatIsNotAnObjectIsNull() {
        for (body in listOf("", "not json", "[]", "null", "42", "\"x\"", "<html></html>")) {
            assertNull(body, parse(body))
        }
    }
}
