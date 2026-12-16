package tech.ayzen.okass.core.workspace.guardians

/**
 * Hides most of a phone number before it goes anywhere else. At most half of the digits (and never more than six) are
 * left visible: the first ones, which tell a number's origin, and the last ones, which let an owner tell two numbers
 * apart. Spaces and dashes are dropped, so a number's grouping does not show either. A leading `+` is kept.
 *
 * It returns null for no number, or for text with no digit in it, so that nothing else the server stored in the phone
 * column is passed on.
 */
internal object PhoneMask {
    const val HIDDEN = '\u2022'

    private const val MOST_VISIBLE_DIGITS = 6

    fun mask(phone: String?): String? {
        val text = phone?.trim() ?: return null
        val digits = text.filter { it.isDigit() }
        if (digits.isEmpty()) return null
        val visible = minOf(MOST_VISIBLE_DIGITS, digits.length / 2)
        val lead = (visible + 1) / 2
        val tail = visible - lead
        val masked = StringBuilder()
        if (text.startsWith('+')) masked.append('+')
        digits.forEachIndexed { index, digit ->
            masked.append(if (index < lead || index >= digits.length - tail) digit else HIDDEN)
        }
        return masked.toString()
    }
}
