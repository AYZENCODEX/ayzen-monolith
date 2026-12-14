package tech.ayzen.okass.students

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.students.StudentDetail
import tech.ayzen.okass.core.workspace.students.StudentEnrollment
import tech.ayzen.okass.core.workspace.students.StudentProfile

/** A preview-only person, never shown outside Android Studio's preview pane. */
private val previewStudent = StudentDetail(
    profile = StudentProfile(
        id = 1,
        fullName = "Sample Student One",
        nickname = "Sam",
        schoolCollege = "Sample School",
        curriculum = null,
        fatherName = "Sample Father",
        motherName = null,
        address = "Sample Road",
        residentialAddress = null,
    ),
    enrollments = listOf(
        StudentEnrollment(1, "Sample Batch A", "active", "2026-01-02"),
        StudentEnrollment(2, "Sample Batch B", "dropped", "2025-03-15"),
    ),
    guardians = null,
    metrics = null,
    dues = null,
    invoices = null,
    payments = null,
    tests = null,
    progress = null,
    attendance = null,
)

@Preview(name = "Detail", widthDp = 360, heightDp = 720, showBackground = true)
@Preview(name = "Detail, large text", widthDp = 360, heightDp = 720, showBackground = true, fontScale = 2f)
@Composable
private fun StudentDetailPreview() {
    OkassTheme { StudentDetailScreen(StudentDetailUiState.Loaded(previewStudent), onBack = {}, onRetry = {}) }
}

@Preview(name = "Detail loading", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentDetailLoadingPreview() {
    OkassTheme { StudentDetailScreen(StudentDetailUiState.Loading, onBack = {}, onRetry = {}) }
}

@Preview(name = "Detail not found", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun StudentDetailNotFoundPreview() {
    OkassTheme {
        StudentDetailScreen(StudentDetailUiState.Unavailable(StudentDetailProblem.NOT_FOUND), onBack = {}, onRetry = {})
    }
}
