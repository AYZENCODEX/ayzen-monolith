package tech.ayzen.okass.core.workspace.summary

import java.time.LocalDate
import java.time.format.DateTimeParseException

/**
 * Turns the wire DTO into the domain model. The rules are in one place so they can be tested:
 * - A count or an amount below zero is not believable, so it becomes null. Zero stays zero.
 * - A percentage outside 0 to 100 becomes null. Test averages may pass 100 (bonus marks), so they only need to be >= 0.
 * - No attendance is recorded when `marked` is missing or 0, and then the whole block is null, never "0 present".
 * - The lists are capped, and entries that cannot be read are left out.
 * - Nothing is calculated here: the server owns the arithmetic, so a missing percentage stays missing.
 * Returns null when the workspace block (name and role) is missing, because the answer cannot be attributed to an account.
 */
internal object ConsoleSummaryMapper {
    const val MAX_SERIES_POINTS = 60
    const val MAX_ABSENCES = 20

    fun toDomain(dto: ConsoleSummaryDto): ConsoleSummary? {
        val name = dto.workspace?.name ?: return null
        val role = dto.workspace.role ?: return null
        return ConsoleSummary(
            workspaceName = name,
            role = role,
            counts = Counts(
                students = dto.counts?.students.count(),
                activeBatches = dto.counts?.activeBatches.count(),
                newStudentsThisMonth = dto.counts?.newStudentsThisMonth.count(),
            ),
            money = Money(
                openInvoices = dto.money?.openInvoices.count(),
                duesTotal = dto.money?.duesTotal.count(),
                overdueCount = dto.money?.overdueCount.count(),
                collectedThisMonth = dto.money?.collectedThisMonth.count(),
                pendingClaims = dto.money?.pendingClaims.count(),
                pendingClaimsAmount = dto.money?.pendingClaimsAmount.count(),
            ),
            attendance = attendance(dto.attendance),
            messages = MessageStatus(
                queued = dto.messages?.queued.count(),
                failed = dto.messages?.failed.count(),
                sentLast7Days = dto.messages?.sentLast7Days.count(),
                skipped = dto.messages?.skipped.count(),
            ),
            tests = TestSummary(
                thisMonth = dto.tests?.thisMonth.count(),
                averagePercent = dto.tests?.averagePct.count().asInt(),
            ),
            series = dto.series.orEmpty().mapNotNull(::point).take(MAX_SERIES_POINTS),
            absences = dto.absences.orEmpty().mapNotNull(::absence).take(MAX_ABSENCES),
        )
    }

    private fun attendance(dto: AttendanceDto?): AttendanceSummary {
        val marked = dto?.marked.count()
        if (dto == null || marked == null || marked == 0L) return AttendanceSummary(null, null, null, null, null)
        return AttendanceSummary(marked, dto.present.count(), dto.late.count(), dto.absent.count(), dto.presentPct.percent())
    }

    private fun point(dto: SeriesPointDto): DayPoint? {
        val day = try {
            LocalDate.parse(dto.day ?: return null)
        } catch (_: DateTimeParseException) {
            return null
        }
        return DayPoint(day, dto.collected.count(), dto.attendancePct.percent())
    }

    private fun absence(dto: AbsenceDto): AbsenceRow? {
        val id = dto.id ?: return null
        val name = dto.name?.takeIf { it.isNotBlank() } ?: return null
        val absences = dto.absences.count() ?: return null
        val marked = dto.marked.count() ?: return null
        return AbsenceRow(id, name, dto.nickname?.takeIf { it.isNotBlank() }, absences, marked)
    }

    private fun Long?.count(): Long? = this?.takeIf { it >= 0 }

    private fun Long?.asInt(): Int? = this?.takeIf { it <= Int.MAX_VALUE }?.toInt()

    private fun Long?.percent(): Int? = this?.takeIf { it in 0..100 }?.toInt()
}
