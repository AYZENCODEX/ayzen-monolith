package tech.ayzen.okass.core.workspace.summary

/*
 * What `GET /api/coaching/console/summary` sends, field for field. Every field is nullable: the parser puts null
 * for anything missing or of the wrong type, and the mapper decides what that means. Nothing here is a default.
 * Money is whole taka. Counts arrive as integers.
 */

internal class ConsoleSummaryDto(
    val workspace: WorkspaceDto?,
    val counts: CountsDto?,
    val money: MoneyDto?,
    val attendance: AttendanceDto?,
    val messages: MessagesDto?,
    val tests: TestsDto?,
    val series: List<SeriesPointDto>?,
    val absences: List<AbsenceDto>?,
)

internal class WorkspaceDto(val name: String?, val role: String?, val planKey: String?)

internal class CountsDto(val students: Long?, val activeBatches: Long?, val newStudentsThisMonth: Long?)

internal class MoneyDto(
    val openInvoices: Long?,
    val duesTotal: Long?,
    val overdueCount: Long?,
    val collectedThisMonth: Long?,
    val pendingClaims: Long?,
    val pendingClaimsAmount: Long?,
)

internal class AttendanceDto(val marked: Long?, val present: Long?, val late: Long?, val absent: Long?, val presentPct: Long?)

internal class MessagesDto(val queued: Long?, val failed: Long?, val sentLast7Days: Long?, val skipped: Long?)

internal class TestsDto(val thisMonth: Long?, val averagePct: Long?)

internal class SeriesPointDto(val day: String?, val collected: Long?, val attendancePct: Long?)

internal class AbsenceDto(val id: Long?, val name: String?, val nickname: String?, val absences: Long?, val marked: Long?)
