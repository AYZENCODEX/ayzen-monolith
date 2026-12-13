package tech.ayzen.okass.core.workspace

/** The server knows `active` and `paused`, and blocks writes for anything that is not `active`. */
enum class WorkspaceStatus { ACTIVE, PAUSED }

enum class SubscriptionStatus {
    /** The server does not report the subscription as lapsed. */
    CURRENT,

    /** The server reports it lapsed: reading still works, new enrolments and alerts are held. */
    EXPIRED,

    /** The subscription could not be read. Never treated as current. */
    UNKNOWN,
}

data class Workspace(val id: Long, val name: String, val planKey: String, val status: WorkspaceStatus)

enum class UnreachableCause {
    /** No answer from the server. */
    NETWORK,

    /** The server answered with an error or something this app cannot read. */
    SERVER,
}

/** The answer to "may this account use the owner app, and in what state is its workspace?". */
sealed interface WorkspaceResult {
    /** The server says this account is the owner. The only result that opens owner screens. */
    data class Owner(val workspace: Workspace, val subscription: SubscriptionStatus) : WorkspaceResult

    /** A member of a workspace with any other role. */
    data object NotOwner : WorkspaceResult

    /** Signed in, but in no workspace. This app never creates one. */
    data object NoWorkspace : WorkspaceResult

    /** The server does not allow this app's OIDC client on the coaching API. */
    data object AppNotAllowed : WorkspaceResult

    data class Unreachable(val cause: UnreachableCause) : WorkspaceResult

    /** The session ended while loading. The session state moves the app to sign-in. */
    data object SignedOut : WorkspaceResult
}

interface WorkspaceRepository {
    /** Blocking network calls: never on the main thread. */
    fun load(): WorkspaceResult
}
