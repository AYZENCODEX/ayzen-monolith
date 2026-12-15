package tech.ayzen.okass.guardians

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.ListRow
import tech.ayzen.okass.core.designsystem.state.EmptyState
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectory
import tech.ayzen.okass.core.workspace.guardians.GuardianSummary
import tech.ayzen.okass.dashboard.DashboardFormat
import tech.ayzen.okass.students.StudentsProblem
import tech.ayzen.okass.students.canRetry

/** At most this many children are named on a row; the rest are counted. */
internal const val MAX_CHILDREN_NAMED = 3

/**
 * The guardian list. Only the masked phone is ever shown. [onOpenGuardian] receives the link id, never a phone number;
 * while it is null (there is no detail screen yet) rows are plain text and cannot be tapped.
 */
@Composable
fun GuardianListScreen(
    state: GuardianListUiState,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    onOpenGuardian: ((Long) -> Unit)? = null,
) {
    Box(modifier.fillMaxSize()) {
        when (state) {
            GuardianListUiState.Loading -> LoadingState(Modifier.fillMaxSize(), message = stringResource(R.string.guardians_loading))

            is GuardianListUiState.Loaded ->
                if (state.directory.guardians.isEmpty() && state.directory.withoutGuardian.isEmpty()) {
                    EmptyState(
                        stringResource(R.string.guardians_empty_title),
                        stringResource(R.string.guardians_empty_body),
                        Modifier.fillMaxSize(),
                    )
                } else {
                    Directory(state.directory, onOpenGuardian)
                }

            is GuardianListUiState.Unavailable -> Unavailable(state.problem, onRetry)
        }
    }
}

@Composable
private fun Directory(directory: GuardianDirectory, onOpen: ((Long) -> Unit)?) {
    val spacing = OkassDesign.spacing
    LazyColumn(Modifier.fillMaxSize()) {
        items(directory.guardians, key = { it.linkId }) { guardian ->
            GuardianItem(guardian, onClick = onOpen?.let { open -> { open(guardian.linkId) } })
            HorizontalDivider()
        }
        item(key = "summary") {
            val total = directory.totals?.guardians
            val shown = DashboardFormat.grouped(directory.guardians.size.toLong())
            val text = if (directory.truncated && total != null) {
                stringResource(R.string.guardians_showing, shown, DashboardFormat.grouped(total))
            } else {
                stringResource(R.string.guardians_count, shown)
            }
            Text(
                text,
                Modifier.fillMaxWidth().padding(spacing.screenPadding),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (directory.withoutGuardian.isNotEmpty()) {
            item(key = "without_title") {
                Text(
                    stringResource(R.string.guardians_without_title),
                    Modifier.padding(spacing.screenPadding).semantics { heading() },
                    style = MaterialTheme.typography.titleMedium,
                )
            }
            items(directory.withoutGuardian, key = { "s${it.id}" }) { student ->
                ListRow(title = student.fullName ?: stringResource(R.string.guardians_unnamed_student))
                HorizontalDivider()
            }
            if (directory.withoutGuardianMayBeMore) {
                item(key = "without_more") {
                    Text(
                        stringResource(R.string.guardians_without_more),
                        Modifier.padding(spacing.screenPadding),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
    }
}

@Composable
private fun GuardianItem(guardian: GuardianSummary, onClick: (() -> Unit)?) {
    val named = guardian.students.mapNotNull { it.fullName }.take(MAX_CHILDREN_NAMED)
    val more = guardian.students.size - named.size
    val children = (named + listOfNotNull(if (more > 0) stringResource(R.string.guardians_children_more, more) else null))
        .joinToString(", ")
    val relation = guardian.relation
    // The phone is the masked text only. WhatsApp is mentioned only when the server said it is off.
    val supporting = listOfNotNull(
        relation,
        guardian.maskedPhone,
        stringResource(R.string.guardians_whatsapp_off).takeIf { guardian.whatsappOptIn == false },
        children.ifEmpty { null },
    ).joinToString(" \u00B7 ")
    ListRow(
        title = guardian.name ?: stringResource(R.string.guardians_unnamed),
        supporting = supporting,
        onClick = onClick,
        trailing = guardian.dueBdt?.takeIf { it > 0L }?.let { due -> { Due(due) } },
    )
}

@Composable
private fun Due(due: Long) {
    val text = stringResource(R.string.students_due, DashboardFormat.taka(due).orEmpty())
    val spoken = stringResource(R.string.students_due, DashboardFormat.takaSpoken(due).orEmpty())
    Column(Modifier.clearAndSetSemantics { contentDescription = spoken }, verticalArrangement = Arrangement.spacedBy(0.dp)) {
        Text(text, style = MaterialTheme.typography.labelLarge)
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
                stringResource(R.string.guardians_unavailable_title),
                stringResource(R.string.guardians_unavailable_body),
                Modifier.fillMaxSize(),
            )

        StudentsProblem.SIGNED_OUT -> Unit
    }
}
