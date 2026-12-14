package tech.ayzen.okass.students

import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.students.AttendanceDay
import tech.ayzen.okass.core.workspace.students.StudentAttendance
import tech.ayzen.okass.core.workspace.students.StudentDetail
import tech.ayzen.okass.core.workspace.students.StudentDues
import tech.ayzen.okass.core.workspace.students.StudentEnrollment
import tech.ayzen.okass.core.workspace.students.StudentInvoice
import tech.ayzen.okass.core.workspace.students.StudentMetrics
import tech.ayzen.okass.core.workspace.students.StudentPayment
import tech.ayzen.okass.core.workspace.students.StudentProfile
import tech.ayzen.okass.core.workspace.students.StudentTestResult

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
    metrics = StudentMetrics(absenceRatePct = 12.5, testPerformancePct = 80.0, sessions = 8, present = 7, absent = 1),
    dues = StudentDues(3000, "due"),
    invoices = listOf(
        StudentInvoice(1, "2026-01", 3000, "2026-01-10", "pending", null),
        StudentInvoice(2, "2025-12", 3000, "2025-12-10", "paid", "2025-12-08T05:00:00.000Z"),
    ),
    payments = listOf(
        StudentPayment(1, 2, "2025-12", "cash", 3000, "verified", "2025-12-08T05:00:00.000Z", "2025-12-08T06:00:00.000Z"),
    ),
    tests = listOf(
        StudentTestResult(1, "Sample Test A", "2026-01-05", 42.5, 50),
        StudentTestResult(2, "Sample Test B", "2026-01-12", null, 50),
    ),
    progress = null,
    attendance = StudentAttendance(
        from = "2025-09-17",
        to = "2026-01-14",
        days = listOf(
            AttendanceDay("2026-01-12", 1, 0, 0, "present"),
            AttendanceDay("2026-01-13", 0, 1, 0, "absent"),
        ),
    ),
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
