package tech.ayzen.okass.batches

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.FilterChipRow
import tech.ayzen.okass.core.designsystem.component.ListRow
import tech.ayzen.okass.core.designsystem.state.EmptyState
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.designsystem.state.OfflineBanner
import tech.ayzen.okass.core.workspace.batches.BatchStatus
import tech.ayzen.okass.core.workspace.batches.BatchSummary
import tech.ayzen.okass.dashboard.DashboardFormat
import tech.ayzen.okass.students.StudentsProblem
import tech.ayzen.okass.students.canRetry

private val ContentMaxWidth = 840.dp

/** What the owner can do on the list. The screen only reports these; the ViewModel decides what to do. */
class BatchListControls(
    val filter: BatchFilter,
    val sort: BatchSort,
    val refreshing: Boolean,
    val notice: StudentsProblem?,
    val onFilter: (BatchFilter) -> Unit,
    val onSort: (BatchSort) -> Unit,
    val onRefresh: () -> Unit,
)

/** The batch list. Figures are the server's own; a missing one is simply not shown. */
@Composable
fun BatchListScreen(state: BatchListUiState, controls: BatchListControls, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize(), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = ContentMaxWidth).fillMaxSize()) {
            when (state) {
                BatchListUiState.Loading -> LoadingState(Modifier.fillMaxSize(), stringResource(R.string.batches_loading))
                is BatchListUiState.Loaded -> Loaded(state, controls)
                is BatchListUiState.Unavailable -> Unavailable(state.problem, controls.onRefresh)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Loaded(state: BatchListUiState.Loaded, controls: BatchListControls) {
    val spacing = OkassDesign.spacing
    val shown = visibleBatches(state.list.rows, controls.filter, controls.sort)
    Column(Modifier.fillMaxSize()) {
        Controls(controls)
        controls.notice?.let { problem ->
            val message = if (problem == StudentsProblem.NETWORK) {
                R.string.batches_refresh_failed_network
            } else {
                R.string.batches_refresh_failed_server
            }
            OfflineBanner(message = stringResource(message), onRetry = controls.onRefresh, retrying = controls.refreshing)
        }
        PullToRefreshBox(isRefreshing = controls.refreshing, onRefresh = controls.onRefresh, modifier = Modifier.fillMaxSize()) {
            if (shown.isEmpty()) {
                Empty(controls.filter, state.list.rows.isEmpty())
            } else {
                LazyColumn(Modifier.fillMaxSize()) {
                    items(shown, key = { it.id }) { batch ->
                        BatchRow(batch)
                        HorizontalDivider()
                    }
                    item(key = "count") {
                        val count = shown.size
                        val text = if (state.list.truncated) {
                            stringResource(
                                R.string.batches_showing,
                                DashboardFormat.grouped(state.list.rows.size.toLong()),
                                DashboardFormat.grouped(state.list.received.toLong()),
                            )
                        } else {
                            pluralStringResource(R.plurals.batches_count, count, DashboardFormat.grouped(count.toLong()))
                        }
                        Text(
                            text,
                            Modifier.fillMaxWidth().padding(spacing.screenPadding),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Controls(controls: BatchListControls) {
    val spacing = OkassDesign.spacing
    Column(
        Modifier.padding(horizontal = spacing.screenPadding).padding(top = spacing.md),
        verticalArrangement = Arrangement.spacedBy(spacing.sm),
    ) {
        FilterChipRow(
            options = BatchFilter.entries,
            isSelected = { it == controls.filter },
            label = {
                stringResource(
                    when (it) {
                        BatchFilter.ACTIVE -> R.string.batches_filter_active
                        BatchFilter.ARCHIVED -> R.string.batches_filter_archived
                        BatchFilter.ALL -> R.string.batches_filter_all
                    },
                )
            },
            onClick = controls.onFilter,
        )
        Text(
            stringResource(R.string.batches_sort_label),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        FilterChipRow(
            options = BatchSort.entries,
            isSelected = { it == controls.sort },
            label = {
                stringResource(
                    when (it) {
                        BatchSort.NAME -> R.string.batches_sort_name
                        BatchSort.STUDENTS -> R.string.batches_sort_students
                        BatchSort.DUE -> R.string.batches_sort_due
                    },
                )
            },
            onClick = controls.onSort,
        )
    }
}

@Composable
private fun Empty(filter: BatchFilter, noBatchesAtAll: Boolean) {
    val (title, body) = when {
        noBatchesAtAll -> R.string.batches_empty_title to R.string.batches_empty_body
        filter == BatchFilter.ARCHIVED -> R.string.batches_empty_archived_title to R.string.batches_empty_archived_body
        else -> R.string.batches_empty_active_title to R.string.batches_empty_active_body
    }
    EmptyState(stringResource(title), stringResource(body), Modifier.fillMaxSize())
}

@Composable
private fun BatchRow(batch: BatchSummary) {
    val archived = stringResource(R.string.batches_archived).takeIf { batch.status == BatchStatus.ARCHIVED }
    val subject = listOfNotNull(batch.subject, batch.classLevel).joinToString(" · ").ifEmpty { null }
    val next = BatchFormat.nextClass(batch.nextSessionDate)?.let { stringResource(R.string.batches_next_class, it) }
    val line = listOfNotNull(batch.teacherName, next).joinToString(" · ").ifEmpty { null }
    val supporting = listOfNotNull(archived, subject, BatchFormat.schedule(batch), line).joinToString("\n").ifEmpty { null }
    ListRow(
        title = batch.name,
        supporting = supporting,
        trailing = if (batch.studentCount == null && (batch.dueBdt ?: 0L) <= 0L) null else ({ Figures(batch) }),
    )
}

@Composable
private fun Figures(batch: BatchSummary) {
    val students = batch.studentCount?.let { count ->
        val seats = batch.capacity
        if (seats != null) {
            stringResource(R.string.batches_students_of, DashboardFormat.grouped(count), seats)
        } else {
            val plural = count.coerceAtMost(Int.MAX_VALUE.toLong()).toInt()
            pluralStringResource(R.plurals.batches_students, plural, DashboardFormat.grouped(count))
        }
    }
    val due = batch.dueBdt?.takeIf { it > 0L }
    val spoken = due?.let { stringResource(R.string.students_due, DashboardFormat.takaSpoken(it).orEmpty()) }
    Column(horizontalAlignment = Alignment.End) {
        if (students != null) Text(students, style = MaterialTheme.typography.bodyMedium)
        if (due != null) {
            Text(
                stringResource(R.string.students_due, DashboardFormat.taka(due).orEmpty()),
                Modifier.clearAndSetSemantics { contentDescription = spoken.orEmpty() },
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.error,
            )
        }
    }
}

@Composable
private fun Unavailable(problem: StudentsProblem, onRetry: () -> Unit) {
    val retry = if (problem.canRetry) onRetry else null
    when (problem) {
        StudentsProblem.NETWORK ->
            ErrorState(
                stringResource(R.string.workspace_offline_title),
                stringResource(R.string.workspace_offline_body),
                Modifier.fillMaxSize(),
                retry,
            )

        StudentsProblem.SERVER ->
            ErrorState(
                stringResource(R.string.workspace_server_title),
                stringResource(R.string.workspace_server_body),
                Modifier.fillMaxSize(),
                retry,
            )

        StudentsProblem.NOT_ALLOWED ->
            ErrorState(
                stringResource(R.string.batches_unavailable_title),
                stringResource(R.string.batches_unavailable_body),
                Modifier.fillMaxSize(),
            )

        StudentsProblem.SIGNED_OUT -> Unit
    }
}
