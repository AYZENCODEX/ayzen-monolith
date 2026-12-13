package tech.ayzen.okass.core.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.fail
import org.junit.Test

class SessionCodecTest {
    private fun assertBad(bytes: ByteArray) {
        try {
            SessionCodec.decode(bytes)
            fail("expected SessionFormatException")
        } catch (_: SessionFormatException) {
            // expected
        }
    }

    @Test
    fun roundTripsEveryField() {
        val original = AuthTokens("access ünï", "refresh", "id-token", 1_700_000_000_123L, "openid profile")
        val back = SessionCodec.decode(SessionCodec.encode(original))
        assertEquals("access ünï", back.accessToken)
        assertEquals("refresh", back.refreshToken)
        assertEquals(1_700_000_000_123L, back.accessTokenExpiresAtMillis)
        assertEquals("openid profile", back.scope)
    }

    @Test
    fun theIdTokenIsNotPartOfTheStoredSession() {
        val back = SessionCodec.decode(SessionCodec.encode(AuthTokens("a", "r", "ID-SECRET", 1L, null)))
        assertNull(back.idToken)
    }

    @Test
    fun absentOptionalFieldsStayAbsent() {
        val back = SessionCodec.decode(SessionCodec.encode(AuthTokens("a", null, null, null, null)))
        assertNull(back.refreshToken)
        assertNull(back.accessTokenExpiresAtMillis)
        assertNull(back.scope)
    }

    @Test
    fun anEmptyRefreshTokenIsKeptAsEmptyNotAbsent() {
        assertEquals("", SessionCodec.decode(SessionCodec.encode(AuthTokens("a", "", null, 1L, null))).refreshToken)
    }

    @Test
    fun truncatedInputIsRejectedAtEveryLength() {
        val full = SessionCodec.encode(AuthTokens("access", "refresh", null, 5L, "openid"))
        for (length in 0 until full.size) assertBad(full.copyOf(length))
    }

    @Test
    fun trailingBytesAreRejected() {
        assertBad(SessionCodec.encode(AuthTokens("a", "r", null, 5L, null)) + byteArrayOf(0))
    }

    @Test
    fun anUnknownVersionIsRejected() {
        val bytes = SessionCodec.encode(AuthTokens("a", "r", null, 5L, null))
        bytes[3] = 9
        assertBad(bytes)
    }

    @Test
    fun aMissingAccessTokenIsRejected() {
        assertBad(SessionCodec.encode(AuthTokens("", "r", null, 5L, null)))
    }

    @Test
    fun anAbsurdFieldLengthIsRejectedWithoutAllocating() {
        val bytes = SessionCodec.encode(AuthTokens("abc", null, null, null, null))
        // version(4) | present(1) | length(4) ...
        bytes[5] = 0x7f
        assertBad(bytes)
    }
}
