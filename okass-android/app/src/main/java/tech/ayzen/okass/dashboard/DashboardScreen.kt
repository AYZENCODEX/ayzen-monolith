package tech.ayzen.okass.dashboard

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.MetricTile
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.workspace.summary.AttendanceSummary
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.MessageStatus
import tech.ayzen.okass.core.workspace.summary.TestSummary

private val ContentMaxWidth = 840.dp

/**
 * The owner's overview, shown only for figures the server sent. A figure it did not send reads "—". Whole sections the
 * server left out (tests, messages) are not drawn at all. [notices] holds the paused-workspace and subscription warnings.
 */
@Composable
fun DashboardScreen(state: SummaryUiState, onRetry: () -> Unit, modifier: Modifier = Modifier, notices: @Composable () -> Unit = {}) {
    when (state) {
        SummaryUiState.Loading -> LoadingState(modifier.fillMaxSize(), message = stringResource(R.string.dashboard_loading))
        is SummaryUiState.Loaded -> DashboardContent(state.summary, notices, modifier)
        is SummaryUiState.Unavailable -> Unavailable(state.problem, onRetry, modifier)
    }
}

@Composable
private fun Unavailable(problem: SummaryProblem, onRetry: () -> Unit, modifier: Modifier) {
    val retry = if (problem.canRetry) onRetry else null
    when (problem) {
        SummaryProblem.NETWORK ->
            ErrorState(
                stringResource(R.string.workspace_offline_title),
                stringResource(R.string.workspace_offline_body),
                modifier.fillMaxSize(),
                retry,
            )

        SummaryProblem.SERVER ->
            ErrorState(
                stringResource(R.string.workspace_server_title),
                stringResource(R.string.workspace_server_body),
                modifier.fillMaxSize(),
                retry,
            )

        SummaryProblem.NOT_ALLOWED ->
            ErrorState(
                stringResource(R.string.dashboard_unavailable_title),
                stringResource(R.string.dashboard_unavailable_body),
                modifier.fillMaxSize(),
            )

        // The session state is already moving the app to sign-in.
        SummaryProblem.SIGNED_OUT -> Unit
    }
}

@Composable
private fun DashboardContent(summary: ConsoleSummary, notices: @Composable () -> Unit, modifier: Modifier) {
    val spacing = OkassDesign.spacing
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        Column(
            modifier = Modifier
                .widthIn(max = ContentMaxWidth)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = spacing.screenPadding, vertical = spacing.lg),
            verticalArrangement = Arrangement.spacedBy(spacing.md),
        ) {
            Text(summary.workspaceName, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
            notices()
            People(summary)
            Money(summary)
            Attendance(summary.attendance)
            Tests(summary.tests)
            Messages(summary.messages)
            Spacer(Modifier.height(spacing.lg))
        }
    }
}

@Composable
private fun SectionTitle(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.titleMedium,
        modifier = Modifier
            .padding(top = OkassDesign.spacing.sm)
            .semantics { heading() },
    )
}

/** Tiles of one row, equally wide and equally tall. A lone tile keeps its width instead of stretching. */
@Composable
private fun TileRow(vararg tiles: @Composable (Modifier) -> Unit) {
    Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(OkassDesign.spacing.md)) {
        tiles.forEach { content -> content(Modifier.weight(1f).fillMaxHeight()) }
        if (tiles.size == 1) Spacer(Modifier.weight(1f))
    }
}

private fun tile(label: Int, value: String?, spoken: String? = null, supporting: String? = null): @Composable (Modifier) -> Unit =
    { modifier ->
        MetricTile(stringResource(label), value, modifier, supporting, valueDescription = spoken)
    }

@Composable
private fun People(summary: ConsoleSummary) {
    val counts = summary.counts
    SectionTitle(stringResource(R.string.dashboard_section_people))
    TileRow(
        tile(R.string.dashboard_students, DashboardFormat.count(counts.students)),
        tile(R.string.dashboard_batches, DashboardFormat.count(counts.activeBatches)),
    )
    // Shown only when the server sent it.
    if (counts.newStudentsThisMonth != null) {
        TileRow(tile(R.string.dashboard_new_students, DashboardFormat.count(counts.newStudentsThisMonth)))
    }
}

@Composable
private fun Money(summary: ConsoleSummary) {
    val money = summary.money
    val unpaid = money.openInvoices?.let { open ->
        pluralStringResource(
            R.plurals.dashboard_unpaid_invoices,
            open.coerceAtMost(Int.MAX_VALUE.toLong()).toInt(),
            DashboardFormat.grouped(open),
        )
    }
    val claimed = DashboardFormat.taka(money.pendingClaimsAmount)?.let { stringResource(R.string.dashboard_claims_amount, it) }
    SectionTitle(stringResource(R.string.dashboard_section_money))
    TileRow(
        tile(R.string.dashboard_dues, DashboardFormat.taka(money.duesTotal), DashboardFormat.takaSpoken(money.duesTotal), unpaid),
        tile(R.string.dashboard_overdue, DashboardFormat.count(money.overdueCount)),
    )
    TileRow(
        tile(
            R.string.dashboard_collected,
            DashboardFormat.taka(money.collectedThisMonth),
            DashboardFormat.takaSpoken(money.collectedThisMonth),
        ),
        tile(R.string.dashboard_claims, DashboardFormat.count(money.pendingClaims), supporting = claimed),
    )
}

@Composable
private fun Attendance(attendance: AttendanceSummary) {
    SectionTitle(stringResource(R.string.dashboard_section_attendance))
    // No records at all: one tile that says so, never a row of zeros.
    val marked = attendance.marked
    if (marked == null) {
        TileRow(tile(R.string.dashboard_attendance, null, supporting = stringResource(R.string.dashboard_attendance_none)))
        return
    }
    TileRow(
        tile(
            R.string.dashboard_attendance,
            DashboardFormat.percent(attendance.presentPercent),
            supporting = stringResource(R.string.dashboard_attendance_marked, DashboardFormat.grouped(marked)),
        ),
    )
    TileRow(
        tile(R.string.dashboard_present, DashboardFormat.count(attendance.present)),
        tile(R.string.dashboard_late, DashboardFormat.count(attendance.late)),
        tile(R.string.dashboard_absent, DashboardFormat.count(attendance.absent)),
    )
}

@Composable
private fun Tests(tests: TestSummary) {
    if (tests.thisMonth == null && tests.averagePercent == null) return
    SectionTitle(stringResource(R.string.dashboard_section_tests))
    TileRow(
        tile(R.string.dashboard_tests_count, DashboardFormat.count(tests.thisMonth)),
        tile(R.string.dashboard_tests_average, DashboardFormat.percent(tests.averagePercent)),
    )
}

@Composable
private fun Messages(messages: MessageStatus) {
    if (messages.queued == null && messages.failed == null && messages.sentLast7Days == null && messages.skipped == null) return
    SectionTitle(stringResource(R.string.dashboard_section_messages))
    TileRow(
        tile(R.string.dashboard_messages_queued, DashboardFormat.count(messages.queued)),
        tile(R.string.dashboard_messages_failed, DashboardFormat.count(messages.failed)),
    )
    TileRow(
        tile(R.string.dashboard_messages_sent, DashboardFormat.count(messages.sentLast7Days)),
        tile(R.string.dashboard_messages_skipped, DashboardFormat.count(messages.skipped)),
    )
}
