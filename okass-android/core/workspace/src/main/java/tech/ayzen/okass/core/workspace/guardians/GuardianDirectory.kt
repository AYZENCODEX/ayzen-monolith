package tech.ayzen.okass.core.workspace.guardians

import tech.ayzen.okass.core.workspace.UnreachableCause

/*
 * Part 6C-1: the guardian list, `GET /api/coaching/guardians` (it needs the `guardian.view` permission).
 *
 * The server sends each guardian's full phone number. It is hidden the moment the body is read (see [PhoneMask]), so no
 * model, state or log line in the app ever holds one. A guardian is identified by [GuardianSummary.linkId], which is
 * what the detail screen opens: a phone number is never put in an address.
 */

/** A batch a child is in. The name is null when the server sent none. */
data class GuardianBatch(val id: Long, val name: String?)

/** A student attached to a guardian. [dueBdt] is what the server says this child still owes. */
data class GuardianChild(val id: Long, val fullName: String?, val dueBdt: Long?, val batches: List<GuardianBatch>)

/**
 * One guardian phone, with its children. [maskedPhone] is null when the server sent no digits.
 *
 * [dueBdt] is the server's sum over ALL of the children's unpaid, non-void invoices. The student detail's own amount
 * counts only the newest 50 invoices, so the two can differ.
 */
data class GuardianSummary(
    val linkId: Long,
    val name: String?,
    val relation: String?,
    val maskedPhone: String?,
    val whatsappOptIn: Boolean?,
    val dueBdt: Long?,
    val students: List<GuardianChild>,
)

/** A student with no guardian on file. */
data class StudentWithoutGuardian(val id: Long, val fullName: String?)

/** The server's counts over the whole directory. A count the server did not send is null, not 0. */
data class GuardianTotals(val guardians: Long?, val withDue: Long?, val whatsappOff: Long?)

/**
 * The directory. The server does not page it, so [guardians] is cut at [MAX_GUARDIANS]; [truncated] says so and
 * [GuardianTotals.guardians] still holds the real count. The server also cuts [withoutGuardian] at 50 without saying
 * so, so [withoutGuardianMayBeMore] is true when exactly that many arrive.
 */
data class GuardianDirectory(
    val guardians: List<GuardianSummary>,
    val truncated: Boolean,
    val withoutGuardian: List<StudentWithoutGuardian>,
    val withoutGuardianMayBeMore: Boolean,
    val totals: GuardianTotals?,
) {
    companion object {
        /** The most guardians kept, so a very large workspace cannot make the list or the app's memory unbounded. */
        const val MAX_GUARDIANS = 500

        /** The server's own limit on `withoutGuardian`. */
        const val SERVER_WITHOUT_GUARDIAN_LIMIT = 50
    }
}

/** The answer to "who are the guardians?". */
sealed interface GuardianDirectoryResult {
    data class Loaded(val directory: GuardianDirectory) : GuardianDirectoryResult

    /** Signed in, but in no workspace. */
    data object NoWorkspace : GuardianDirectoryResult

    /** The server does not allow this app's OIDC client on the coaching API. */
    data object AppNotAllowed : GuardianDirectoryResult

    /** The signed-in user may not view guardians. */
    data object Forbidden : GuardianDirectoryResult

    data class Unreachable(val cause: UnreachableCause) : GuardianDirectoryResult

    /** The session ended while loading. The session state moves the app to sign-in. */
    data object SignedOut : GuardianDirectoryResult
}

interface GuardianDirectoryRepository {
    /** Blocking network call: never on the main thread. Nothing is cached. */
    fun directory(): GuardianDirectoryResult
}
