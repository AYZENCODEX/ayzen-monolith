package tech.ayzen.okass.core.workspace.guardians

/**
 * What the parser read. A field that was missing or of the wrong type is null. A phone is already masked here, so even
 * `toString()` of these cannot show one.
 */
internal data class GuardianDirectoryDto(
    val guardians: List<GuardianRowDto>?,
    val withoutGuardian: List<UnlinkedStudentDto>?,
    val totals: GuardianTotalsDto?,
)

internal data class GuardianRowDto(
    val linkId: Long?,
    val maskedPhone: String?,
    val name: String?,
    val relation: String?,
    val whatsappOptIn: Boolean?,
    val dueBdt: Long?,
    val students: List<GuardianChildDto>?,
)

internal data class GuardianChildDto(val id: Long?, val fullName: String?, val dueBdt: Long?, val batches: List<GuardianBatchDto>?)

internal data class GuardianBatchDto(val id: Long?, val name: String?)

internal data class UnlinkedStudentDto(val id: Long?, val fullName: String?)

internal data class GuardianTotalsDto(val guardians: Long?, val withDue: Long?, val whatsappOff: Long?)
