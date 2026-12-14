package tech.ayzen.okass.students

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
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

/** The dash a missing value is shown as. */
private const val DASH = "\u2014"
private const val TAKA = "\u09F3"

/** A sample person with every section filled, test only. Timestamps are UTC; the screen reads them in Dhaka. */
private fun full(dayCount: Int = 2): StudentDetail = sample.copy(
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
    attendance = StudentAttendance(
        from = "2025-09-17",
        to = "2026-01-14",
        days = (1..dayCount).map { AttendanceDay("2026-01-${it.toString().padStart(2, '0')}", 1, 0, 0, "present") },
    ),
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

    @Test
    fun attendanceIsShownAsTheServerSentIt() {
        show(StudentDetailUiState.Loaded(full()))
        compose.onNodeWithText("Attendance").assertExists()
        compose.onNodeWithText("12.5%").assertExists()
        compose.onNodeWithText("From 17 Sep 2025 to 14 Jan 2026").assertExists()
        compose.onNodeWithText("2 Jan 2026 \u00B7 Present").assertExists()
        // Both sample days have the same counts.
        assertEquals(2, compose.onAllNodesWithText("1 present \u00B7 0 absent \u00B7 0 late").fetchSemanticsNodes().size)
    }

    @Test
    fun testsShowMarksAgainstTheirMaximum() {
        show(StudentDetailUiState.Loaded(full()))
        compose.onNodeWithText("80%").assertExists()
        compose.onNodeWithText("Sample Test A").assertExists()
        compose.onNodeWithText("Date: 5 Jan 2026").assertExists()
        compose.onNodeWithText("Marks: 42.5 / 50").assertExists()
    }

    @Test
    fun anUnmarkedPaperIsADashNotZero() {
        show(StudentDetailUiState.Loaded(full()))
        compose.onNodeWithText("Sample Test B").assertExists()
        compose.onNodeWithText("Marks: $DASH").assertExists()
        compose.onNodeWithText("Marks: 0 / 50").assertDoesNotExist()
    }

    @Test
    fun moneyShowsTheAmountDueInvoicesAndPayments() {
        show(StudentDetailUiState.Loaded(full()))
        compose.onNodeWithText("Fees and payments").assertExists()
        compose.onNodeWithText("${TAKA}3,000").assertExists()
        compose.onNodeWithText("Counts the newest 50 invoices only, so it can differ from the amount due in the students list.")
            .assertExists()
        compose.onNodeWithText("2026-01").assertExists()
        compose.onNodeWithText("Status: Pending").assertExists()
        compose.onNodeWithText("Due on: 10 Jan 2026").assertExists()
        compose.onNodeWithText("Status: Paid").assertExists()
        compose.onNodeWithText("Paid on: 8 Dec 2025").assertExists()
        compose.onNodeWithText("Cash").assertExists()
        compose.onNodeWithText("Status: Verified").assertExists()
        compose.onNodeWithText("Verified on: 8 Dec 2025").assertExists()
    }

    @Test
    fun aPendingInvoiceHasNoPaidOnLine() {
        show(StudentDetailUiState.Loaded(full()))
        // Only the paid invoice has one.
        assertEquals(1, compose.onAllNodesWithText("Paid on", substring = true).fetchSemanticsNodes().size)
    }

    @Test
    fun sectionsTheServerDidNotSendAreDashes() {
        show(StudentDetailUiState.Loaded(sample))
        // Attendance summary, recent days, test performance, test list, amount due, status, invoices and payments.
        assertTrue(compose.onAllNodesWithText(DASH).fetchSemanticsNodes().size >= 8)
        compose.onNodeWithText("No tests recorded.").assertDoesNotExist()
        compose.onNodeWithText("No invoices recorded.").assertDoesNotExist()
    }

    @Test
    fun sectionsTheServerSentEmptyAreSaidToBeEmpty() {
        val empty = sample.copy(
            invoices = emptyList(),
            payments = emptyList(),
            tests = emptyList(),
            attendance = StudentAttendance("2025-09-17", "2026-01-14", emptyList()),
        )
        show(StudentDetailUiState.Loaded(empty))
        compose.onNodeWithText("No tests recorded.").assertExists()
        compose.onNodeWithText("No invoices recorded.").assertExists()
        compose.onNodeWithText("No payments recorded.").assertExists()
        compose.onNodeWithText("No sessions marked in this period.").assertExists()
    }

    @Test
    fun aLongAttendanceListStartsWithTheLatestDays() {
        show(StudentDetailUiState.Loaded(full(dayCount = 20)))
        compose.onNodeWithText("20 Jan 2026 \u00B7 Present").assertExists()
        compose.onNodeWithText("1 Jan 2026 \u00B7 Present").assertDoesNotExist()
        compose.onNodeWithText("Showing the latest 14 of 20 days with sessions").assertExists()
    }

    @Test
    fun showAllRevealsEveryDayAndCanBeUndone() {
        show(StudentDetailUiState.Loaded(full(dayCount = 20)))
        // The button is far down the scrolling column, and a click does not scroll to its target.
        compose.onNodeWithText("Show all 20 days").performScrollTo().performClick()
        compose.onNodeWithText("1 Jan 2026 \u00B7 Present").assertExists()
        compose.onNodeWithText("Showing the latest 14 of 20 days with sessions").assertDoesNotExist()
        compose.onNodeWithText("Show recent days only").performScrollTo().performClick()
        compose.onNodeWithText("1 Jan 2026 \u00B7 Present").assertDoesNotExist()
    }

    @Test
    fun aShortAttendanceListHasNoShowAll() {
        show(StudentDetailUiState.Loaded(full(dayCount = 3)))
        compose.onNodeWithText("Show all 3 days").assertDoesNotExist()
    }
}
