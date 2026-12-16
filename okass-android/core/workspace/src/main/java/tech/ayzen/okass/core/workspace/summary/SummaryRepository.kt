package tech.ayzen.okass.core.workspace.summary

import tech.ayzen.okass.core.workspace.UnreachableCause

/** The answer to "what is the state of this owner's business?". */
sealed interface SummaryResult {
    /** The server answered and the account is the owner. */
    data class Loaded(val summary: ConsoleSummary) : SummaryResult

    /** The server answered for a member with another role. This app is for owners only. */
    data object NotOwner : SummaryResult

    /** Signed in, but in no workspace. */
    data object NoWorkspace : SummaryResult

    /** The server does not allow this app's OIDC client on the coaching API. */
    data object AppNotAllowed : SummaryResult

    /** Signed in as a member, but the server refuses the summary (403 without a client code). */
    data object Forbidden : SummaryResult

    data class Unreachable(val cause: UnreachableCause) : SummaryResult

    /** The session ended while loading. The session state moves the app to sign-in. */
    data object SignedOut : SummaryResult
}

interface SummaryRepository {
    /**
     * Blocking network call: never on the main thread. [days] sizes the trend and is limited to the 7 to 60 the server
     * accepts, so the request is always bounded.
     */
    fun load(days: Int = DEFAULT_DAYS): SummaryResult

    companion object {
        const val MIN_DAYS = 7
        const val MAX_DAYS = 60
        const val DEFAULT_DAYS = 14
    }
}
