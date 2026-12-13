package tech.ayzen.okass.core.auth

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthTokensTest {
    private fun tokens(expiresAt: Long?) = AuthTokens(
        accessToken = "ACCESS-SECRET",
        refreshToken = "REFRESH-SECRET",
        idToken = "ID-SECRET",
        accessTokenExpiresAtMillis = expiresAt,
        scope = "openid profile email",
    )

    @Test
    fun toStringNeverContainsATokenValue() {
        val text = tokens(1_000L).toString()
        assertFalse(text, text.contains("ACCESS-SECRET"))
        assertFalse(text, text.contains("REFRESH-SECRET"))
        assertFalse(text, text.contains("ID-SECRET"))
    }

    @Test
    fun expiryHonoursTheSkew() {
        val tokens = tokens(expiresAt = 100_000L)
        assertFalse(tokens.isAccessTokenExpired(nowMillis = 39_999L, skewMillis = 60_000L))
        assertTrue(tokens.isAccessTokenExpired(nowMillis = 40_000L, skewMillis = 60_000L))
        assertTrue(tokens.isAccessTokenExpired(nowMillis = 100_000L, skewMillis = 0L))
    }

    @Test
    fun unknownExpiryCountsAsExpired() {
        assertTrue(tokens(expiresAt = null).isAccessTokenExpired(nowMillis = 0L))
    }
}
