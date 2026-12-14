package tech.ayzen.okass.dashboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.summary.AbsenceRow
import tech.ayzen.okass.core.workspace.summary.AttendanceSummary
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.Counts
import tech.ayzen.okass.core.workspace.summary.MessageStatus
import tech.ayzen.okass.core.workspace.summary.Money
import tech.ayzen.okass.core.workspace.summary.SummaryRepository
import tech.ayzen.okass.core.workspace.summary.SummaryResult
import tech.ayzen.okass.core.workspace.summary.TestSummary
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceExecutors

/** Sample figures, test only. Everything the server did not send is null. */
private val sample = ConsoleSummary(
    workspaceName = "Alpha Coaching",
    role = "owner",
    counts = Counts(students = 42, activeBatches = null, newStudentsThisMonth = 0),
    money = Money(null, 48_500, null, null, null, null),
    attendance = AttendanceSummary(null, null, null, null, null),
    messages = MessageStatus(null, null, null, null),
    tests = TestSummary(null, null),
    series = emptyList(),
    absences = listOf(AbsenceRow(9, "Sample Student", null, 3, 8)),
)

class SummaryViewModelTest {
    private var answer: () -> SummaryResult = { SummaryResult.Loaded(sample) }
    private val asked = ArrayList<Int>()
    private val repository = object : SummaryRepository {
        override fun load(days: Int): SummaryResult {
            asked.add(days)
            return answer()
        }
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = SummaryViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    private fun unavailable(problem: SummaryProblem) = SummaryUiState.Unavailable(problem)

    @Test
    fun startShowsLoadingThenTheFigures() {
        assertEquals(SummaryUiState.Loading, viewModel.state)
        viewModel.start()
        assertEquals(SummaryUiState.Loading, viewModel.state)
        io.runAll()
        assertEquals(SummaryUiState.Loaded(sample), viewModel.state)
        assertEquals(listOf(SummaryRepository.DEFAULT_DAYS), asked)
    }

    @Test
    fun missingFiguresReachTheScreenAsNullNotZero() {
        viewModel.start()
        io.runAll()
        val summary = (viewModel.state as SummaryUiState.Loaded).summary
        assertEquals(null, summary.counts.activeBatches)
        assertEquals(0L, summary.counts.newStudentsThisMonth)
        assertEquals(null, summary.attendance.marked)
    }

    @Test
    fun startLoadsOnce() {
        viewModel.start()
        viewModel.start()
        io.runAll()
        viewModel.start()
        io.runAll()
        assertEquals(1, asked.size)
    }

    @Test
    fun reloadAfterFailureShowsLoadingAgainButNotWhileRunning() {
        answer = { SummaryResult.Unreachable(UnreachableCause.NETWORK) }
        viewModel.start()
        io.runAll()
        assertEquals(unavailable(SummaryProblem.NETWORK), viewModel.state)
        answer = { SummaryResult.Loaded(sample) }
        viewModel.reload()
        viewModel.reload()
        assertEquals(SummaryUiState.Loading, viewModel.state)
        io.runAll()
        assertEquals(2, asked.size)
        assertEquals(SummaryUiState.Loaded(sample), viewModel.state)
    }

    @Test
    fun refreshingKeepsTheFiguresOnScreenAndIgnoresAPullWhileRunning() {
        viewModel.start()
        io.runAll()
        viewModel.reload()
        viewModel.reload()
        assertEquals(SummaryUiState.Loaded(sample), viewModel.state)
        assertTrue(viewModel.refreshing)
        io.runAll()
        assertFalse(viewModel.refreshing)
        assertEquals(2, asked.size)
    }

    @Test
    fun aFailedRefreshKeepsTheEarlierFiguresAndSaysSo() {
        viewModel.start()
        io.runAll()
        answer = { SummaryResult.Unreachable(UnreachableCause.NETWORK) }
        viewModel.reload()
        io.runAll()
        assertEquals(SummaryUiState.Loaded(sample), viewModel.state)
        assertEquals(SummaryProblem.NETWORK, viewModel.refreshProblem)
        assertFalse(viewModel.refreshing)
        // The next attempt clears the notice, and success clears it for good.
        answer = { SummaryResult.Loaded(sample) }
        viewModel.reload()
        assertEquals(null, viewModel.refreshProblem)
        io.runAll()
        assertEquals(null, viewModel.refreshProblem)
    }

    @Test
    fun losingAccessDropsTheEarlierFigures() {
        viewModel.start()
        io.runAll()
        for (result in listOf(SummaryResult.Forbidden, SummaryResult.NotOwner, SummaryResult.SignedOut)) {
            answer = { result }
            viewModel.reload()
            io.runAll()
            assertTrue("$result", viewModel.state is SummaryUiState.Unavailable)
            assertEquals(null, viewModel.refreshProblem)
            answer = { SummaryResult.Loaded(sample) }
            viewModel.reload()
            io.runAll()
        }
    }

    @Test
    fun theChosenPeriodIsSentAndKeptWhenTheAnswerArrives() {
        viewModel.start()
        io.runAll()
        viewModel.selectRange(DashboardRange.MONTH)
        assertEquals(DashboardRange.MONTH, viewModel.range)
        io.runAll()
        assertEquals(listOf(14, 30), asked)
        assertEquals(DashboardRange.MONTH, viewModel.range)
        // A refresh asks for the period on screen, not the default.
        viewModel.reload()
        io.runAll()
        assertEquals(listOf(14, 30, 30), asked)
    }

    @Test
    fun choosingThePeriodAlreadyShownSendsNothing() {
        viewModel.start()
        io.runAll()
        viewModel.selectRange(DashboardRange.DEFAULT)
        io.runAll()
        assertEquals(1, asked.size)
    }

    @Test
    fun aFailedPeriodChangeGoesBackToThePeriodStillOnScreen() {
        viewModel.start()
        io.runAll()
        answer = { SummaryResult.Unreachable(UnreachableCause.SERVER) }
        viewModel.selectRange(DashboardRange.TWO_MONTHS)
        io.runAll()
        assertEquals(DashboardRange.DEFAULT, viewModel.range)
        assertEquals(SummaryUiState.Loaded(sample), viewModel.state)
        assertEquals(SummaryProblem.SERVER, viewModel.refreshProblem)
    }

    @Test
    fun theLatestPeriodChoiceWinsOverAnEarlierSlowOne() {
        val other = sample.copy(workspaceName = "Other")
        viewModel.start()
        io.runAll()
        answer = { SummaryResult.Loaded(other) }
        viewModel.selectRange(DashboardRange.WEEK)
        viewModel.selectRange(DashboardRange.MONTH)
        io.runAll()
        assertEquals(DashboardRange.MONTH, viewModel.range)
        assertEquals(listOf(14, 7, 30), asked)
        assertFalse(viewModel.refreshing)
    }

    @Test
    fun signOutResetsThePeriodAndTheNotices() {
        viewModel.start()
        io.runAll()
        viewModel.selectRange(DashboardRange.WEEK)
        io.runAll()
        holder.signOut()
        assertEquals(DashboardRange.DEFAULT, viewModel.range)
        assertEquals(null, viewModel.refreshProblem)
        assertFalse(viewModel.refreshing)
        assertEquals(SummaryUiState.Loading, viewModel.state)
    }

    @Test
    fun everyResultHasAnHonestState() {
        val cases = listOf(
            SummaryResult.Unreachable(UnreachableCause.NETWORK) to SummaryProblem.NETWORK,
            SummaryResult.Unreachable(UnreachableCause.SERVER) to SummaryProblem.SERVER,
            SummaryResult.NotOwner to SummaryProblem.NOT_ALLOWED,
            SummaryResult.NoWorkspace to SummaryProblem.NOT_ALLOWED,
            SummaryResult.AppNotAllowed to SummaryProblem.NOT_ALLOWED,
            SummaryResult.Forbidden to SummaryProblem.NOT_ALLOWED,
            SummaryResult.SignedOut to SummaryProblem.SIGNED_OUT,
        )
        for ((result, problem) in cases) {
            assertEquals("$result", unavailable(problem), result.toUiState())
        }
    }

    @Test
    fun onlyTransientProblemsOfferARetry() {
        assertTrue(SummaryProblem.NETWORK.canRetry)
        assertTrue(SummaryProblem.SERVER.canRetry)
        assertFalse(SummaryProblem.NOT_ALLOWED.canRetry)
        assertFalse(SummaryProblem.SIGNED_OUT.canRetry)
    }

    @Test
    fun signOutDropsTheFiguresAndALateAnswer() {
        viewModel.start()
        io.runAll()
        holder.signOut()
        assertEquals(SummaryUiState.Loading, viewModel.state)
        // A new session starts a request, and signing out while it runs must discard its answer.
        holder.onSignedIn(AuthTokens("A2", "R2", null, 5_000_000L, "openid")) {}
        viewModel.start()
        holder.signOut()
        io.runAll()
        assertEquals(SummaryUiState.Loading, viewModel.state)
    }

    @Test
    fun theNextSessionLoadsAfresh() {
        viewModel.start()
        io.runAll()
        holder.signOut()
        viewModel.start()
        io.runAll()
        assertEquals(2, asked.size)
    }

    @Test
    fun anUnexpectedFailureIsShownNotThrown() {
        answer = { error("boom") }
        viewModel.start()
        io.runAll()
        assertEquals(unavailable(SummaryProblem.SERVER), viewModel.state)
    }
}
