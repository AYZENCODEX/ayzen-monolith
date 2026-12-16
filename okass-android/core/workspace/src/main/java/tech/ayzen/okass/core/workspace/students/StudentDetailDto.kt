package tech.ayzen.okass.core.workspace.students

/*
 * The parts of `GET /api/coaching/students/:id/full` this app reads. A field that was missing or of the wrong type is
 * null.
 */

internal class StudentDetailDto(
    val student: ProfileDto?,
    val batches: List<EnrollmentDto>?,
    val guardians: List<GuardianDto>?,
    val metrics: MetricsDto?,
    val payment: DuesDto?,
    val invoices: List<InvoiceRowDto>?,
    val payments: List<PaymentRowDto>?,
    val tests: List<TestRowDto>?,
    val progress: List<ProgressDto>?,
    val attendance: AttendanceWindowDto?,
)

internal class ProfileDto(
    val id: Long?,
    val fullName: String?,
    val nickname: String?,
    val schoolCollege: String?,
    val curriculum: String?,
    val fatherName: String?,
    val motherName: String?,
    val address: String?,
    val residentialAddress: String?,
)

internal class EnrollmentDto(val batchId: Long?, val batchName: String?, val status: String?, val joinedAt: String?)

internal class GuardianDto(val id: Long?, val name: String?, val relation: String?, val whatsappOptIn: Boolean?)

internal class MetricsDto(
    val absenceRatePct: Double?,
    val testPerformancePct: Double?,
    val sessions: Long?,
    val present: Long?,
    val absent: Long?,
)

internal class DuesDto(val dueBdt: Long?, val state: String?)

internal class InvoiceRowDto(
    val id: Long?,
    val period: String?,
    val amount: Long?,
    val dueAt: String?,
    val status: String?,
    val paidAt: String?,
)

internal class PaymentRowDto(
    val id: Long?,
    val invoiceId: Long?,
    val period: String?,
    val method: String?,
    val amount: Long?,
    val status: String?,
    val createdAt: String?,
    val verifiedAt: String?,
)

internal class TestRowDto(val id: Long?, val title: String?, val testDate: String?, val marks: Double?, val maxMarks: Long?)

internal class ProgressDto(
    val batchId: Long?,
    val batchName: String?,
    val topicsTotal: Long?,
    val topicsDone: Long?,
    val topics: List<TopicDto>,
)

internal class TopicDto(val id: Long?, val title: String?, val status: String?, val masteryPct: Double?)

internal class AttendanceWindowDto(val startIso: String?, val endIso: String?, val cells: List<AttendanceCellDto>?)

internal class AttendanceCellDto(
    val date: String?,
    val present: Long?,
    val absent: Long?,
    val late: Long?,
    val total: Long?,
    val status: String?,
)
