package tech.ayzen.okass.core.auth

/** The server's answer to a refresh-token request. */
sealed interface RefreshResult {
    /**
     * New tokens. [AuthTokens.refreshToken] is the rotated token, or null when the server did not issue one. The old
     * refresh token is spent either way and must never be used again.
     */
    class Refreshed(val tokens: AuthTokens) : RefreshResult

    /** `invalid_grant`: the refresh token is expired, revoked, already used or its account is gone. The session is over. */
    data object Rejected : RefreshResult

    /** Anything else (no network, timeout, server error, unreadable answer). The session is not judged; try again later. */
    data object Unavailable : RefreshResult
}

/** Redeems a refresh token at the server. Blocking network call: never on the main thread. */
interface TokenRefresher {
    fun refresh(refreshToken: String): RefreshResult
}

/** Tells the server to forget a token (RFC 7009). Blocking network call: never on the main thread. */
interface TokenRevoker {
    /** True when the server acknowledged the request. Never throws for network problems. */
    fun revoke(token: String, isRefreshToken: Boolean): Boolean
}
