package tech.ayzen.okass.core.workspace.guardians

import tech.ayzen.okass.core.workspace.UnreachableCause
import java.time.LocalDate

/*
 * Part 6C-3: one guardian's page, `GET /api/coaching/guardians/link/:id` (needs `guardian.view`). The id is the `linkId`
 * from the list, so no phone number is ever put in an address. The phone in the answer is masked as soon as it is read.
 *
 * The server also sends `absenceRatePct`. It is 0 both for "never absent" and for "no attendance yet", so it is not read:
 * a 0% that may mean "no data" would be an invented figure. The student's own screen has the real attendance.
 */

/** A student of this guardian. [dueBdt] and [testPct] are the server's figures; null means it sent none. */
data class GuardianStudent(
    val id: Long,
    val fullName: String?,
    val nickname: String?,
    val schoolCollege: String?,
    val relation: String?,
    val batches: List<GuardianBatch>,
    val dueBdt: Long?,
    val testPct: Int?,
)

/** One of the latest payments across the children. [claimedOn] is a calendar day; the server's time of day is dropped. */
data class GuardianPayment(
    val id: Long,
    val studentId: Long?,
    val amountBdt: Long?,
    val method: String?,
    val status: String?,
    val period: String?,
    val claimedOn: LocalDate?,
    val verifiedOn: LocalDate?,
)

/** The server's roll-up over the children. A figure it did not send is null, not 0. */
data class GuardianDetailTotals(val students: Long?, val dueBdt: Long?, val dueStudents: Long?, val avgTestPct: Int?)

/** The page. The server sends at most the 10 latest payments, so [payments] is not the whole history. */
data class GuardianDetail(
    val name: String?,
    val relation: String?,
    val maskedPhone: String?,
    val whatsappOptIn: Boolean?,
    val students: List<GuardianStudent>,
    val payments: List<GuardianPayment>,
    val totals: GuardianDetailTotals?,
)

sealed interface GuardianDetailResult {
    data class Loaded(val detail: GuardianDetail) : GuardianDetailResult

    /** The workspace has no guardian with this id. */
    data object NotFound : GuardianDetailResult

    data object NoWorkspace : GuardianDetailResult

    data object AppNotAllowed : GuardianDetailResult

    data object Forbidden : GuardianDetailResult

    data class Unreachable(val cause: UnreachableCause) : GuardianDetailResult

    data object SignedOut : GuardianDetailResult
}

interface GuardianDetailRepository {
    /** Blocking network call: never on the main thread. Nothing is cached. */
    fun detail(linkId: Long): GuardianDetailResult
}
