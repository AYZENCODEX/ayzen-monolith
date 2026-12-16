package tech.ayzen.okass.batches

import android.content.res.Configuration
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.batches.BatchList
import tech.ayzen.okass.core.workspace.batches.BatchStatus
import tech.ayzen.okass.core.workspace.batches.BatchSummary
import tech.ayzen.okass.students.StudentsProblem

/** Preview-only batches. They are never shown outside Android Studio's preview pane. */
private val previewBatches = listOf(
    BatchSummary(
        id = 1,
        name = "Sample Batch A",
        subject = "Sample Subject",
        classLevel = "Class 9",
        teacherName = null,
        status = BatchStatus.ACTIVE,
        classDays = listOf("sat", "mon"),
        startTime = "16:00",
        endTime = "17:30",
        location = null,
        monthlyFee = 1_500,
        capacity = 30,
        studentCount = 24,
        dueBdt = 3_000,
        nextSessionDate = "2026-12-19",
    ),
    BatchSummary(2, "Sample Batch B", null, null, null, BatchStatus.ARCHIVED, emptyList(), null, null, null, null, null, 0, 0, null),
    BatchSummary(
        3, "Sample Batch C", null, "Class 10", null, BatchStatus.ACTIVE, listOf("fri"),
        null, null, null, null, null, null, null, null,
    ),
)

private fun controls(filter: BatchFilter = BatchFilter.ACTIVE, notice: StudentsProblem? = null) =
    BatchListControls(filter, BatchSort.NAME, refreshing = false, notice = notice, onFilter = {}, onSort = {}, onRefresh = {})

@Preview(name = "List", widthDp = 360, heightDp = 640, showBackground = true)
@Preview(name = "List, dark", widthDp = 360, heightDp = 640, showBackground = true, uiMode = Configuration.UI_MODE_NIGHT_YES)
@Composable
private fun BatchListPreview() {
    OkassTheme { BatchListScreen(BatchListUiState.Loaded(BatchList(previewBatches, 3)), controls(BatchFilter.ALL)) }
}

@Preview(name = "Offline notice", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun BatchListNoticePreview() {
    OkassTheme {
        BatchListScreen(BatchListUiState.Loaded(BatchList(previewBatches, 3)), controls(notice = StudentsProblem.NETWORK))
    }
}

@Preview(name = "Empty", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun BatchListEmptyPreview() {
    OkassTheme { BatchListScreen(BatchListUiState.Loaded(BatchList(emptyList(), 0)), controls()) }
}

@Preview(name = "Not allowed", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun BatchListNotAllowedPreview() {
    OkassTheme { BatchListScreen(BatchListUiState.Unavailable(StudentsProblem.NOT_ALLOWED), controls()) }
}
