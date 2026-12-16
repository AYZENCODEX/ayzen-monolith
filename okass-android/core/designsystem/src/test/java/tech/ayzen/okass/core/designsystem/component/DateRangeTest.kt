package tech.ayzen.okass.core.designsystem.component

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate

class DateRangeTest {
    @Test
    fun pickerMillisKeepTheCalendarDay() {
        val day = LocalDate.of(2026, 12, 13)
        assertEquals(1_797_120_000_000L, day.toPickerMillis())
        assertEquals(day, pickerMillisToDate(day.toPickerMillis()))
        assertEquals(day, pickerMillisToDate(day.toPickerMillis() + 86_399_999L))
    }

    @Test
    fun oneDayIsAValidRange() {
        val day = LocalDate.of(2026, 12, 13)
        assertEquals(day, DateRange(day, day).end)
    }

    @Test(expected = IllegalArgumentException::class)
    fun endBeforeStartIsRejected() {
        DateRange(LocalDate.of(2026, 12, 13), LocalDate.of(2026, 12, 12))
    }
}
