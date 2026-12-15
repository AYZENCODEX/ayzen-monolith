package tech.ayzen.okass.guardians

import androidx.compose.runtime.Composable

/** The Guardians tab for a confirmed owner. Rows are not tappable until the detail screen exists (Part 6C-3). */
@Composable
fun GuardianListRoute(viewModel: GuardianListViewModel) {
    GuardianListScreen(state = viewModel.state, onRetry = viewModel::retry)
}
