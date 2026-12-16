package tech.ayzen.okass.core.workspace.summary

import java.time.LocalDate

/*
 * The owner's business overview as the screens use it. A null figure means the server did not send it (or sent
 * something unusable), and the screen shows "—". A zero means the server said zero. Money is whole taka.
 */

data class Counts(val students: Long?, val activeBatches: Long?, val newStudentsThisMonth: Long?)

data class Money(
    /** Invoices not yet paid or voided. */
    val openInvoices: Long?,
    val duesTotal: Long?,
    val overdueCount: Long?,
    val collectedThisMonth: Long?,
    val pendingClaims: Long?,
    val pendingClaimsAmount: Long?,
)

/** From the most recent class day that has attendance, not necessarily today. All null when none is recorded. */
data class AttendanceSummary(val marked: Long?, val present: Long?, val late: Long?, val absent: Long?, val presentPercent: Int?)

data class MessageStatus(val queued: Long?, val failed: Long?, val sentLast7Days: Long?, val skipped: Long?)

data class TestSummary(val thisMonth: Long?, val averagePercent: Int?)

/** One calendar day of the trend. The server decides what a day means; no time zone is applied here. */
data class DayPoint(val day: LocalDate, val collected: Long?, val attendancePercent: Int?)

data class AbsenceRow(val studentId: Long, val name: String, val nickname: String?, val absences: Long, val marked: Long)

data class ConsoleSummary(
    val workspaceName: String,
    val role: String,
    val counts: Counts,
    val money: Money,
    val attendance: AttendanceSummary,
    val messages: MessageStatus,
    val tests: TestSummary,
    val series: List<DayPoint>,
    val absences: List<AbsenceRow>,
)
