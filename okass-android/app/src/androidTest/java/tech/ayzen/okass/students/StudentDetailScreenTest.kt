package tech.ayzen.okass.students

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.students.StudentDetail
import tech.ayzen.okass.core.workspace.students.StudentEnrollment
import tech.ayzen.okass.core.workspace.students.StudentProfile

/** A sample person, test only. */
private val sample = StudentDetail(
    profile = StudentProfile(1, "Sample One", "S1", "Sample School", null, null, null, null, null),
    enrollments = listOf(StudentEnrollment(1, "Batch A", "active", "2026-01-02")),
    guardians = null,
    metrics = null,
    dues = null,
    invoices = null,
    payments = null,
    tests = null,
    progress = null,
    attendance = null,
)

@RunWith(AndroidJUnit4::class)
class StudentDetailScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private var back = 0
    private var retried = 0

    private fun show(state: StudentDetailUiState) {
        compose.setContent { OkassTheme { StudentDetailScreen(state, onBack = { back++ }, onRetry = { retried++ }) } }
    }

    @Test
    fun theProfileAndBatchesAreShown() {
        show(StudentDetailUiState.Loaded(sample))
        compose.onNodeWithText("Sample One (S1)").assertExists()
        compose.onNodeWithText("Sample School").assertExists()
        compose.onNodeWithText("Batch A").assertExists()
        compose.onNodeWithText("Active · Joined 2 Jan 2026").assertExists()
    }

    @Test
    fun backIsOffered() {
        show(StudentDetailUiState.Loading)
        compose.onNodeWithText("Back to students").performClick()
        assertEquals(1, back)
    }

    @Test
    fun aMissingStudentOffersNoRetry() {
        show(StudentDetailUiState.Unavailable(StudentDetailProblem.NOT_FOUND))
        compose.onNodeWithText("Student not found").assertExists()
        compose.onNodeWithText("Try again").assertDoesNotExist()
    }

    @Test
    fun aNetworkFailureCanBeRetried() {
        show(StudentDetailUiState.Unavailable(StudentDetailProblem.NETWORK))
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, retried)
    }
}
