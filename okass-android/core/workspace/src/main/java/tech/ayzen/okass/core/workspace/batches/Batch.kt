package tech.ayzen.okass.core.workspace.batches

import tech.ayzen.okass.core.workspace.UnreachableCause

enum class BatchStatus { ACTIVE, ARCHIVED }

/**
 * One card of the batch list (`GET /api/coaching/dashboard/batches`, the list the web uses). Every figure comes from the
 * server; a figure it did not send is null, never 0. [classDays] are the server's own day codes (`sat`, `sun`, ...), and
 * [startTime] and [endTime] its own text; this layer does not reformat them.
 */
data class BatchSummary(
    val id: Long,
    val name: String,
    val subject: String?,
    val classLevel: String?,
    val teacherName: String?,
    val status: BatchStatus?,
    val classDays: List<String>,
    val startTime: String?,
    val endTime: String?,
    val location: String?,
    val monthlyFee: Long?,
    val capacity: Int?,
    val studentCount: Long?,
    val dueBdt: Long?,
    val nextSessionDate: String?,
)

/** [received] is how many entries the server sent; [rows] can be fewer (unusable entries, or the [MAX_ROWS] bound). */
data class BatchList(val rows: List<BatchSummary>, val received: Int) {
    val truncated: Boolean get() = received > rows.size

    companion object {
        /** Bounds what is kept and shown: the server sends every batch of the workspace in one answer. */
        const val MAX_ROWS = 200
    }
}

/** `GET /api/coaching/batches/:id`. */
data class BatchDetail(
    val id: Long,
    val name: String,
    val subject: String?,
    val classLevel: String?,
    val classDays: List<String>,
    val startTime: String?,
    val endTime: String?,
    val location: String?,
    val capacity: Int?,
    val enrolled: Long?,
    val monthlyFee: Long?,
    val status: BatchStatus?,
    val archivedAt: String?,
    val institutionNames: List<String>,
    val curriculumValues: List<String>,
)

/**
 * One student of a batch roster. The server's `absenceRatePct` is not read: it sends 0 both for "never absent" and "no
 * attendance yet", so it cannot be shown without inventing a figure. Guardian phone numbers are not read at all.
 */
data class RosterStudent(
    val enrollmentId: Long?,
    val studentId: Long,
    val fullName: String,
    val nickname: String?,
    val joinedAt: String?,
    val feeOverride: Long?,
    val dueBdt: Long?,
    val testPct: Double?,
)

data class BatchRoster(
    val batchId: Long,
    val batchName: String,
    val capacity: Int?,
    val status: BatchStatus?,
    val students: List<RosterStudent>,
    val received: Int,
) {
    val truncated: Boolean get() = received > students.size

    companion object {
        /** The server's batch capacity limit is 500, so a longer roster is not expected. */
        const val MAX_STUDENTS = 500
    }
}

sealed interface BatchResult<out T> {
    data class Loaded<T>(val value: T) : BatchResult<T>

    /** The id is not a batch of this workspace (the server answers the same for another workspace's batch). */
    data object NotFound : BatchResult<Nothing>

    data object NoWorkspace : BatchResult<Nothing>

    data object AppNotAllowed : BatchResult<Nothing>

    data object Forbidden : BatchResult<Nothing>

    data class Unreachable(val cause: UnreachableCause) : BatchResult<Nothing>

    data object SignedOut : BatchResult<Nothing>
}

interface BatchRepository {
    fun list(): BatchResult<BatchList>

    fun detail(batchId: Long): BatchResult<BatchDetail>

    fun roster(batchId: Long): BatchResult<BatchRoster>
}
