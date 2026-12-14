package tech.ayzen.okass.dashboard

import androidx.compose.runtime.Composable
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.home.OwnerNotices

/** The Home tab for a confirmed owner. The workspace warnings stay on top of the figures. */
@Composable
fun DashboardRoute(viewModel: SummaryViewModel, owner: WorkspaceResult.Owner) {
    DashboardScreen(
        state = viewModel.state,
        onRetry = viewModel::reload,
        notices = { OwnerNotices(owner) },
        controls = DashboardControls(
            range = viewModel.range,
            refreshing = viewModel.refreshing,
            refreshProblem = viewModel.refreshProblem,
            onRangeSelected = viewModel::selectRange,
            onRefresh = viewModel::reload,
        ),
    )
}
