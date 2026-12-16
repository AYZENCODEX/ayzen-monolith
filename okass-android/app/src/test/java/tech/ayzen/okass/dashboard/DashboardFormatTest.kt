package tech.ayzen.okass.dashboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDate

class DashboardFormatTest {
    @Test
    fun groupsTheBangladeshiWay() {
        val cases = listOf(
            0L to "0",
            7L to "7",
            999L to "999",
            1_000L to "1,000",
            48_500L to "48,500",
            99_999L to "99,999",
            100_000L to "1,00,000",
            1_205_000L to "12,05,000",
            12_345_678L to "1,23,45,678",
            1_234_567_890L to "1,23,45,67,890",
            Long.MAX_VALUE to "92,23,37,20,36,85,47,75,807",
        )
        for ((value, expected) in cases) assertEquals("$value", expected, DashboardFormat.grouped(value))
    }

    @Test
    fun aNegativeKeepsItsSignAndTheSameGrouping() {
        assertEquals("-1,00,000", DashboardFormat.grouped(-100_000))
        assertEquals("-5", DashboardFormat.grouped(-5))
        assertEquals("-92,23,37,20,36,85,47,75,808", DashboardFormat.grouped(Long.MIN_VALUE))
    }

    @Test
    fun nothingTurnsNullIntoAFigure() {
        assertNull(DashboardFormat.count(null))
        assertNull(DashboardFormat.taka(null))
        assertNull(DashboardFormat.takaSpoken(null))
        assertNull(DashboardFormat.percent(null))
    }

    @Test
    fun aRealZeroIsWrittenAsZero() {
        assertEquals("0", DashboardFormat.count(0))
        assertEquals("\u09F30", DashboardFormat.taka(0))
        assertEquals("0 taka", DashboardFormat.takaSpoken(0))
        assertEquals("0%", DashboardFormat.percent(0))
    }

    @Test
    fun takaCarriesTheBengaliRupeeSign() {
        assertEquals("\u09F348,500", DashboardFormat.taka(48_500))
        assertEquals("\u09F312,05,000", DashboardFormat.taka(1_205_000))
        assertEquals("48,500 taka", DashboardFormat.takaSpoken(48_500))
    }

    @Test
    fun percentIsAWholeNumber() {
        assertEquals("85%", DashboardFormat.percent(85))
        assertEquals("104%", DashboardFormat.percent(104))
    }

    @Test
    fun datesAreWrittenWithoutTheLocale() {
        assertEquals("1 Jan", DashboardFormat.shortDate(LocalDate.of(2026, 1, 1)))
        assertEquals("5 Dec", DashboardFormat.shortDate(LocalDate.of(2026, 12, 5)))
        assertEquals("29 Feb", DashboardFormat.shortDate(LocalDate.of(2028, 2, 29)))
    }
}
