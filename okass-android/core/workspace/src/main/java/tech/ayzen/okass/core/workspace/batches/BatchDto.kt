package tech.ayzen.okass.core.workspace.batches

/** What the parser read. Every field is nullable: a missing or wrong-typed field is null, never a default. */
internal data class BatchSummaryDto(
    val id: Long?,
    val name: String?,
    val subject: String?,
    val classLevel: String?,
    val teacherName: String?,
    val status: String?,
    val classDays: List<String>?,
    val startTime: String?,
    val endTime: String?,
    val location: String?,
    val monthlyFee: Long?,
    val capacity: Long?,
    val studentCount: Long?,
    val dueBdt: Long?,
    val nextSessionDate: String?,
)

internal data class BatchListDto(val batches: List<BatchSummaryDto>?, val received: Int)

internal data class BatchDetailDto(
    val id: Long?,
    val name: String?,
    val subject: String?,
    val classLevel: String?,
    val classDays: List<String>?,
    val startTime: String?,
    val endTime: String?,
    val location: String?,
    val capacity: Long?,
    val enrolled: Long?,
    val monthlyFee: Long?,
    val status: String?,
    val archivedAt: String?,
    val institutionNames: List<String>?,
    val curriculumValues: List<String>?,
)

internal data class RosterStudentDto(
    val enrollmentId: Long?,
    val studentId: Long?,
    val fullName: String?,
    val nickname: String?,
    val joinedAt: String?,
    val feeOverride: Long?,
    val dueBdt: Long?,
    val testPct: Double?,
)

internal data class BatchRosterDto(
    val batchId: Long?,
    val batchName: String?,
    val capacity: Long?,
    val status: String?,
    val students: List<RosterStudentDto>?,
    val received: Int,
)
