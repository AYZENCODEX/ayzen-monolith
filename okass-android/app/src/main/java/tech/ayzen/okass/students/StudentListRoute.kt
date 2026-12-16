package tech.ayzen.okass.students

import androidx.compose.runtime.Composable

/** The Students tab for a confirmed owner. */
@Composable
fun StudentListRoute(viewModel: StudentListViewModel, onOpenStudent: (Long) -> Unit) {
    StudentListScreen(
        state = viewModel.state,
        controls = StudentListControls(
            searchText = viewModel.searchText,
            searching = viewModel.appliedSearch.isNotEmpty(),
            scope = viewModel.scope,
            loadingMore = viewModel.loadingMore,
            loadMoreProblem = viewModel.loadMoreProblem,
            onSearchTextChange = viewModel::onSearchTextChange,
            onSearch = viewModel::submitSearch,
            onScopeSelected = viewModel::selectScope,
            onRetry = viewModel::retry,
            onLoadMore = viewModel::loadMore,
            onOpenStudent = onOpenStudent,
        ),
    )
}
