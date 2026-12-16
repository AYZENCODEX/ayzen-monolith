package tech.ayzen.okass.batches

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.batches.BatchDetail
import tech.ayzen.okass.core.workspace.batches.BatchList
import tech.ayzen.okass.core.workspace.batches.BatchRepository
import tech.ayzen.okass.core.workspace.batches.BatchResult
import tech.ayzen.okass.core.workspace.batches.BatchRoster
import tech.ayzen.okass.core.workspace.batches.BatchStatus
import tech.ayzen.okass.core.workspace.batches.BatchSummary
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.students.StudentsProblem
import tech.ayzen.okass.workspace.WorkspaceExecutors

/** Sample batches, test only. */
private fun batch(id: Long, name: String, status: BatchStatus? = BatchStatus.ACTIVE, students: Long? = null, due: Long? = null) =
    BatchSummary(id, name, null, null, null, status, emptyList(), null, null, null, null, null, students, due, null)

private fun batchList(vararg rows: BatchSummary) = BatchList(rows.toList(), rows.size)

class BatchListViewModelTest {
    private var answer: () -> BatchResult<BatchList> = {
        BatchResult.Loaded(batchList(batch(1, "B"), batch(2, "A", BatchStatus.ARCHIVED)))
    }
    private var asked = 0
    private val repository = object : BatchRepository {
        override fun list(): BatchResult<BatchList> {
            asked++
            return answer()
        }

        override fun detail(id: Long): BatchResult<BatchDetail> = error("not used by the list")

        override fun roster(id: Long): BatchResult<BatchRoster> = error("not used by the list")
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = BatchListViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    private fun loaded() = viewModel.state as BatchListUiState.Loaded

    @Test
    fun startAsksOnceAndStartsOnActiveByName() {
        assertEquals(BatchListUiState.Loading, viewModel.state)
        viewModel.start()
        viewModel.start()
        io.runAll()
        viewModel.start()
        io.runAll()
        assertEquals(1, asked)
        assertEquals(2, loaded().list.rows.size)
        assertEquals(BatchFilter.ACTIVE, viewModel.filter)
        assertEquals(BatchSort.NAME, viewModel.sort)
    }

    @Test
    fun filterIsLocalAndUsesEachBatchsOwnStatus() {
        val rows = batchList(batch(1, "A"), batch(2, "B", BatchStatus.ARCHIVED), batch(3, "C", null)).rows
        assertEquals(listOf(1L), visibleBatches(rows, BatchFilter.ACTIVE, BatchSort.NAME).map { it.id })
        assertEquals(listOf(2L), visibleBatches(rows, BatchFilter.ARCHIVED, BatchSort.NAME).map { it.id })
        // A batch with no known status is not guessed; it shows only under All.
        assertEquals(listOf(1L, 2L, 3L), visibleBatches(rows, BatchFilter.ALL, BatchSort.NAME).map { it.id })
    }

    @Test
    fun changingFilterOrSortSendsNoRequest() {
        viewModel.start()
        io.runAll()
        viewModel.selectFilter(BatchFilter.ARCHIVED)
        viewModel.selectSort(BatchSort.DUE)
        io.runAll()
        assertEquals(1, asked)
        assertEquals(BatchFilter.ARCHIVED, viewModel.filter)
        assertEquals(BatchSort.DUE, viewModel.sort)
    }

    @Test
    fun nameSortIgnoresCaseAndTiesFallBackToId() {
        val rows = batchList(batch(3, "beta"), batch(2, "Alpha"), batch(1, "alpha")).rows
        assertEquals(listOf(1L, 2L, 3L), visibleBatches(rows, BatchFilter.ALL, BatchSort.NAME).map { it.id })
    }

    @Test
    fun figureSortsAreDescendingAndAMissingFigureIsLast() {
        val rows = batchList(
            batch(1, "A", students = null, due = null),
            batch(2, "B", students = 5, due = 0),
            batch(3, "C", students = 9, due = 700),
            batch(4, "D", students = 5, due = 700),
        ).rows
        assertEquals(listOf(3L, 2L, 4L, 1L), visibleBatches(rows, BatchFilter.ALL, BatchSort.STUDENTS).map { it.id })
        assertEquals(listOf(3L, 4L, 2L, 1L), visibleBatches(rows, BatchFilter.ALL, BatchSort.DUE).map { it.id })
    }

    @Test
    fun aFailedRefreshKeepsTheListWithANotice() {
        viewModel.start()
        io.runAll()
        answer = { BatchResult.Unreachable(UnreachableCause.NETWORK) }
        viewModel.reload()
        assertTrue(viewModel.refreshing)
        io.runAll()
        assertEquals(2, loaded().list.rows.size)
        assertEquals(StudentsProblem.NETWORK, viewModel.notice)
        assertTrue(!viewModel.refreshing)
        answer = { BatchResult.Loaded(batchList(batch(9, "Z"))) }
        viewModel.reload()
        io.runAll()
        assertNull(viewModel.notice)
        assertEquals(listOf(9L), loaded().list.rows.map { it.id })
    }

    @Test
    fun aSecondTapWhileARequestRunsIsIgnored() {
        viewModel.start()
        io.runAll()
        viewModel.reload()
        viewModel.reload()
        io.runAll()
        assertEquals(2, asked)
    }

    @Test
    fun lostAccessDropsTheListAndNothingRetriesByItself() {
        viewModel.start()
        io.runAll()
        answer = { BatchResult.AppNotAllowed }
        viewModel.reload()
        io.runAll()
        assertEquals(BatchListUiState.Unavailable(StudentsProblem.NOT_ALLOWED), viewModel.state)
        io.runAll()
        assertEquals(2, asked)
    }

    @Test
    fun theFirstLoadFailingIsUnavailableNotAnEmptyList() {
        answer = { BatchResult.Unreachable(UnreachableCause.SERVER) }
        viewModel.start()
        io.runAll()
        assertEquals(BatchListUiState.Unavailable(StudentsProblem.SERVER), viewModel.state)
    }

    @Test
    fun everyAnswerMapsToTheExpectedProblem() {
        val cases = listOf(
            BatchResult.NotFound to StudentsProblem.SERVER,
            BatchResult.NoWorkspace to StudentsProblem.NOT_ALLOWED,
            BatchResult.AppNotAllowed to StudentsProblem.NOT_ALLOWED,
            BatchResult.Forbidden to StudentsProblem.NOT_ALLOWED,
            BatchResult.SignedOut to StudentsProblem.SIGNED_OUT,
            BatchResult.Unreachable(UnreachableCause.NETWORK) to StudentsProblem.NETWORK,
        )
        for ((result, problem) in cases) assertEquals(problem, result.problem())
    }

    @Test
    fun signOutDropsTheListTheChoicesAndALateAnswer() {
        viewModel.start()
        io.runAll()
        viewModel.selectFilter(BatchFilter.ALL)
        viewModel.selectSort(BatchSort.DUE)
        viewModel.reload()
        // The answer is still on its way when the session ends.
        holder.signOut()
        io.runAll()
        assertEquals(BatchListUiState.Loading, viewModel.state)
        assertEquals(BatchFilter.ACTIVE, viewModel.filter)
        assertEquals(BatchSort.NAME, viewModel.sort)
        assertNull(viewModel.notice)
    }
}
