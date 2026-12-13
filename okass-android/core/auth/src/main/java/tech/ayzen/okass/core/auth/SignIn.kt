package tech.ayzen.okass.core.auth

import android.content.Intent

/** Why a sign-in did not complete. The UI maps each to a message; none carries server text or a token. */
enum class SignInFailure {
    /** The device could not reach the server. */
    NETWORK,

    /** Discovery, the client registration or the redirect URI is wrong on the server or in this build. */
    PROVIDER_CONFIGURATION,

    /** The account was refused or the user denied access. */
    ACCESS_DENIED,

    /** The server answered, but not with something this app can accept (including a failed ID token check). */
    INVALID_RESPONSE,

    /** No browser that supports sign-in is installed. */
    NO_BROWSER,

    UNKNOWN,
}

sealed interface StartResult {
    /** Launch [intent] with `startActivityForResult` and pass the result to [SignInGateway.complete]. */
    class Ready(val intent: Intent) : StartResult

    data class Failed(val failure: SignInFailure) : StartResult
}

sealed interface SignInOutcome {
    class Success(val tokens: AuthTokens) : SignInOutcome

    data object Cancelled : SignInOutcome

    data class Failed(val failure: SignInFailure) : SignInOutcome
}

/**
 * Browser sign-in in two steps, so the Activity owns the browser launch:
 * [start] reads discovery and builds the browser intent; [complete] turns the browser result into tokens.
 * Callbacks arrive on the main thread.
 */
interface SignInGateway {
    fun start(callback: (StartResult) -> Unit)

    fun complete(resultCode: Int, data: Intent?, callback: (SignInOutcome) -> Unit)

    /** Releases anything held for an unfinished sign-in. */
    fun cancel()
}
