package tech.ayzen.okass.dashboard

import tech.ayzen.okass.core.workspace.summary.DayPoint
import java.time.LocalDate

/** The highest value of a trend and the day it was reached. The earliest day wins a tie. */
internal data class Peak(val day: LocalDate, val value: Long)

/**
 * Picks and scales the figures the server sent for the trend charts. It selects and scales; it never adds up, averages or
 * fills a gap, so every number on screen is one the server sent.
 */
internal object TrendMath {
    /** Bar heights between 0 and 1. A day without a figure stays null (no bar), it is not drawn as an empty bar. */
    fun barFractions(values: List<Long?>, fixedMax: Long? = null): List<Float?> {
        val max = fixedMax ?: values.filterNotNull().maxOrNull()
        return values.map { value ->
            when {
                value == null || max == null -> null
                max <= 0L -> 0f
                else -> value.coerceIn(0L, max).toFloat() / max
            }
        }
    }

    fun peak(points: List<DayPoint>, pick: (DayPoint) -> Long?): Peak? {
        var best: Peak? = null
        for (point in points) {
            val value = pick(point) ?: continue
            if (best == null || value > best.value) best = Peak(point.day, value)
        }
        return best
    }

    /** Payments: a period in which nothing was collected has nothing to chart. */
    fun hasCollections(points: List<DayPoint>): Boolean = points.any { (it.collected ?: 0L) > 0L }

    /** Attendance: a day without a class has no figure; any figure at all is worth a chart, even 0%. */
    fun hasAttendance(points: List<DayPoint>): Boolean = points.any { it.attendancePercent != null }
}
