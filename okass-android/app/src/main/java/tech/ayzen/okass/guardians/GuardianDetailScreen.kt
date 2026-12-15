package tech.ayzen.okass.guardians

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassComponentTokens
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.ListRow
import tech.ayzen.okass.core.designsystem.component.MetricTile
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.workspace.guardians.GuardianDetail
import tech.ayzen.okass.core.workspace.guardians.GuardianPayment
import tech.ayzen.okass.core.workspace.guardians.GuardianStudent
import tech.ayzen.okass.dashboard.DashboardFormat
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * One guardian: the masked phone, the server's totals, the children and the latest payments. Only fields the server
 * sent are shown; a missing figure shows a dash or nothing, never 0. A child opens the student screen by student id.
 */
@Composable
fun GuardianDetailScreen(
    state: GuardianDetailUiState,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    modifier: Modifier = Modifier,
    onOpenStudent: (Long) -> Unit = {},
) {
    Column(modifier.fillMaxSize()) {
        TextButton(
            onClick = onBack,
            modifier = Modifier.padding(horizontal = OkassDesign.spacing.sm).heightIn(min = OkassComponentTokens.minTouchTarget),
        ) { Text(stringResource(R.string.guardian_detail_back)) }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (state) {
                GuardianDetailUiState.Loading -> LoadingState(
                    Modifier.fillMaxSize(),
                    message = stringResource(R.string.guardian_detail_loading),
                )

                is GuardianDetailUiState.Loaded -> Page(state.guardian, onOpenStudent)

                is GuardianDetailUiState.Unavailable -> Unavailable(state.problem, onRetry)
            }
        }
    }
}

@Composable
private fun Page(guardian: GuardianDetail, onOpenStudent: (Long) -> Unit) {
    val spacing = OkassDesign.spacing
    LazyColumn(Modifier.fillMaxSize()) {
        item(key = "header") {
            Column(Modifier.padding(spacing.screenPadding), verticalArrangement = Arrangement.spacedBy(spacing.xs)) {
                Text(
                    guardian.name ?: stringResource(R.string.guardians_unnamed),
                    style = MaterialTheme.typography.headlineSmall,
                    modifier = Modifier.semantics { heading() },
                )
                val line = listOfNotNull(
                    guardian.relation,
                    guardian.maskedPhone,
                    guardian.whatsappOptIn?.let {
                        stringResource(if (it) R.string.guardian_whatsapp_on else R.string.guardians_whatsapp_off)
                    },
                ).joinToString(" \u00B7 ")
                if (line.isNotEmpty()) {
                    Text(
                        line,
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        }
        guardian.totals?.let { totals ->
            item(key = "totals") {
                Column(
                    Modifier.padding(horizontal = spacing.screenPadding).padding(bottom = spacing.md),
                    verticalArrangement = Arrangement.spacedBy(spacing.sm),
                ) {
                    MetricTile(stringResource(R.string.guardian_total_due), DashboardFormat.taka(totals.dueBdt))
                    MetricTile(stringResource(R.string.guardian_avg_test), DashboardFormat.percent(totals.avgTestPct))
                }
            }
        }
        item(key = "students_title") { Section(stringResource(R.string.guardian_students_title)) }
        items(guardian.students, key = { "s${it.id}" }) { student ->
            StudentItem(student) { onOpenStudent(student.id) }
            HorizontalDivider()
        }
        if (guardian.payments.isNotEmpty()) {
            item(key = "payments_title") { Section(stringResource(R.string.guardian_payments_title, guardian.payments.size)) }
            items(guardian.payments, key = { "p${it.id}" }) { payment ->
                PaymentItem(payment)
                HorizontalDivider()
            }
        }
    }
}

@Composable
private fun Section(title: String) {
    Text(
        title,
        Modifier.padding(OkassDesign.spacing.screenPadding).semantics { heading() },
        style = MaterialTheme.typography.titleMedium,
    )
}

@Composable
private fun StudentItem(student: GuardianStudent, onClick: () -> Unit) {
    val title = student.nickname?.let { stringResource(R.string.students_name_with_nickname, student.fullName.orEmpty(), it) }
        ?: student.fullName ?: stringResource(R.string.guardians_unnamed_student)
    val batches = student.batches.mapNotNull { it.name }.joinToString(", ").ifEmpty { null }
    val test = student.testPct?.let { stringResource(R.string.guardian_test_pct, it) }
    ListRow(
        title = title,
        supporting = listOfNotNull(batches, student.schoolCollege, test).joinToString(" \u00B7 "),
        onClick = onClick,
        trailing = student.dueBdt?.takeIf {
            it > 0L
        }?.let { due ->
            {
                Text(
                    stringResource(R.string.students_due, DashboardFormat.taka(due).orEmpty()),
                    style = MaterialTheme.typography.labelLarge,
                )
            }
        },
    )
}

@Composable
private fun PaymentItem(payment: GuardianPayment) {
    val formatter = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
    ListRow(
        title = DashboardFormat.taka(payment.amountBdt) ?: stringResource(R.string.guardian_amount_missing),
        supporting = listOfNotNull(
            payment.status,
            payment.method,
            payment.period,
            payment.claimedOn?.let(formatter::format),
        ).joinToString(" \u00B7 "),
    )
}

@Composable
private fun Unavailable(problem: GuardianDetailProblem, onRetry: () -> Unit) {
    val retry = if (problem.canRetry) onRetry else null
    val words = when (problem) {
        GuardianDetailProblem.NETWORK -> R.string.workspace_offline_title to R.string.workspace_offline_body
        GuardianDetailProblem.SERVER -> R.string.workspace_server_title to R.string.workspace_server_body
        GuardianDetailProblem.NOT_FOUND -> R.string.guardian_not_found_title to R.string.guardian_not_found_body
        GuardianDetailProblem.NOT_ALLOWED -> R.string.guardians_unavailable_title to R.string.guardians_unavailable_body
        GuardianDetailProblem.SIGNED_OUT -> return
    }
    ErrorState(stringResource(words.first), stringResource(words.second), Modifier.fillMaxSize(), retry)
}
