package tech.ayzen.okass.students

import tech.ayzen.okass.core.workspace.students.AttendanceDay
import tech.ayzen.okass.dashboard.DashboardFormat
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.DateTimeException
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId

/**
 * How the academic and money sections write what the server sent. Every function returns null for a value that is null
 * or unreadable, so a screen can show a dash. Nothing here turns a missing figure into 0, and nothing is read from the
 * phone's locale or clock zone, so the same record reads the same on every device.
 */
internal object StudentDetailFormat {
    /** Attendance days shown before "Show all". */
    const val RECENT_DAYS = 14

    /** The server's own clock zone (it works out "today" in Dhaka). A timestamp is read in it, not in the phone's zone. */
    private val DHAKA: ZoneId = ZoneId.of("Asia/Dhaka")

    /**
     * "2 Jan 2026" from a plain date or an ISO timestamp (read in Dhaka). Text that is neither is returned as the server
     * sent it, so nothing is hidden because of its shape.
     */
    fun day(value: String?): String? {
        val text = value?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val date = parse { LocalDate.parse(text) }
            ?: parse { OffsetDateTime.parse(text).atZoneSameInstant(DHAKA).toLocalDate() }
            ?: return text
        return "${DashboardFormat.shortDate(date)} ${date.year}"
    }

    /** "42.5 / 50", or "42.5" when the paper has no maximum. Null when no paper was marked, which is not the same as 0. */
    fun marks(marks: Double?, maxMarks: Long?): String? {
        val scored = number(marks, scale = 2) ?: return null
        return if (maxMarks == null) scored else "$scored / $maxMarks"
    }

    /** One decimal at most: 12.5%, 40%, 0%. */
    fun percent(value: Double?): String? = number(value, scale = 1)?.let { "$it%" }

    /** Newest first. Without [showAll] only the latest [RECENT_DAYS]. */
    fun recentDays(days: List<AttendanceDay>, showAll: Boolean): List<AttendanceDay> {
        // The dates are ISO (2026-01-02), which sort correctly as text.
        val newestFirst = days.sortedByDescending { it.date }
        return if (showAll) newestFirst else newestFirst.take(RECENT_DAYS)
    }

    private fun number(value: Double?, scale: Int): String? {
        if (value == null || !value.isFinite()) return null
        return BigDecimal(value.toString()).setScale(scale, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
    }

    private inline fun parse(block: () -> LocalDate): LocalDate? = try {
        block()
    } catch (_: DateTimeException) {
        null
    }
}
