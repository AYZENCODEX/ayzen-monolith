package tech.ayzen.okass.dashboard

import tech.ayzen.okass.core.workspace.summary.SummaryRepository

/**
 * The trend periods the owner can pick. The server accepts 7 to 60 days, so only values in that range are offered: a
 * request is always one the server will not have to change.
 */
enum class DashboardRange(val days: Int) {
    WEEK(7),
    TWO_WEEKS(14),
    MONTH(30),
    TWO_MONTHS(60),
    ;

    companion object {
        val DEFAULT = entries.first { it.days == SummaryRepository.DEFAULT_DAYS }
    }
}
