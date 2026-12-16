package tech.ayzen.okass.batches

import androidx.compose.runtime.Composable

/** The Batches tab for a confirmed owner. Rows are not tappable until the batch screen exists (Part 7A-3). */
@Composable
fun BatchListRoute(viewModel: BatchListViewModel) {
    BatchListScreen(
        state = viewModel.state,
        controls = BatchListControls(
            filter = viewModel.filter,
            sort = viewModel.sort,
            refreshing = viewModel.refreshing,
            notice = viewModel.notice,
            onFilter = viewModel::selectFilter,
            onSort = viewModel::selectSort,
            onRefresh = viewModel::reload,
        ),
    )
}
