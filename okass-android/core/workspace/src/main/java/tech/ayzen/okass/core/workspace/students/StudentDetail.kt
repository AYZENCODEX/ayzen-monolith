package tech.ayzen.okass.core.workspace.students

import tech.ayzen.okass.core.workspace.UnreachableCause

/*
 * One student as `GET /api/coaching/students/:id/full` describes them.
 *
 * A null section (a list, [StudentDetail.metrics] or [StudentDetail.attendance]) means the server did not send it; an
 * empty list means it sent none. No figure is ever turned into 0. Money is whole taka. Dates and timestamps are the
 * server's own strings. Guardian phone numbers are deliberately not read: Part 6C decides how contacts are shown.
 */

data class StudentProfile(
    val id: Long,
    val fullName: String,
    val nickname: String?,
    val schoolCollege: String?,
    val curriculum: String?,
    val fatherName: String?,
    val motherName: String?,
    val address: String?,
    val residentialAddress: String?,
)

/** An enrolment, active or past. */
data class StudentEnrollment(val batchId: Long, val batchName: String?, val status: String?, val joinedOn: String?)

/** [id] is the guardian link id that `/coaching/guardians/link/:id` takes. */
data class StudentGuardian(val id: Long, val name: String?, val relation: String?, val whatsappOptIn: Boolean?)

/** Percentages have one decimal and are null when there is nothing to measure. */
data class StudentMetrics(
    val absenceRatePct: Double?,
    val testPerformancePct: Double?,
    val sessions: Long?,
    val present: Long?,
    val absent: Long?,
)

/** The server computes this from the newest 50 invoices only. */
data class StudentDues(val dueBdt: Long?, val state: String?)

data class StudentInvoice(
    val id: Long,
    val period: String?,
    val amount: Long?,
    val dueOn: String?,
    val status: String?,
    val paidAt: String?,
)

data class StudentPayment(
    val id: Long,
    val invoiceId: Long?,
    val period: String?,
    val method: String?,
    val amount: Long?,
    val status: String?,
    val createdAt: String?,
    val verifiedAt: String?,
)

/** [marks] null means no paper was marked, which is different from 0. */
data class StudentTestResult(val id: Long, val title: String?, val testDate: String?, val marks: Double?, val maxMarks: Long?)

data class StudentTopic(val id: Long, val title: String?, val status: String?, val masteryPct: Double?)

/** Syllabus progress in one active batch. */
data class StudentProgress(
    val batchId: Long,
    val batchName: String?,
    val topicsTotal: Long?,
    val topicsDone: Long?,
    val topics: List<StudentTopic>,
)

/** A day with at least one marked session. */
data class AttendanceDay(val date: String, val present: Long?, val absent: Long?, val late: Long?, val status: String?)

/** The requested window. [days] leaves out the days with no session. */
data class StudentAttendance(val from: String?, val to: String?, val days: List<AttendanceDay>)

data class StudentDetail(
    val profile: StudentProfile,
    val enrollments: List<StudentEnrollment>?,
    val guardians: List<StudentGuardian>?,
    val metrics: StudentMetrics?,
    val dues: StudentDues?,
    val invoices: List<StudentInvoice>?,
    val payments: List<StudentPayment>?,
    val tests: List<StudentTestResult>?,
    val progress: List<StudentProgress>?,
    val attendance: StudentAttendance?,
)

/** The answer to "what is there to know about this student?". */
sealed interface StudentDetailResult {
    data class Loaded(val student: StudentDetail) : StudentDetailResult

    /** No such student in this workspace. */
    data object NotFound : StudentDetailResult

    /** Signed in, but in no workspace. */
    data object NoWorkspace : StudentDetailResult

    /** The server does not allow this app's OIDC client on the coaching API. */
    data object AppNotAllowed : StudentDetailResult

    data object Forbidden : StudentDetailResult

    data class Unreachable(val cause: UnreachableCause) : StudentDetailResult

    /** The session ended while loading. The session state moves the app to sign-in. */
    data object SignedOut : StudentDetailResult
}

interface StudentDetailRepository {
    /** Blocking network call: never on the main thread. */
    fun detail(studentId: Long): StudentDetailResult
}
