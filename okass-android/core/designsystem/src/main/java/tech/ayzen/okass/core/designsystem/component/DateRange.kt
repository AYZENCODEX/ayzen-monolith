package tech.ayzen.okass.core.designsystem.component

import java.time.LocalDate

/** Whole calendar days, both ends included. No time or time zone: the server decides what a day means. */
data class DateRange(val start: LocalDate, val end: LocalDate) {
    init {
        require(!end.isBefore(start)) { "end is before start" }
    }
}

private const val MILLIS_PER_DAY = 86_400_000L

/** The Material date picker speaks in UTC midnight milliseconds; these keep the calendar day unchanged. */
internal fun LocalDate.toPickerMillis(): Long = toEpochDay() * MILLIS_PER_DAY

internal fun pickerMillisToDate(millis: Long): LocalDate = LocalDate.ofEpochDay(Math.floorDiv(millis, MILLIS_PER_DAY))
