package tech.ayzen.okass.students

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.style.TextAlign
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassComponentTokens
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.FilterChipRow
import tech.ayzen.okass.core.designsystem.component.ListRow
import tech.ayzen.okass.core.designsystem.component.SearchField
import tech.ayzen.okass.core.designsystem.state.EmptyState
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.designsystem.state.OfflineBanner
import tech.ayzen.okass.core.workspace.students.StudentRow
import tech.ayzen.okass.core.workspace.students.StudentScope
import tech.ayzen.okass.dashboard.DashboardFormat

/** What the owner can do on the list. Every function is a no-op by default, so previews and tests set only what they use. */
class StudentListControls(
    val searchText: String = "",
    /** True when the list on screen is the answer to a search, so an empty list can say "no match". */
    val searching: Boolean = false,
    val scope: StudentScope = StudentScope.ENROLLED,
    val loadingMore: Boolean = false,
    /** Set when a further page failed and the earlier pages are still shown. */
    val loadMoreProblem: StudentsProblem? = null,
    val onSearchTextChange: (String) -> Unit = {},
    val onSearch: () -> Unit = {},
    val onScopeSelected: (StudentScope) -> Unit = {},
    val onRetry: () -> Unit = {},
    val onLoadMore: () -> Unit = {},
    val onOpenStudent: (Long) -> Unit = {},
)

/**
 * The student list: a search box, an enrolment filter and one bounded page at a time. Only fields the server sent are
 * shown. A row opens the student. No guardian contact detail is shown here.
 */
@Composable
fun StudentListScreen(state: StudentListUiState, controls: StudentListControls, modifier: Modifier = Modifier) {
    val spacing = OkassDesign.spacing
    Column(modifier.fillMaxSize()) {
        Column(
            Modifier.fillMaxWidth().padding(horizontal = spacing.screenPadding, vertical = spacing.sm),
            verticalArrangement = Arrangement.spacedBy(spacing.sm),
        ) {
            SearchField(
                query = controls.searchText,
                onQueryChange = controls.onSearchTextChange,
                label = stringResource(R.string.students_search_label),
                onSearch = controls.onSearch,
            )
            FilterChipRow(
                options = StudentScope.entries,
                isSelected = { it == controls.scope },
                label = { stringResource(it.label) },
                onClick = controls.onScopeSelected,
            )
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (state) {
                StudentListUiState.Loading ->
                    LoadingState(Modifier.fillMaxSize(), message = stringResource(R.string.students_loading))

                is StudentListUiState.Loaded ->
                    if (state.students.isEmpty()) Empty(controls) else Students(state, controls)

                is StudentListUiState.Unavailable -> Unavailable(state.problem, controls.onRetry)
            }
        }
    }
}

@get:StringRes
private val StudentScope.label: Int
    get() = when (this) {
        StudentScope.ENROLLED -> R.string.students_filter_enrolled
        StudentScope.ALL -> R.string.students_filter_all
    }

@Composable
private fun Empty(controls: StudentListControls) {
    if (controls.searching) {
        EmptyState(
            stringResource(R.string.students_no_match_title),
            stringResource(R.string.students_no_match_body),
            Modifier.fillMaxSize(),
        )
    } else {
        EmptyState(
            stringResource(R.string.students_empty_title),
            stringResource(R.string.students_empty_body),
            Modifier.fillMaxSize(),
        )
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
                stringResource(R.string.students_unavailable_title),
                stringResource(R.string.students_unavailable_body),
                Modifier.fillMaxSize(),
            )

        // The session state is already moving the app to sign-in.
        StudentsProblem.SIGNED_OUT -> Unit
    }
}

@Composable
private fun Students(state: StudentListUiState.Loaded, controls: StudentListControls) {
    LazyColumn(Modifier.fillMaxSize()) {
        items(state.students, key = { it.id }) { student ->
            StudentItem(student, onClick = { controls.onOpenStudent(student.id) })
            HorizontalDivider()
        }
        item(key = "footer") { Footer(state, controls) }
    }
}

@Composable
private fun StudentItem(student: StudentRow, onClick: () -> Unit) {
    val title = student.nickname?.let { stringResource(R.string.students_name_with_nickname, student.fullName, it) } ?: student.fullName
    val batches = if (student.batches.isEmpty()) {
        stringResource(R.string.students_no_batch)
    } else {
        student.batches.joinToString(", ") { it.batchName }
    }
    val supporting = listOfNotNull(batches, student.schoolCollege).joinToString(" \u00B7 ")
    val owes = (student.dueBdt ?: 0L) > 0L
    ListRow(
        title = title,
        supporting = supporting,
        onClick = onClick,
        trailing = if (owes) {
            { Dues(student) }
        } else {
            null
        },
    )
}

/** What the student still owes. Shown only when the server sent a positive amount: a missing or zero figure shows nothing. */
@Composable
private fun Dues(student: StudentRow) {
    val due = student.dueBdt?.takeIf { it > 0L } ?: return
    val overdue = student.overdueBdt?.takeIf { it > 0L }
    val dueText = stringResource(R.string.students_due, DashboardFormat.taka(due).orEmpty())
    val dueSpoken = stringResource(R.string.students_due, DashboardFormat.takaSpoken(due).orEmpty())
    val overdueText = overdue?.let { stringResource(R.string.students_overdue, DashboardFormat.taka(it).orEmpty()) }
    val overdueSpoken = overdue?.let { stringResource(R.string.students_overdue, DashboardFormat.takaSpoken(it).orEmpty()) }
    val spoken = listOfNotNull(dueSpoken, overdueSpoken).joinToString(". ")
    // The taka sign is not reliably spoken, so one sentence replaces the two visible lines for screen readers.
    Column(Modifier.clearAndSetSemantics { contentDescription = spoken }, horizontalAlignment = Alignment.End) {
        Text(dueText, style = MaterialTheme.typography.labelLarge)
        if (overdueText != null) {
            Text(overdueText, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
    }
}

@Composable
private fun Footer(state: StudentListUiState.Loaded, controls: StudentListControls) {
    val spacing = OkassDesign.spacing
    val loadedCount = state.students.size
    val allShown = !state.canLoadMore && !state.capped
    Column(
        Modifier.fillMaxWidth().padding(spacing.screenPadding),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(spacing.sm),
    ) {
        val summary = if (allShown) {
            pluralStringResource(
                R.plurals.students_count,
                state.total.coerceAtMost(Int.MAX_VALUE.toLong()).toInt(),
                DashboardFormat.grouped(state.total),
            )
        } else {
            stringResource(R.string.students_showing, DashboardFormat.grouped(loadedCount.toLong()), DashboardFormat.grouped(state.total))
        }
        Text(summary, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        when {
            state.capped -> Text(
                stringResource(R.string.students_capped, DashboardFormat.grouped(loadedCount.toLong())),
                style = MaterialTheme.typography.bodyMedium,
                textAlign = TextAlign.Center,
            )

            controls.loadMoreProblem != null -> {
                val message = if (controls.loadMoreProblem == StudentsProblem.NETWORK) {
                    R.string.students_load_more_failed_network
                } else {
                    R.string.students_load_more_failed_server
                }
                OfflineBanner(message = stringResource(message), onRetry = controls.onLoadMore, retrying = controls.loadingMore)
            }

            state.canLoadMore -> Button(
                onClick = controls.onLoadMore,
                enabled = !controls.loadingMore,
                modifier = Modifier.heightIn(min = OkassComponentTokens.minTouchTarget),
            ) {
                Text(stringResource(if (controls.loadingMore) R.string.students_loading_more else R.string.students_show_more))
            }
        }
    }
}
