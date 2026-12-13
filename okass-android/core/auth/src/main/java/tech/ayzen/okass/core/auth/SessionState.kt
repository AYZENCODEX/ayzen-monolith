package tech.ayzen.okass.core.auth

/** Why there is no signed-in session. The UI maps each to a message; none carries server text or a token. */
enum class SignedOutReason {
    /** Nobody has signed in on this device. */
    NO_SESSION,

    /** The user chose to sign out. */
    USER_SIGNED_OUT,

    /** The access token ran out and there was no refresh token to renew it. */
    SESSION_EXPIRED,

    /** The server refused the refresh token: expired, revoked, already used, or the account was removed. */
    SESSION_REVOKED,

    /** The server refused a freshly issued token, so refreshing would only repeat the refusal. */
    TOKEN_REJECTED,

    /** A saved session existed but could not be decrypted or read, so it was removed. */
    STORAGE_UNREADABLE,
}

sealed interface SessionState {
    /** [SessionManager.restore] has not finished yet. */
    data object NotRestored : SessionState

    data class SignedOut(val reason: SignedOutReason) : SessionState

    /** A session exists. It may still need a refresh on first use; [SessionManager.accessToken] handles that. */
    data object SignedIn : SessionState
}

/** The answer to "give me a token I can send now". */
sealed interface TokenResult {
    /** Never prints the token. */
    class Token(val accessToken: String) : TokenResult {
        override fun toString(): String = "Token(<redacted>)"
    }

    /** There is no session any more. Show sign-in. */
    data class SignedOut(val reason: SignedOutReason) : TokenResult

    /** The session is kept, but the server could not be reached to renew it. Try again later; do not sign the user out. */
    data object Unavailable : TokenResult
}

/** What happened to the server-side session on sign-out. The device is always signed out locally, whatever this says. */
enum class ServerRevocation {
    /** The server acknowledged the revocation. */
    REVOKED,

    /** The server could not be reached or refused. The refresh token is gone from the device but stays valid until it expires. */
    FAILED,

    /** There was no refresh token to revoke. */
    NOT_NEEDED,
}

fun interface SessionListener {
    /** Called on whichever thread changed the session, after the change; read [SessionManager.state] for the latest. */
    fun onSessionStateChanged(state: SessionState)
}
