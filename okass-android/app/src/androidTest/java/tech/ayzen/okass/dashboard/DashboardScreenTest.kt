package tech.ayzen.okass.dashboard

import androidx.compose.material3.Text
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.summary.AttendanceSummary
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.Counts
import tech.ayzen.okass.core.workspace.summary.DayPoint
import tech.ayzen.okass.core.workspace.summary.MessageStatus
import tech.ayzen.okass.core.workspace.summary.Money
import tech.ayzen.okass.core.workspace.summary.TestSummary
import java.time.LocalDate

private const val DASH = "—"
private const val TAKA = "\u09F3"

/** Sample figures, test only. Each test changes only what it is about. */
private fun summary(
    counts: Counts = Counts(students = 42, activeBatches = 5, newStudentsThisMonth = 3),
    money: Money =
        Money(
            openInvoices = 11,
            duesTotal = 48_500,
            overdueCount = 4,
            collectedThisMonth = 1_205_000,
            pendingClaims = 2,
            pendingClaimsAmount = 6_000,
        ),
    attendance: AttendanceSummary = AttendanceSummary(marked = 20, present = 15, late = 2, absent = 3, presentPercent = 85),
    messages: MessageStatus = MessageStatus(queued = 1, failed = 0, sentLast7Days = 30, skipped = 2),
    tests: TestSummary = TestSummary(thisMonth = 2, averagePercent = 71),
) = ConsoleSummary("Alpha Coaching", "owner", counts, money, attendance, messages, tests, emptyList(), emptyList())

private val noMoney = Money(null, null, null, null, null, null)
private val noAttendance = AttendanceSummary(null, null, null, null, null)
private val noMessages = MessageStatus(null, null, null, null)
private val noTests = TestSummary(null, null)

@RunWith(AndroidJUnit4::class)
class DashboardScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(
        state: SummaryUiState,
        onRetry: () -> Unit = {},
        notices: @androidx.compose.runtime.Composable () -> Unit = {},
        controls: DashboardControls = DashboardControls(),
    ) {
        compose.setContent { OkassTheme { DashboardScreen(state, onRetry, notices = notices, controls = controls) } }
    }

    private fun showLoaded(summary: ConsoleSummary) = show(SummaryUiState.Loaded(summary))

    private fun hasTile(label: String, value: String) = hasText(label) and hasText(value)

    @Test
    fun liveFiguresAreShownInTheirOwnFormat() {
        showLoaded(summary())
        compose.onNodeWithText("Alpha Coaching").assertExists()
        compose.onNode(hasTile("Students", "42")).assertExists()
        compose.onNode(hasTile("Active batches", "5")).assertExists()
        compose.onNode(hasTile("New students this month", "3")).assertExists()
        compose.onNode(hasTile("Outstanding dues", "${TAKA}48,500") and hasText("11 unpaid invoices")).assertExists()
        compose.onNode(hasTile("Overdue invoices", "4")).assertExists()
        // Lakh grouping, not 1,205,000.
        compose.onNode(hasTile("Collected this month", "${TAKA}12,05,000")).assertExists()
        compose.onNode(hasTile("Payments awaiting verification", "2") and hasText("${TAKA}6,000 claimed")).assertExists()
        compose.onNode(hasTile("Present, latest class day", "85%") and hasText("20 marked")).assertExists()
        compose.onNode(hasTile("Present", "15")).assertExists()
        compose.onNode(hasTile("Late", "2")).assertExists()
        compose.onNode(hasTile("Absent", "3")).assertExists()
        compose.onNode(hasTile("Tests this month", "2")).assertExists()
        compose.onNode(hasTile("Average score", "71%")).assertExists()
        compose.onNode(hasTile("Queued", "1")).assertExists()
        compose.onNode(hasTile("Failed", "0")).assertExists()
        compose.onNode(hasTile("Sent in last 7 days", "30")).assertExists()
        compose.onNode(hasTile("Skipped", "2")).assertExists()
    }

    @Test
    fun oneUnpaidInvoiceIsSingular() {
        showLoaded(summary(money = Money(1, 500, 0, 0, 0, 0)))
        compose.onNodeWithText("1 unpaid invoice").assertExists()
    }

    @Test
    fun moneyIsSpokenAsTakaNotAsASign() {
        showLoaded(summary())
        compose.onNodeWithContentDescription("48,500 taka", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("12,05,000 taka", useUnmergedTree = true).assertExists()
    }

    @Test
    fun missingFiguresShowADashAndAreSpokenAsNotAvailable() {
        // Messages is left out: its sample "Failed: 0" is a real zero and would hide what this test is about.
        showLoaded(summary(counts = Counts(null, null, null), money = noMoney, messages = noMessages))
        compose.onNode(hasText("Students") and hasText(DASH)).assertExists()
        compose.onNode(hasText("Outstanding dues") and hasText(DASH)).assertExists()
        compose.onNode(hasText("Collected this month") and hasText(DASH)).assertExists()
        compose.onNode(hasText("Payments awaiting verification") and hasText(DASH)).assertExists()
        // The dash is spoken as a phrase, never skipped.
        assertTrue(compose.onAllNodesWithContentDescription("Not available", useUnmergedTree = true).fetchSemanticsNodes().size >= 4)
        // And never replaced by a made-up zero or an empty amount.
        compose.onNodeWithText("0", useUnmergedTree = true).assertDoesNotExist()
        compose.onNodeWithText("${TAKA}0", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun aRealZeroStaysZero() {
        showLoaded(summary(counts = Counts(0, 0, 0), money = Money(0, 0, 0, 0, 0, 0)))
        compose.onNode(hasTile("Students", "0")).assertExists()
        compose.onNode(hasTile("New students this month", "0")).assertExists()
        compose.onNode(hasTile("Outstanding dues", "${TAKA}0") and hasText("0 unpaid invoices")).assertExists()
        compose.onNode(hasTile("Collected this month", "${TAKA}0")).assertExists()
    }

    @Test
    fun noAttendanceRecordedIsSaidInWordsNotShownAsZeros() {
        showLoaded(summary(attendance = noAttendance))
        compose.onNode(hasText("Present, latest class day") and hasText(DASH) and hasText("No attendance recorded yet")).assertExists()
        compose.onNodeWithText("Late").assertDoesNotExist()
        compose.onNodeWithText("Absent").assertDoesNotExist()
        compose.onAllNodesWithText("Present").assertCountEquals(0)
    }

    @Test
    fun sectionsTheServerLeftOutAreNotDrawn() {
        showLoaded(summary(counts = Counts(42, 5, null), tests = noTests, messages = noMessages))
        compose.onNodeWithText("New students this month").assertDoesNotExist()
        compose.onNodeWithText("Tests").assertDoesNotExist()
        compose.onNodeWithText("Average score").assertDoesNotExist()
        compose.onNodeWithText("Messages").assertDoesNotExist()
        compose.onNodeWithText("Queued").assertDoesNotExist()
        // The sections that are always asked for stay.
        compose.onNodeWithText("People").assertExists()
        compose.onNodeWithText("Money").assertExists()
        compose.onNodeWithText("Attendance").assertExists()
    }

    @Test
    fun aSectionWithOnlySomeFiguresShowsDashesForTheRest() {
        showLoaded(summary(tests = TestSummary(thisMonth = 3, averagePercent = null)))
        compose.onNode(hasTile("Tests this month", "3")).assertExists()
        compose.onNode(hasText("Average score") and hasText(DASH)).assertExists()
    }

    @Test
    fun sectionTitlesAreHeadings() {
        showLoaded(summary())
        val heading = SemanticsMatcher.keyIsDefined(SemanticsProperties.Heading)
        for (title in listOf("Alpha Coaching", "People", "Money", "Attendance", "Tests", "Messages")) {
            compose.onNode(hasText(title) and heading).assertExists()
        }
    }

    @Test
    fun workspaceNoticesAppearWithTheFigures() {
        show(SummaryUiState.Loaded(summary()), notices = { Text("Workspace paused") })
        compose.onNodeWithText("Workspace paused").assertExists()
        compose.onNode(hasTile("Students", "42")).assertExists()
    }

    @Test
    fun loadingShowsNoFigures() {
        show(SummaryUiState.Loading)
        compose.onNodeWithText("Loading your overview…").assertExists()
        compose.onNodeWithText("Students").assertDoesNotExist()
        compose.onNodeWithText(DASH).assertDoesNotExist()
    }

    @Test
    fun aNetworkProblemOffersRetryAndShowsNoFigures() {
        var retries = 0
        show(SummaryUiState.Unavailable(SummaryProblem.NETWORK), onRetry = { retries++ })
        compose.onNodeWithText("Can’t reach OKASS").assertExists()
        compose.onNodeWithText("Try again").assertHasClickAction().performClick()
        assertEquals(1, retries)
        compose.onNodeWithText("Students").assertDoesNotExist()
    }

    @Test
    fun aServerProblemOffersRetry() {
        var retries = 0
        show(SummaryUiState.Unavailable(SummaryProblem.SERVER), onRetry = { retries++ })
        compose.onNodeWithText("OKASS has a problem").assertExists()
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, retries)
    }

    @Test
    fun aRefusalOffersNoRetry() {
        show(SummaryUiState.Unavailable(SummaryProblem.NOT_ALLOWED))
        compose.onNodeWithText("Overview not available").assertExists()
        compose.onNodeWithText("Try again").assertDoesNotExist()
    }

    @Test
    fun aSignedOutSessionShowsNothing() {
        show(SummaryUiState.Unavailable(SummaryProblem.SIGNED_OUT))
        compose.onNodeWithText("Students").assertDoesNotExist()
        compose.onNodeWithText("Try again").assertDoesNotExist()
    }

    // ---- Part 5C: period, refresh notice, trend states -----------------------------------------------------------

    private fun withSeries(vararg points: DayPoint) = summary().copy(series = points.toList())

    @Test
    fun theTrendOffersEachPeriodAndMarksTheOneShown() {
        val chosen = ArrayList<DashboardRange>()
        show(
            SummaryUiState.Loaded(withSeries(DayPoint(LocalDate.of(2026, 12, 1), 500, 90))),
            controls = DashboardControls(range = DashboardRange.MONTH, onRangeSelected = { chosen.add(it) }),
        )
        compose.onNodeWithText("30 days").assertIsSelected()
        compose.onNodeWithText("14 days").assertIsNotSelected()
        // The chips sit below the fold on a small emulator, where a touch would miss; run the chip's own click action.
        compose.onNodeWithText("7 days").performSemanticsAction(SemanticsActions.OnClick)
        assertEquals(listOf(DashboardRange.WEEK), chosen)
    }

    @Test
    fun withoutAHandlerThereAreNoPeriodChips() {
        showLoaded(withSeries(DayPoint(LocalDate.of(2026, 12, 1), 500, 90)))
        compose.onAllNodesWithText("30 days").assertCountEquals(0)
    }

    @Test
    fun theChartsAreReadAsOneSentenceWithTheHighestDay() {
        showLoaded(
            withSeries(
                DayPoint(LocalDate.of(2026, 12, 1), 500, 90),
                DayPoint(LocalDate.of(2026, 12, 2), 1_500, null),
            ),
        )
        compose.onNodeWithContentDescription("Collected per day", substring = true).assertExists()
        compose.onNodeWithText("Highest: $TAKA" + "1,500 on 2 Dec").assertExists()
        compose.onNodeWithContentDescription("Highest: 1,500 taka on 2 Dec", substring = true).assertExists()
    }

    @Test
    fun anEmptyPeriodSaysSoInsteadOfDrawingFlatCharts() {
        showLoaded(withSeries(DayPoint(LocalDate.of(2026, 12, 1), 0, null)))
        compose.onNodeWithText("No trend yet").assertExists()
    }

    @Test
    fun aMissingMetricGetsAPlainNoteWhileTheOtherIsDrawn() {
        showLoaded(withSeries(DayPoint(LocalDate.of(2026, 12, 1), null, 80)))
        compose.onNodeWithText("No payments were collected in this period.").assertExists()
        compose.onNodeWithContentDescription("Attendance per day", substring = true).assertExists()
    }

    @Test
    fun aFailedRefreshKeepsTheFiguresAndOffersARetry() {
        var refreshed = 0
        show(
            SummaryUiState.Loaded(summary()),
            controls = DashboardControls(refreshProblem = SummaryProblem.NETWORK, onRefresh = { refreshed++ }),
        )
        compose.onNodeWithText("Alpha Coaching").assertExists()
        compose.onNodeWithText("Could not refresh: no connection. Showing the earlier figures.").assertExists()
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, refreshed)
    }

    @Test
    fun whileRefreshingTheRetryAndPeriodChipsCannotBeUsed() {
        show(
            SummaryUiState.Loaded(withSeries(DayPoint(LocalDate.of(2026, 12, 1), 500, 90))),
            controls = DashboardControls(
                refreshing = true,
                refreshProblem = SummaryProblem.SERVER,
                onRangeSelected = {},
                onRefresh = {},
            ),
        )
        compose.onNodeWithText("Trying again…").assertIsNotEnabled()
        compose.onNodeWithText("7 days").assertIsNotEnabled()
    }
}
