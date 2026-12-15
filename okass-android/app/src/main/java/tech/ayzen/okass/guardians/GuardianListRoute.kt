package tech.ayzen.okass.guardians

import androidx.compose.runtime.Composable

/** The Guardians tab for a confirmed owner. A row opens the guardian by link id. */
@Composable
fun GuardianListRoute(viewModel: GuardianListViewModel, onOpenGuardian: (Long) -> Unit) {
    GuardianListScreen(state = viewModel.state, onRetry = viewModel::retry, onOpenGuardian = onOpenGuardian)
}
