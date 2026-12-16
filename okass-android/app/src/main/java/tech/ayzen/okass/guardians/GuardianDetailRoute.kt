package tech.ayzen.okass.guardians

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect

/** One guardian for a confirmed owner, opened by link id. */
@Composable
fun GuardianDetailRoute(viewModel: GuardianDetailViewModel, linkId: Long, onBack: () -> Unit, onOpenStudent: (Long) -> Unit) {
    LaunchedEffect(linkId) { viewModel.open(linkId) }
    GuardianDetailScreen(state = viewModel.state, onBack = onBack, onRetry = viewModel::retry, onOpenStudent = onOpenStudent)
}
