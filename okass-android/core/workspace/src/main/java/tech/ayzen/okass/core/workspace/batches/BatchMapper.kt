package tech.ayzen.okass.core.workspace.batches

/**
 * Turns parsed batch answers into the models. A batch or student without a positive id or without a name cannot be shown
 * or opened, so it is left out (it still counts in `received`). Negative money or counts become null. Capacity must be at
 * least 1. A status other than `active` or `archived` is null, not a guess.
 */
internal object BatchMapper {
    fun toList(dto: BatchListDto): BatchList? {
        val all = dto.batches ?: return null
        val rows = all.mapNotNull(::toSummary)
        return BatchList(rows = rows.take(BatchList.MAX_ROWS), received = dto.received)
    }

    fun toDetail(dto: BatchDetailDto): BatchDetail? {
        val id = dto.id?.takeIf { it > 0 } ?: return null
        val name = dto.name.clean() ?: return null
        return BatchDetail(
            id = id,
            name = name,
            subject = dto.subject.clean(),
            classLevel = dto.classLevel.clean(),
            classDays = dto.classDays.orEmpty().mapNotNull { it.clean() },
            startTime = dto.startTime.clean(),
            endTime = dto.endTime.clean(),
            location = dto.location.clean(),
            capacity = dto.capacity.capacity(),
            enrolled = dto.enrolled.nonNegative(),
            monthlyFee = dto.monthlyFee.nonNegative(),
            status = dto.status.status(),
            archivedAt = dto.archivedAt.clean(),
            institutionNames = dto.institutionNames.orEmpty().mapNotNull { it.clean() },
            curriculumValues = dto.curriculumValues.orEmpty().mapNotNull { it.clean() },
        )
    }

    fun toRoster(dto: BatchRosterDto): BatchRoster? {
        val id = dto.batchId?.takeIf { it > 0 } ?: return null
        val name = dto.batchName.clean() ?: return null
        val students = dto.students ?: return null
        return BatchRoster(
            batchId = id,
            batchName = name,
            capacity = dto.capacity.capacity(),
            status = dto.status.status(),
            students = students.mapNotNull(::toStudent).take(BatchRoster.MAX_STUDENTS),
            received = dto.received,
        )
    }

    private fun toSummary(dto: BatchSummaryDto): BatchSummary? {
        val id = dto.id?.takeIf { it > 0 } ?: return null
        val name = dto.name.clean() ?: return null
        return BatchSummary(
            id = id,
            name = name,
            subject = dto.subject.clean(),
            classLevel = dto.classLevel.clean(),
            teacherName = dto.teacherName.clean(),
            status = dto.status.status(),
            classDays = dto.classDays.orEmpty().mapNotNull { it.clean() },
            startTime = dto.startTime.clean(),
            endTime = dto.endTime.clean(),
            location = dto.location.clean(),
            monthlyFee = dto.monthlyFee.nonNegative(),
            capacity = dto.capacity.capacity(),
            studentCount = dto.studentCount.nonNegative(),
            dueBdt = dto.dueBdt.nonNegative(),
            nextSessionDate = dto.nextSessionDate.clean(),
        )
    }

    private fun toStudent(dto: RosterStudentDto): RosterStudent? {
        val id = dto.studentId?.takeIf { it > 0 } ?: return null
        val name = dto.fullName.clean() ?: return null
        return RosterStudent(
            enrollmentId = dto.enrollmentId?.takeIf { it > 0 },
            studentId = id,
            fullName = name,
            nickname = dto.nickname.clean(),
            joinedAt = dto.joinedAt.clean(),
            feeOverride = dto.feeOverride.nonNegative(),
            dueBdt = dto.dueBdt.nonNegative(),
            testPct = dto.testPct?.takeIf { it in 0.0..MAX_PERCENT },
        )
    }

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

    private fun Long?.nonNegative(): Long? = this?.takeIf { it >= 0 }

    private fun Long?.capacity(): Int? = this?.takeIf { it in 1..Int.MAX_VALUE }?.toInt()

    private fun String?.status(): BatchStatus? = when (this) {
        "active" -> BatchStatus.ACTIVE
        "archived" -> BatchStatus.ARCHIVED
        else -> null
    }

    /** Test averages are percentages of marks; a value above this is not one. */
    private const val MAX_PERCENT = 1000.0
}
