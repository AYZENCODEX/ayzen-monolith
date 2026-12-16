package tech.ayzen.okass.students

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.students.StudentListResult
import tech.ayzen.okass.core.workspace.students.StudentPage
import tech.ayzen.okass.core.workspace.students.StudentQuery
import tech.ayzen.okass.core.workspace.students.StudentRepository
import tech.ayzen.okass.core.workspace.students.StudentRow
import tech.ayzen.okass.core.workspace.students.StudentScope
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceExecutors

/** Sample people, test only. */
private fun student(id: Long) = StudentRow(id, "Sample $id", null, null, emptyList(), null, null)

private fun page(ids: LongRange, total: Long, offset: Int, received: Int = ids.count()) =
    StudentListResult.Loaded(StudentPage(ids.map(::student), total, offset, received))

/** The rows the server would send for this offset: ids count up from 1, at most [per] rows, never beyond [total]. */
private fun window(query: StudentQuery, total: Long, per: Int = 30) =
    page(((query.offset + 1L)..minOf(query.offset + per.toLong(), total)), total = total, offset = query.offset)

class StudentListViewModelTest {
    private var answer: (StudentQuery) -> StudentListResult = { page(1L..2L, total = 2, offset = it.offset) }
    private val asked = ArrayList<StudentQuery>()
    private val repository = object : StudentRepository {
        override fun list(query: StudentQuery): StudentListResult {
            asked.add(query)
            return answer(query)
        }
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = StudentListViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    private fun loaded() = viewModel.state as StudentListUiState.Loaded

    private fun ids() = loaded().students.map { it.id }

    @Test
    fun startShowsLoadingThenTheFirstPageOnce() {
        assertEquals(StudentListUiState.Loading, viewModel.state)
        viewModel.start()
        viewModel.start()
        io.runAll()
        viewModel.start()
        io.runAll()
        assertEquals(listOf(1L, 2L), ids())
        assertEquals(listOf(StudentQuery()), asked)
        assertFalse(loaded().canLoadMore)
    }

    @Test
    fun anEmptyWorkspaceIsAnEmptyListNotAnError() {
        answer = { page(LongRange.EMPTY, total = 0, offset = 0) }
        viewModel.start()
        io.runAll()
        assertTrue(loaded().students.isEmpty())
        assertFalse(loaded().canLoadMore)
    }

    @Test
    fun morePagesAreRequestedFromWhereTheServerStopped() {
        answer = { window(it, total = 75) }
        viewModel.start()
        io.runAll()
        assertTrue(loaded().canLoadMore)
        viewModel.loadMore()
        // A second tap while the request runs sends nothing.
        viewModel.loadMore()
        assertTrue(viewModel.loadingMore)
        io.runAll()
        assertFalse(viewModel.loadingMore)
        assertEquals(listOf(0, 30), asked.map { it.offset })
        assertEquals(60, loaded().students.size)
        viewModel.loadMore()
        io.runAll()
        assertEquals(listOf(0, 30, 60), asked.map { it.offset })
        assertEquals(75, loaded().students.size)
        assertFalse(loaded().canLoadMore)
        assertEquals(75L, loaded().total)
    }

    @Test
    fun aStudentThatMovedAcrossAPageEdgeIsListedOnce() {
        answer = {
            if (it.offset == 0) page(1L..3L, total = 6, offset = 0) else page(3L..5L, total = 6, offset = it.offset)
        }
        viewModel.start()
        io.runAll()
        viewModel.loadMore()
        io.runAll()
        assertEquals(listOf(1L, 2L, 3L, 4L, 5L), ids())
        // The second page was asked for after the three rows the server had sent, duplicates or not.
        assertEquals(3, asked.last().offset)
    }

    @Test
    fun loadingStopsAtTheCapAndAsksForANarrowerSearch() {
        val per = 100
        answer = { window(it, total = 5_000, per = per) }
        viewModel.start()
        io.runAll()
        repeat(2) {
            viewModel.loadMore()
            io.runAll()
        }
        assertEquals(StudentListViewModel.MAX_LOADED, loaded().students.size)
        assertTrue(loaded().capped)
        assertFalse(loaded().canLoadMore)
        val before = asked.size
        viewModel.loadMore()
        io.runAll()
        assertEquals(before, asked.size)
    }

    @Test
    fun searchIsSentOnlyWhenSubmittedAndTrimmed() {
        viewModel.start()
        io.runAll()
        viewModel.onSearchTextChange("  Rah")
        viewModel.onSearchTextChange("  Rahim ")
        assertEquals(1, asked.size)
        viewModel.submitSearch()
        io.runAll()
        assertEquals("Rahim", asked.last().search)
        assertEquals("Rahim", viewModel.appliedSearch)
        // Submitting the same text again sends nothing.
        viewModel.submitSearch()
        io.runAll()
        assertEquals(2, asked.size)
    }

    @Test
    fun clearingTheBoxReturnsToTheFullListAtOnce() {
        viewModel.start()
        io.runAll()
        viewModel.onSearchTextChange("abc")
        viewModel.submitSearch()
        io.runAll()
        viewModel.onSearchTextChange("")
        io.runAll()
        assertEquals("", asked.last().search)
        assertEquals("", viewModel.appliedSearch)
        // Typing spaces over an empty search is not a new search.
        viewModel.onSearchTextChange("   ")
        io.runAll()
        assertEquals(3, asked.size)
    }

    @Test
    fun searchTextIsBounded() {
        viewModel.onSearchTextChange("x".repeat(500))
        assertEquals(StudentQuery.MAX_SEARCH_LENGTH, viewModel.searchText.length)
    }

    @Test
    fun changingTheFilterStartsAgainFromTheFirstPage() {
        answer = { window(it, total = 90) }
        viewModel.start()
        io.runAll()
        viewModel.loadMore()
        io.runAll()
        viewModel.selectScope(StudentScope.ALL)
        assertEquals(StudentListUiState.Loading, viewModel.state)
        io.runAll()
        assertEquals(StudentScope.ALL, asked.last().scope)
        assertEquals(0, asked.last().offset)
        assertEquals(30, loaded().students.size)
        // Choosing the filter already shown sends nothing.
        val before = asked.size
        viewModel.selectScope(StudentScope.ALL)
        io.runAll()
        assertEquals(before, asked.size)
    }

    @Test
    fun anAnswerForAnOlderSearchIsIgnored() {
        val tasks = ArrayList<Runnable>()
        val model = StudentListViewModel(repository, holder, WorkspaceExecutors({ tasks.add(it) }, directExecutor))
        answer = { page(listOf(it.search.length + 100L).let { ids -> ids[0]..ids[0] }, total = 1, offset = 0) }
        model.onSearchTextChange("old")
        model.submitSearch()
        model.onSearchTextChange("newer")
        model.submitSearch()
        // The newer search answers first and the older one arrives late: it must not replace what is on screen.
        tasks.reversed().forEach { it.run() }
        assertEquals(2, tasks.size)
        assertEquals(listOf(105L), (model.state as StudentListUiState.Loaded).students.map { it.id })
        assertEquals("newer", model.appliedSearch)
    }

    @Test
    fun aFailedFirstPageOffersARetryOnlyWhenItCanHelp() {
        for ((result, problem) in listOf(
            StudentListResult.Unreachable(UnreachableCause.NETWORK) to StudentsProblem.NETWORK,
            StudentListResult.Unreachable(UnreachableCause.SERVER) to StudentsProblem.SERVER,
            StudentListResult.Forbidden to StudentsProblem.NOT_ALLOWED,
            StudentListResult.AppNotAllowed to StudentsProblem.NOT_ALLOWED,
            StudentListResult.NoWorkspace to StudentsProblem.NOT_ALLOWED,
            StudentListResult.SignedOut to StudentsProblem.SIGNED_OUT,
        )) {
            answer = { result }
            viewModel.retry()
            io.runAll()
            assertEquals("$result", StudentListUiState.Unavailable(problem), viewModel.state)
        }
        assertTrue(StudentsProblem.NETWORK.canRetry && StudentsProblem.SERVER.canRetry)
        assertFalse(StudentsProblem.NOT_ALLOWED.canRetry || StudentsProblem.SIGNED_OUT.canRetry)
    }

    @Test
    fun retryIsIgnoredWhileARequestRuns() {
        answer = { StudentListResult.Unreachable(UnreachableCause.NETWORK) }
        viewModel.start()
        io.runAll()
        answer = { page(1L..2L, total = 2, offset = 0) }
        viewModel.retry()
        viewModel.retry()
        io.runAll()
        assertEquals(2, asked.size)
        assertEquals(listOf(1L, 2L), ids())
    }

    @Test
    fun aFailedFurtherPageKeepsTheListAndAllowsATryAgain() {
        answer = { window(it, total = 90) }
        viewModel.start()
        io.runAll()
        answer = { StudentListResult.Unreachable(UnreachableCause.NETWORK) }
        viewModel.loadMore()
        io.runAll()
        assertEquals(30, loaded().students.size)
        assertEquals(StudentsProblem.NETWORK, viewModel.loadMoreProblem)
        assertFalse(viewModel.loadingMore)
        answer = { window(it, total = 90) }
        viewModel.loadMore()
        assertEquals(null, viewModel.loadMoreProblem)
        io.runAll()
        assertEquals(60, loaded().students.size)
        assertEquals(listOf(0, 30, 30), asked.map { it.offset })
    }

    @Test
    fun losingAccessWhileLoadingMoreDropsTheNames() {
        answer = { window(it, total = 90) }
        viewModel.start()
        io.runAll()
        answer = { StudentListResult.Forbidden }
        viewModel.loadMore()
        io.runAll()
        assertEquals(StudentListUiState.Unavailable(StudentsProblem.NOT_ALLOWED), viewModel.state)
    }

    @Test
    fun aRepositoryThatThrowsIsAServerProblem() {
        answer = { error("boom") }
        viewModel.start()
        io.runAll()
        assertEquals(StudentListUiState.Unavailable(StudentsProblem.SERVER), viewModel.state)
    }

    @Test
    fun signOutDropsTheNamesTheSearchAndALateAnswer() {
        viewModel.start()
        io.runAll()
        viewModel.onSearchTextChange("abc")
        viewModel.submitSearch()
        // The answer is still on its way when the session ends.
        holder.signOut()
        io.runAll()
        assertEquals(StudentListUiState.Loading, viewModel.state)
        assertEquals("", viewModel.searchText)
        assertEquals("", viewModel.appliedSearch)
        assertEquals(StudentScope.ENROLLED, viewModel.scope)
    }
}
