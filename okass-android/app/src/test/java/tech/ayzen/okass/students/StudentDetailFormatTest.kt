package tech.ayzen.okass.students

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import tech.ayzen.okass.core.workspace.students.AttendanceDay

class StudentDetailFormatTest {
    @Test
    fun aPlainDateIsWrittenWithItsYear() {
        assertEquals("2 Jan 2026", StudentDetailFormat.day("2026-01-02"))
        assertEquals("31 Dec 2025", StudentDetailFormat.day(" 2025-12-31 "))
    }

    @Test
    fun aTimestampIsReadInDhakaNotInUtc() {
        // 18:30 UTC is 00:30 the next day in Dhaka (UTC+6).
        assertEquals("3 Jan 2026", StudentDetailFormat.day("2026-01-02T18:30:00.000Z"))
        assertEquals("2 Jan 2026", StudentDetailFormat.day("2026-01-02T17:59:59Z"))
        // An offset is honoured, whatever the phone's zone is.
        assertEquals("3 Jan 2026", StudentDetailFormat.day("2026-01-03T00:30:00+06:00"))
    }

    @Test
    fun textThatIsNotADateIsShownAsSent() {
        assertEquals("next week", StudentDetailFormat.day("next week"))
        assertEquals("2026-01-02 10:00:00", StudentDetailFormat.day("2026-01-02 10:00:00"))
    }

    @Test
    fun noDateStaysNoDate() {
        assertNull(StudentDetailFormat.day(null))
        assertNull(StudentDetailFormat.day(""))
        assertNull(StudentDetailFormat.day("   "))
    }

    @Test
    fun marksAreWrittenAgainstTheirMaximum() {
        assertEquals("42.5 / 50", StudentDetailFormat.marks(42.5, 50))
        assertEquals("42 / 50", StudentDetailFormat.marks(42.0, 50))
        assertEquals("7.25 / 10", StudentDetailFormat.marks(7.25, 10))
        assertEquals("7.26 / 10", StudentDetailFormat.marks(7.255, 10))
        assertEquals("42.5", StudentDetailFormat.marks(42.5, null))
    }

    @Test
    fun aRealZeroIsNotAMissingPaper() {
        assertEquals("0 / 50", StudentDetailFormat.marks(0.0, 50))
        assertNull(StudentDetailFormat.marks(null, 50))
        assertNull(StudentDetailFormat.marks(null, null))
    }

    @Test
    fun unreadableMarksAreNotInvented() {
        assertNull(StudentDetailFormat.marks(Double.NaN, 50))
        assertNull(StudentDetailFormat.marks(Double.POSITIVE_INFINITY, 50))
    }

    @Test
    fun percentagesKeepOneDecimalAtMost() {
        assertEquals("12.5%", StudentDetailFormat.percent(12.5))
        assertEquals("12.3%", StudentDetailFormat.percent(12.34))
        assertEquals("12.4%", StudentDetailFormat.percent(12.36))
        assertEquals("66.7%", StudentDetailFormat.percent(66.666))
        assertEquals("40%", StudentDetailFormat.percent(40.0))
        assertEquals("100%", StudentDetailFormat.percent(100.0))
        assertEquals("0%", StudentDetailFormat.percent(0.0))
    }

    @Test
    fun noPercentageStaysNoPercentage() {
        assertNull(StudentDetailFormat.percent(null))
        assertNull(StudentDetailFormat.percent(Double.NaN))
    }

    private fun days(count: Int) = (1..count).map { AttendanceDay("2026-01-${it.toString().padStart(2, '0')}", 1, 0, 0, "present") }

    @Test
    fun theRecentDaysAreTheNewestOnes() {
        val shown = StudentDetailFormat.recentDays(days(20), showAll = false)
        assertEquals(StudentDetailFormat.RECENT_DAYS, shown.size)
        assertEquals("2026-01-20", shown.first().date)
        assertEquals("2026-01-07", shown.last().date)
    }

    @Test
    fun showAllKeepsEveryDayNewestFirst() {
        val shown = StudentDetailFormat.recentDays(days(20), showAll = true)
        assertEquals(20, shown.size)
        assertEquals("2026-01-20", shown.first().date)
        assertEquals("2026-01-01", shown.last().date)
    }

    @Test
    fun fewDaysAreAllShown() {
        assertEquals(3, StudentDetailFormat.recentDays(days(3), showAll = false).size)
        assertEquals(0, StudentDetailFormat.recentDays(emptyList(), showAll = false).size)
    }
}
