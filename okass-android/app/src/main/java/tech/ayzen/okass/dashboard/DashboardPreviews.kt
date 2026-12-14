package tech.ayzen.okass.dashboard

import android.content.res.Configuration
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.summary.AttendanceSummary
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.Counts
import tech.ayzen.okass.core.workspace.summary.DayPoint
import tech.ayzen.okass.core.workspace.summary.MessageStatus
import tech.ayzen.okass.core.workspace.summary.Money
import tech.ayzen.okass.core.workspace.summary.TestSummary
import java.time.LocalDate

/** Preview-only figures. They are never shown outside Android Studio's preview pane. */
private val previewFull = ConsoleSummary(
    workspaceName = "Sample Coaching Centre",
    role = "owner",
    counts = Counts(students = 142, activeBatches = 6, newStudentsThisMonth = 9),
    money = Money(
        openInvoices = 31,
        duesTotal = 248_500,
        overdueCount = 12,
        collectedThisMonth = 1_205_000,
        pendingClaims = 4,
        pendingClaimsAmount = 16_000,
    ),
    attendance = AttendanceSummary(marked = 98, present = 83, late = 6, absent = 9, presentPercent = 91),
    messages = MessageStatus(queued = 3, failed = 1, sentLast7Days = 240, skipped = 7),
    tests = TestSummary(thisMonth = 4, averagePercent = 68),
    series = emptyList(),
    absences = emptyList(),
)

/** A new workspace: the server has sent very little, and the screen must say so with dashes, not zeros. */
private val previewSparse = ConsoleSummary(
    workspaceName = "Sample Coaching Centre",
    role = "owner",
    counts = Counts(students = 0, activeBatches = null, newStudentsThisMonth = null),
    money = Money(null, null, null, null, null, null),
    attendance = AttendanceSummary(null, null, null, null, null),
    messages = MessageStatus(null, null, null, null),
    tests = TestSummary(null, null),
    series = emptyList(),
    absences = emptyList(),
)

@Preview(name = "Phone", widthDp = 360, heightDp = 900, showBackground = true)
@Preview(name = "Phone, dark", widthDp = 360, heightDp = 900, showBackground = true, uiMode = Configuration.UI_MODE_NIGHT_YES)
@Preview(name = "Tablet", widthDp = 1000, heightDp = 800, showBackground = true)
private annotation class DashboardPreview

@DashboardPreview
@Composable
private fun DashboardFullPreview() {
    OkassTheme { DashboardScreen(SummaryUiState.Loaded(previewFull), onRetry = {}) }
}

@Preview(name = "Sparse", widthDp = 360, heightDp = 900, showBackground = true)
@Composable
private fun DashboardSparsePreview() {
    OkassTheme { DashboardScreen(SummaryUiState.Loaded(previewSparse), onRetry = {}) }
}

@Preview(name = "Loading", widthDp = 360, heightDp = 400, showBackground = true)
@Composable
private fun DashboardLoadingPreview() {
    OkassTheme { DashboardScreen(SummaryUiState.Loading, onRetry = {}) }
}

@Preview(name = "Offline", widthDp = 360, heightDp = 400, showBackground = true)
@Composable
private fun DashboardOfflinePreview() {
    OkassTheme { DashboardScreen(SummaryUiState.Unavailable(SummaryProblem.NETWORK), onRetry = {}) }
}

@Preview(name = "Not allowed", widthDp = 360, heightDp = 400, showBackground = true)
@Composable
private fun DashboardNotAllowedPreview() {
    OkassTheme { DashboardScreen(SummaryUiState.Unavailable(SummaryProblem.NOT_ALLOWED), onRetry = {}) }
}

/** Preview-only daily figures: a quiet weekend, a missing class day (no attendance figure) and a busy payment day. */
private val previewSeries = List(14) { index ->
    DayPoint(
        day = LocalDate.of(2026, 12, 1).plusDays(index.toLong()),
        collected = if (index % 7 == 5 || index % 7 == 6) 0L else 4_000L + (index * 1_350L) % 9_000L,
        attendancePercent = if (index % 7 == 6) null else 78 + (index * 5) % 20,
    )
}

private val previewControls = DashboardControls(range = DashboardRange.TWO_WEEKS, onRangeSelected = {}, onRefresh = {})

@Preview(name = "Trend", widthDp = 360, heightDp = 1500, showBackground = true)
@Preview(name = "Trend, dark", widthDp = 360, heightDp = 1500, showBackground = true, uiMode = Configuration.UI_MODE_NIGHT_YES)
@Composable
private fun DashboardTrendPreview() {
    OkassTheme {
        DashboardScreen(
            SummaryUiState.Loaded(previewFull.copy(series = previewSeries)),
            onRetry = {},
            controls = previewControls,
        )
    }
}

@Preview(name = "Trend, no data", widthDp = 360, heightDp = 1500, showBackground = true)
@Composable
private fun DashboardTrendEmptyPreview() {
    OkassTheme { DashboardScreen(SummaryUiState.Loaded(previewFull), onRetry = {}, controls = previewControls) }
}

@Preview(name = "Refresh failed", widthDp = 360, heightDp = 1500, showBackground = true)
@Composable
private fun DashboardRefreshFailedPreview() {
    OkassTheme {
        DashboardScreen(
            SummaryUiState.Loaded(previewFull.copy(series = previewSeries)),
            onRetry = {},
            controls = DashboardControls(
                range = DashboardRange.MONTH,
                refreshProblem = SummaryProblem.NETWORK,
                onRangeSelected = {},
                onRefresh = {},
            ),
        )
    }
}
