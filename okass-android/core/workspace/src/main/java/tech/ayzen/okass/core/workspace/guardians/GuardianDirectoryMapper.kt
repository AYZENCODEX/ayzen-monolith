package tech.ayzen.okass.core.workspace.guardians

/**
 * Turns the parsed body into a [GuardianDirectory]. Without a `guardians` list there is nothing to show, so the whole
 * answer is refused (an empty list is a real answer: no guardians yet). A row with no id cannot be opened and is left
 * out, and so is a second row with an id already seen. A row with some fields missing is kept, so that a guardian never
 * disappears because one field was unreadable.
 */
internal object GuardianDirectoryMapper {
    fun toDirectory(dto: GuardianDirectoryDto): GuardianDirectory? {
        val rows = dto.guardians ?: return null
        val seen = HashSet<Long>()
        val all = rows.mapNotNull { row -> row.linkId?.takeIf(seen::add)?.let { toGuardian(it, row) } }
        val unlinked = dto.withoutGuardian.orEmpty().mapNotNull { row ->
            row.id?.let { StudentWithoutGuardian(it, row.fullName.clean()) }
        }
        return GuardianDirectory(
            guardians = all.take(GuardianDirectory.MAX_GUARDIANS),
            truncated = all.size > GuardianDirectory.MAX_GUARDIANS,
            withoutGuardian = unlinked,
            withoutGuardianMayBeMore = unlinked.size >= GuardianDirectory.SERVER_WITHOUT_GUARDIAN_LIMIT,
            totals = dto.totals?.let { GuardianTotals(it.guardians, it.withDue, it.whatsappOff) },
        )
    }

    private fun toGuardian(linkId: Long, row: GuardianRowDto) = GuardianSummary(
        linkId = linkId,
        name = row.name.clean(),
        relation = row.relation.clean(),
        maskedPhone = row.maskedPhone,
        whatsappOptIn = row.whatsappOptIn,
        dueBdt = row.dueBdt,
        students = row.students.orEmpty().mapNotNull { child ->
            child.id?.let { id ->
                GuardianChild(
                    id = id,
                    fullName = child.fullName.clean(),
                    dueBdt = child.dueBdt,
                    batches = child.batches.orEmpty().mapNotNull { batch ->
                        batch.id?.let { GuardianBatch(it, batch.name.clean()) }
                    },
                )
            }
        },
    )

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }
}
