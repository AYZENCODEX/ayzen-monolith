package tech.ayzen.okass.core.workspace.students

import tech.ayzen.okass.core.workspace.UnreachableCause

/** One active enrolment of a listed student. */
data class StudentBatch(val enrollmentId: Long, val batchId: Long, val batchName: String)

/**
 * One row of the student list. Only what the list needs. The guardian's phone number that the server also sends in this
 * list is deliberately not read: it is personal data, and Part 6C decides how contact details are shown and masked.
 * [dueBdt] and [overdueBdt] are null when the server did not send them; they are never turned into 0.
 */
data class StudentRow(
    val id: Long,
    val fullName: String,
    val nickname: String?,
    val schoolCollege: String?,
    val batches: List<StudentBatch>,
    val dueBdt: Long?,
    val overdueBdt: Long?,
)

/**
 * One server page. [received] counts every row the server sent, including any row this app could not read, so the next
 * page always starts where the server's page ended.
 */
data class StudentPage(val students: List<StudentRow>, val total: Long, val offset: Int, val received: Int) {
    val nextOffset: Int get() = offset + received

    /** True while the server still has rows after this page. An empty page never says there is more. */
    val hasMore: Boolean get() = received > 0 && nextOffset.toLong() < total
}

/** `enrolled=active` lists students with an active enrolment; `enrolled=any` lists everyone the workspace has. */
enum class StudentScope { ENROLLED, ALL }

/**
 * What to ask for. Only parameters the server confirms are sent (`search`, `batchId`, `enrolled`, `limit`, `offset`).
 * The repository bounds every value, so a request is never larger than the server's own limit.
 */
data class StudentQuery(
    val search: String = "",
    val scope: StudentScope = StudentScope.ENROLLED,
    val batchId: Long? = null,
    val offset: Int = 0,
    val limit: Int = DEFAULT_LIMIT,
) {
    companion object {
        const val DEFAULT_LIMIT = 30
        const val MAX_LIMIT = 100
        const val MAX_SEARCH_LENGTH = 80
    }
}

/** The answer to "which students match this query?". */
sealed interface StudentListResult {
    data class Loaded(val page: StudentPage) : StudentListResult

    /** Signed in, but in no workspace. */
    data object NoWorkspace : StudentListResult

    /** The server does not allow this app's OIDC client on the coaching API. */
    data object AppNotAllowed : StudentListResult

    /** The server refuses the list for this account (403 without a client code). */
    data object Forbidden : StudentListResult

    data class Unreachable(val cause: UnreachableCause) : StudentListResult

    /** The session ended while loading. The session state moves the app to sign-in. */
    data object SignedOut : StudentListResult
}

interface StudentRepository {
    /** Blocking network call: never on the main thread. */
    fun list(query: StudentQuery): StudentListResult
}
