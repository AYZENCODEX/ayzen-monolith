package tech.ayzen.okass.students

import android.content.res.Configuration
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.students.StudentBatch
import tech.ayzen.okass.core.workspace.students.StudentRow

/** Preview-only people. They are never shown outside Android Studio's preview pane. */
private val previewStudents = listOf(
    StudentRow(
        id = 1,
        fullName = "Sample Student One",
        nickname = "Sam",
        schoolCollege = "Sample School",
        batches = listOf(StudentBatch(1, 1, "Sample Batch A"), StudentBatch(2, 2, "Sample Batch B")),
        dueBdt = 2_500,
        overdueBdt = 1_000,
    ),
    StudentRow(2, "Sample Student Two", null, null, listOf(StudentBatch(3, 1, "Sample Batch A")), dueBdt = 0, overdueBdt = 0),
    StudentRow(3, "Sample Student Three", null, "Sample College", emptyList(), dueBdt = null, overdueBdt = null),
)

@Preview(name = "List", widthDp = 360, heightDp = 640, showBackground = true)
@Preview(name = "List, dark", widthDp = 360, heightDp = 640, showBackground = true, uiMode = Configuration.UI_MODE_NIGHT_YES)
@Composable
private fun StudentListPreview() {
    OkassTheme {
        StudentListScreen(
            StudentListUiState.Loaded(previewStudents, total = 3, canLoadMore = false, capped = false),
            StudentListControls(),
        )
    }
}

@Preview(name = "More to load", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentListMorePreview() {
    OkassTheme {
        StudentListScreen(
            StudentListUiState.Loaded(previewStudents, total = 120, canLoadMore = true, capped = false),
            StudentListControls(),
        )
    }
}

@Preview(name = "Loading more failed", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentListLoadMoreFailedPreview() {
    OkassTheme {
        StudentListScreen(
            StudentListUiState.Loaded(previewStudents, total = 120, canLoadMore = true, capped = false),
            StudentListControls(loadMoreProblem = StudentsProblem.NETWORK),
        )
    }
}

@Preview(name = "No match", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentListNoMatchPreview() {
    OkassTheme {
        StudentListScreen(
            StudentListUiState.Loaded(emptyList(), total = 0, canLoadMore = false, capped = false),
            StudentListControls(searchText = "zzz", searching = true),
        )
    }
}

@Preview(name = "Loading", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentListLoadingPreview() {
    OkassTheme { StudentListScreen(StudentListUiState.Loading, StudentListControls()) }
}

@Preview(name = "Unavailable", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentListUnavailablePreview() {
    OkassTheme { StudentListScreen(StudentListUiState.Unavailable(StudentsProblem.NETWORK), StudentListControls()) }
}
