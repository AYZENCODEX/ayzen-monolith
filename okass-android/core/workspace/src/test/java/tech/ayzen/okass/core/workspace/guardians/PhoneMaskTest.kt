package tech.ayzen.okass.core.workspace.guardians

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private const val H = PhoneMask.HIDDEN

class PhoneMaskTest {
    private fun hidden(text: String) = text.count { it == H }

    @Test
    fun aLocalNumberKeepsItsPrefixAndLastTwoDigits() {
        assertEquals("017$H$H$H$H$H${H}78", PhoneMask.mask("01712345678"))
    }

    @Test
    fun aNumberWithACountryCodeKeepsThePlusAndMoreOfTheEnds() {
        assertEquals("+880$H$H$H$H$H$H${H}678", PhoneMask.mask("+8801812345678"))
    }

    @Test
    fun spacesAndDashesDoNotShowHowTheNumberWasGrouped() {
        assertEquals(PhoneMask.mask("01712345678"), PhoneMask.mask(" 017 1234-5678 "))
    }

    @Test
    fun aShortNumberHidesMoreOfItself() {
        assertEquals("1$H${H}4", PhoneMask.mask("1234"))
        assertEquals("1$H", PhoneMask.mask("12"))
        assertEquals("$H", PhoneMask.mask("1"))
    }

    @Test
    fun noNumberStaysNoNumber() {
        assertNull(PhoneMask.mask(null))
        assertNull(PhoneMask.mask(""))
        assertNull(PhoneMask.mask("   "))
    }

    @Test
    fun textWithoutDigitsIsNotPassedOn() {
        assertNull(PhoneMask.mask("N/A"))
        assertNull(PhoneMask.mask("ask the father"))
    }

    @Test
    fun atMostHalfTheDigitsAndNeverMoreThanSixAreVisible() {
        for (length in 1..20) {
            val number = "9876543210987654321098".take(length)
            val masked = PhoneMask.mask(number)!!
            val visible = masked.count { it.isDigit() }
            assertEquals("length $length", length, masked.length)
            assertTrue("length $length shows $visible", visible <= minOf(6, length / 2))
            assertEquals("length $length", length - visible, hidden(masked))
        }
    }

    @Test
    fun theMiddleOfTheNumberIsNeverInTheResult() {
        val masked = PhoneMask.mask("01712345678")!!
        assertFalse(masked.contains("1234"))
        assertFalse(masked.contains("5678"))
    }

    @Test
    fun otherScriptsDigitsAreMaskedToo() {
        val masked = PhoneMask.mask("\u09E6\u09E7\u09ED\u09E7\u09E8\u09E9\u09EA\u09EB\u09EC\u09ED\u09EE")!!
        assertEquals(11, masked.length)
        assertEquals(6, hidden(masked))
    }
}
