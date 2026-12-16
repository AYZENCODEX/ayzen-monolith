package tech.ayzen.okass.dashboard

import java.time.LocalDate

/**
 * How the overview writes numbers. Every function returns null for null, so a figure the server did not send reaches the
 * tile as null and is shown as "—". Nothing here turns a missing figure into 0. Digits are Latin and grouping follows the
 * Bangladeshi convention (lakh and crore): 1,00,000 and 12,34,56,789. It does not depend on the phone's locale, so the
 * same figure reads the same on every device.
 */
internal object DashboardFormat {
    /** U+09F3 BENGALI RUPEE SIGN, the sign used for the taka. */
    const val TAKA_SIGN = "\u09F3"

    fun count(value: Long?): String? = value?.let(::grouped)

    /** Whole taka: ৳48,500. */
    fun taka(value: Long?): String? = value?.let { TAKA_SIGN + grouped(it) }

    /** What a screen reader says for [taka]: the sign is not reliably spoken, the word is. */
    fun takaSpoken(value: Long?): String? = value?.let { "${grouped(it)} taka" }

    fun percent(value: Int?): String? = value?.let { "$it%" }

    private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

    /** 5 Dec. Written here, not by the phone's locale, so it reads the same on every device. The year is left out on purpose. */
    fun shortDate(day: LocalDate): String = "${day.dayOfMonth} ${MONTHS[day.monthValue - 1]}"

    /** Last three digits, then pairs: 1234567 becomes 12,34,567. */
    fun grouped(value: Long): String {
        // Long.MIN_VALUE has no positive twin, so the sign is handled on the text.
        val text = value.toString()
        val negative = text.startsWith("-")
        val digits = if (negative) text.substring(1) else text
        val grouped = if (digits.length <= 3) {
            digits
        } else {
            val head = digits.substring(0, digits.length - 3).reversed().chunked(2).joinToString(",").reversed()
            head + "," + digits.substring(digits.length - 3)
        }
        return if (negative) "-$grouped" else grouped
    }
}
