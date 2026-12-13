package tech.ayzen.okass.core.auth

/**
 * Tokens from a completed sign-in. Held in memory only in Part 3A; Part 3B stores them securely.
 * `toString` never prints a token, so an accidental log line or crash report does not leak one.
 */
class AuthTokens(
    val accessToken: String,
    val refreshToken: String?,
    val idToken: String?,
    /** Epoch milliseconds, or null when the server did not say. */
    val accessTokenExpiresAtMillis: Long?,
    val scope: String?,
) {
    /** An access token with no known expiry counts as expired, so it is refreshed rather than trusted. */
    fun isAccessTokenExpired(nowMillis: Long, skewMillis: Long = DEFAULT_SKEW_MILLIS): Boolean {
        val expiresAt = accessTokenExpiresAtMillis ?: return true
        return nowMillis >= expiresAt - skewMillis
    }

    override fun toString(): String = "AuthTokens(access=<redacted>, refresh=${if (refreshToken != null) "<redacted>" else "none"}, " +
        "id=${if (idToken != null) "<redacted>" else "none"}, expiresAt=$accessTokenExpiresAtMillis, scope=$scope)"

    companion object {
        const val DEFAULT_SKEW_MILLIS: Long = 60_000
    }
}
