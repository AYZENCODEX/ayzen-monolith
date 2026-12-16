package tech.ayzen.okass.core.workspace.students

/**
 * Turns the parsed list into a [StudentPage]. A row without an id or a name cannot be shown or opened, so it is left out;
 * it still counts in [StudentPage.received]. Without a `total` the page is unusable (the list could not say how much is
 * left), so the whole answer is refused rather than guessed.
 */
internal object StudentListMapper {
    fun toPage(dto: StudentListDto, offset: Int): StudentPage? {
        val total = dto.total?.takeIf { it >= 0 } ?: return null
        return StudentPage(
            students = dto.students.mapNotNull(::toRow),
            total = total,
            offset = offset,
            received = dto.students.size,
        )
    }

    private fun toRow(dto: StudentRowDto): StudentRow? {
        val id = dto.id ?: return null
        val name = dto.fullName?.trim().orEmpty()
        if (name.isEmpty()) return null
        return StudentRow(
            id = id,
            fullName = name,
            nickname = dto.nickname.clean(),
            schoolCollege = dto.schoolCollege.clean(),
            batches = dto.batches.mapNotNull(::toBatch),
            dueBdt = dto.dueBdt,
            overdueBdt = dto.overdueBdt,
        )
    }

    private fun toBatch(dto: StudentBatchDto): StudentBatch? {
        val enrollmentId = dto.enrollmentId ?: return null
        val batchId = dto.batchId ?: return null
        val name = dto.batchName.clean() ?: return null
        return StudentBatch(enrollmentId, batchId, name)
    }

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }
}
