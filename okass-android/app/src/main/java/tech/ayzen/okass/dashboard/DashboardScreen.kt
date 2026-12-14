package tech.ayzen.okass.dashboard

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.MetricTile
import tech.ayzen.okass.core.designsystem.state.EmptyState
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.designsystem.state.OfflineBanner
import tech.ayzen.okass.core.workspace.summary.AttendanceSummary
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.DayPoint
import tech.ayzen.okass.core.workspace.summary.MessageStatus
import tech.ayzen.okass.core.workspace.summary.TestSummary
import java.time.LocalDate

private val ContentMaxWidth = 840.dp

/**
 * What the owner can do to the figures. Everything defaults to "not offered", so a screen that passes nothing shows the
 * overview without range chips or pull-to-refresh.
 */
class DashboardControls(
    val range: DashboardRange = DashboardRange.DEFAULT,
    val refreshing: Boolean = false,
    /** Set when a refresh failed and the earlier figures are still shown. */
    val refreshProblem: SummaryProblem? = null,
    val onRangeSelected: ((DashboardRange) -> Unit)? = null,
    val onRefresh: (() -> Unit)? = null,
)

/**
 * The owner's overview, shown only for figures the server sent. A figure it did not send reads "—". Whole sections the
 * server left out (tests, messages) are not drawn at all. [notices] holds the paused-workspace and subscription warnings.
 */
@Composable
fun DashboardScreen(
    state: SummaryUiState,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    notices: @Composable () -> Unit = {},
    controls: DashboardControls = DashboardControls(),
) {
    when (state) {
        SummaryUiState.Loading -> LoadingState(modifier.fillMaxSize(), message = stringResource(R.string.dashboard_loading))
        is SummaryUiState.Loaded -> Loaded(state.summary, notices, controls, modifier)
        is SummaryUiState.Unavailable -> Unavailable(state.problem, onRetry, modifier)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Loaded(summary: ConsoleSummary, notices: @Composable () -> Unit, controls: DashboardControls, modifier: Modifier) {
    val onRefresh = controls.onRefresh
    if (onRefresh == null) {
        DashboardContent(summary, notices, controls, modifier)
    } else {
        PullToRefreshBox(isRefreshing = controls.refreshing, onRefresh = onRefresh, modifier = modifier.fillMaxSize()) {
            DashboardContent(summary, notices, controls, Modifier)
        }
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
private fun DashboardContent(
    summary: ConsoleSummary,
    notices: @Composable () -> Unit,
    controls: DashboardControls,
    modifier: Modifier,
) {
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
            RefreshFailed(controls)
            Text(summary.workspaceName, style = MaterialTheme.typography.headlineSmall, modifier = Modifier.semantics { heading() })
            notices()
            People(summary)
            Money(summary)
            Attendance(summary.attendance)
            Tests(summary.tests)
            Messages(summary.messages)
            Trend(summary.series, controls)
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

/** A failed refresh keeps the figures on screen and says so. Retrying is the owner's choice, never automatic. */
@Composable
private fun RefreshFailed(controls: DashboardControls) {
    val problem = controls.refreshProblem ?: return
    val message = if (problem == SummaryProblem.NETWORK) {
        R.string.dashboard_refresh_failed_network
    } else {
        R.string.dashboard_refresh_failed_server
    }
    OfflineBanner(message = stringResource(message), onRetry = controls.onRefresh, retrying = controls.refreshing)
}

@Composable
private fun Trend(series: List<DayPoint>, controls: DashboardControls) {
    SectionTitle(stringResource(R.string.dashboard_section_trend))
    controls.onRangeSelected?.let { RangeChips(controls.range, enabled = !controls.refreshing, onSelected = it) }
    val hasCollections = TrendMath.hasCollections(series)
    val hasAttendance = TrendMath.hasAttendance(series)
    if (!hasCollections && !hasAttendance) {
        // Nothing to draw: say what the empty chart means instead of drawing two flat charts.
        EmptyState(
            title = stringResource(R.string.dashboard_trend_empty_title),
            message = stringResource(R.string.dashboard_trend_empty_body),
        )
        return
    }
    val days = series.map { it.day }
    if (hasCollections) {
        val peak = TrendMath.peak(series) { it.collected }
        TrendChart(
            title = stringResource(R.string.dashboard_trend_collected),
            values = series.map { it.collected },
            days = days,
            fixedMax = null,
            peak = peak?.let { stringResource(R.string.dashboard_trend_peak, DashboardFormat.taka(it.value).orEmpty(), shortDate(it)) },
            peakSpoken = peak?.let {
                stringResource(R.string.dashboard_trend_peak, DashboardFormat.takaSpoken(it.value).orEmpty(), shortDate(it))
            },
        )
    } else {
        TrendNote(stringResource(R.string.dashboard_trend_collected), stringResource(R.string.dashboard_trend_no_payments))
    }
    if (hasAttendance) {
        TrendChart(
            title = stringResource(R.string.dashboard_trend_attendance),
            values = series.map { it.attendancePercent?.toLong() },
            days = days,
            fixedMax = 100L,
            peak = null,
            peakSpoken = null,
        )
    } else {
        TrendNote(stringResource(R.string.dashboard_trend_attendance), stringResource(R.string.dashboard_trend_no_attendance))
    }
}

@Composable
private fun RangeChips(selected: DashboardRange, enabled: Boolean, onSelected: (DashboardRange) -> Unit) {
    val spacing = OkassDesign.spacing
    Text(
        stringResource(R.string.dashboard_range_label),
        style = MaterialTheme.typography.labelMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(spacing.sm)) {
        for (option in DashboardRange.entries) {
            FilterChip(
                selected = option == selected,
                onClick = { onSelected(option) },
                enabled = enabled,
                label = { Text(pluralStringResource(R.plurals.dashboard_range_days, option.days, option.days)) },
            )
        }
    }
}

@Composable
private fun TrendNote(title: String, message: String) {
    Column(verticalArrangement = Arrangement.spacedBy(OkassDesign.spacing.xs)) {
        Text(title, style = MaterialTheme.typography.titleSmall)
        Text(message, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

private fun shortDate(peak: Peak) = DashboardFormat.shortDate(peak.day)

private val ChartHeight = 96.dp
private val EmptyTick = 2.dp

/** Bars for the days the server sent. A day with no figure gets a thin tick, not a bar, so it is not mistaken for 0. */
@Composable
private fun TrendChart(
    title: String,
    values: List<Long?>,
    days: List<LocalDate>,
    fixedMax: Long?,
    peak: String?,
    peakSpoken: String?,
) {
    val spacing = OkassDesign.spacing
    val fractions = TrendMath.barFractions(values, fixedMax)
    val bar = MaterialTheme.colorScheme.primary
    val tick = MaterialTheme.colorScheme.outline
    val dates = days.firstOrNull()?.let { first ->
        stringResource(R.string.dashboard_trend_dates, DashboardFormat.shortDate(first), DashboardFormat.shortDate(days.last()))
    }
    val description = listOfNotNull(title, dates, peakSpoken).joinToString(". ")
    Column(verticalArrangement = Arrangement.spacedBy(spacing.xs)) {
        Text(title, style = MaterialTheme.typography.titleSmall)
        // The picture is read as one sentence; the bars themselves carry no meaning for a screen reader.
        Canvas(
            Modifier
                .fillMaxWidth()
                .height(ChartHeight)
                .clearAndSetSemantics { contentDescription = description },
        ) {
            val count = fractions.size
            if (count == 0) return@Canvas
            val slot = size.width / count
            val barWidth = slot * 0.7f
            val tickHeight = EmptyTick.toPx()
            fractions.forEachIndexed { index, fraction ->
                val x = index * slot + (slot - barWidth) / 2f
                val height = if (fraction == null) tickHeight else maxOf(fraction * size.height, tickHeight)
                drawRoundRect(
                    color = if (fraction == null) tick else bar,
                    topLeft = Offset(x, size.height - height),
                    size = Size(barWidth, height),
                    cornerRadius = CornerRadius(2.dp.toPx()),
                )
            }
        }
        if (dates != null) {
            Text(dates, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        if (peak != null) Text(peak, style = MaterialTheme.typography.bodySmall)
    }
}
