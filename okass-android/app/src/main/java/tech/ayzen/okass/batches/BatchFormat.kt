package tech.ayzen.okass.batches

import tech.ayzen.okass.core.workspace.batches.BatchSummary
import tech.ayzen.okass.dashboard.DashboardFormat
import java.time.LocalDate
import java.time.format.DateTimeParseException

/** Text for a batch card. Only what the server sent is used; a part it did not send is left out, never replaced. */
internal object BatchFormat {
    /** `Sat/Mon 16:00–17:30`, or just the days or just the times, or null when the server sent neither. */
    fun schedule(batch: BatchSummary): String? {
        val days = batch.classDays.joinToString("/") { it.replaceFirstChar { c -> c.uppercase() } }.ifEmpty { null }
        val start = batch.startTime
        val end = batch.endTime
        val times = if (start != null && end != null) "$start–$end" else null
        return listOfNotNull(days, times).joinToString(" ").ifEmpty { null }
    }

    /** The server's `nextSessionDate` (a date, possibly with a time) as `19 Dec`; null when it is missing or not a date. */
    fun nextClass(iso: String?): String? {
        val text = iso?.take(DATE_LENGTH) ?: return null
        return try {
            DashboardFormat.shortDate(LocalDate.parse(text))
        } catch (_: DateTimeParseException) {
            null
        }
    }

    private const val DATE_LENGTH = 10
}
