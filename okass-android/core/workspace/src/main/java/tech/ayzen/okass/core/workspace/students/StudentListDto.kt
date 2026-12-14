package tech.ayzen.okass.core.workspace.students

/** The student list as the server sends it. A field that was missing or of the wrong type is null. */
internal data class StudentListDto(val total: Long?, val students: List<StudentRowDto>)

internal data class StudentRowDto(
    val id: Long?,
    val fullName: String?,
    val nickname: String?,
    val schoolCollege: String?,
    val batches: List<StudentBatchDto>,
    val dueBdt: Long?,
    val overdueBdt: Long?,
)

internal data class StudentBatchDto(val enrollmentId: Long?, val batchId: Long?, val batchName: String?)
