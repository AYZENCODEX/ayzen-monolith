package tech.ayzen.okass.core.workspace.students

/**
 * Turns the parsed body into a [StudentDetail]. Without the student's id and name there is nothing to show, so the whole
 * answer is refused. In a section, only a row with no id (or an attendance cell with no date) is left out: a row with
 * some figures missing is kept, so that an invoice or a payment never disappears because one field was unreadable.
 */
internal object StudentDetailMapper {
    fun toDetail(dto: StudentDetailDto): StudentDetail? {
        val profile = dto.student?.let(::toProfile) ?: return null
        return StudentDetail(
            profile = profile,
            enrollments = dto.batches?.mapNotNull { row ->
                row.batchId?.let { StudentEnrollment(it, row.batchName.clean(), row.status.clean(), row.joinedAt.clean()) }
            },
            guardians = dto.guardians?.mapNotNull { row ->
                row.id?.let { StudentGuardian(it, row.name.clean(), row.relation.clean(), row.whatsappOptIn) }
            },
            metrics = dto.metrics?.let {
                StudentMetrics(it.absenceRatePct, it.testPerformancePct, it.sessions, it.present, it.absent)
            },
            dues = dto.payment?.let { StudentDues(it.dueBdt, it.state.clean()) },
            invoices = dto.invoices?.mapNotNull(::toInvoice),
            payments = dto.payments?.mapNotNull(::toPayment),
            tests = dto.tests?.mapNotNull { row ->
                row.id?.let { StudentTestResult(it, row.title.clean(), row.testDate.clean(), row.marks, row.maxMarks) }
            },
            progress = dto.progress?.mapNotNull(::toProgress),
            attendance = dto.attendance?.let(::toAttendance),
        )
    }

    private fun toProfile(dto: ProfileDto): StudentProfile? {
        val id = dto.id ?: return null
        val name = dto.fullName.clean() ?: return null
        return StudentProfile(
            id = id,
            fullName = name,
            nickname = dto.nickname.clean(),
            schoolCollege = dto.schoolCollege.clean(),
            curriculum = dto.curriculum.clean(),
            fatherName = dto.fatherName.clean(),
            motherName = dto.motherName.clean(),
            address = dto.address.clean(),
            residentialAddress = dto.residentialAddress.clean(),
        )
    }

    private fun toInvoice(dto: InvoiceRowDto): StudentInvoice? {
        val id = dto.id ?: return null
        return StudentInvoice(id, dto.period.clean(), dto.amount, dto.dueAt.clean(), dto.status.clean(), dto.paidAt.clean())
    }

    private fun toPayment(dto: PaymentRowDto): StudentPayment? {
        val id = dto.id ?: return null
        return StudentPayment(
            id = id,
            invoiceId = dto.invoiceId,
            period = dto.period.clean(),
            method = dto.method.clean(),
            amount = dto.amount,
            status = dto.status.clean(),
            createdAt = dto.createdAt.clean(),
            verifiedAt = dto.verifiedAt.clean(),
        )
    }

    private fun toProgress(dto: ProgressDto): StudentProgress? {
        val batchId = dto.batchId ?: return null
        return StudentProgress(
            batchId = batchId,
            batchName = dto.batchName.clean(),
            topicsTotal = dto.topicsTotal,
            topicsDone = dto.topicsDone,
            topics = dto.topics.mapNotNull { topic ->
                topic.id?.let { StudentTopic(it, topic.title.clean(), topic.status.clean(), topic.masteryPct) }
            },
        )
    }

    private fun toAttendance(dto: AttendanceWindowDto): StudentAttendance? {
        val cells = dto.cells ?: return null
        return StudentAttendance(
            from = dto.startIso.clean(),
            to = dto.endIso.clean(),
            // The server sends one cell per day of the window; a day with no session has a total of 0.
            days = cells.mapNotNull { cell ->
                val date = cell.date.clean() ?: return@mapNotNull null
                if (cell.total == 0L) return@mapNotNull null
                AttendanceDay(date, cell.present, cell.absent, cell.late, cell.status.clean())
            },
        )
    }

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }
}
