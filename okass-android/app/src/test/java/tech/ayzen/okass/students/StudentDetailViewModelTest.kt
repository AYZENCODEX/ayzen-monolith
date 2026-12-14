package tech.ayzen.okass.students

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.students.StudentDetail
import tech.ayzen.okass.core.workspace.students.StudentDetailRepository
import tech.ayzen.okass.core.workspace.students.StudentDetailResult
import tech.ayzen.okass.core.workspace.students.StudentProfile
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceExecutors

/** Sample people, test only. */
private fun detail(id: Long) = StudentDetail(
    profile = StudentProfile(id, "Sample $id", null, null, null, null, null, null, null),
    enrollments = null,
    guardians = null,
    metrics = null,
    dues = null,
    invoices = null,
    payments = null,
    tests = null,
    progress = null,
    attendance = null,
)

private fun found(id: Long) = StudentDetailResult.Loaded(detail(id))

class StudentDetailViewModelTest {
    private var answer: (Long) -> StudentDetailResult = ::found
    private val asked = ArrayList<Long>()
    private val repository = object : StudentDetailRepository {
        override fun detail(studentId: Long): StudentDetailResult {
            asked.add(studentId)
            return answer(studentId)
        }
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = StudentDetailViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    private fun shownId() = (viewModel.state as StudentDetailUiState.Loaded).student.profile.id

    private fun open(id: Long) {
        viewModel.open(id)
        io.runAll()
    }

    private fun unavailable(problem: StudentDetailProblem) = StudentDetailUiState.Unavailable(problem)

    @Test
    fun openShowsLoadingThenTheStudentAndAsksOnce() {
        viewModel.open(7)
        assertEquals(StudentDetailUiState.Loading, viewModel.state)
        viewModel.open(7)
        io.runAll()
        viewModel.open(7)
        io.runAll()
        assertEquals(7L, shownId())
        assertEquals(listOf(7L), asked)
    }

    @Test
    fun anotherStudentReplacesTheOneOnScreenAtOnce() {
        open(7)
        viewModel.open(8)
        assertEquals(StudentDetailUiState.Loading, viewModel.state)
        io.runAll()
        assertEquals(8L, shownId())
    }

    @Test
    fun aLateAnswerForAnEarlierStudentIsIgnored() {
        val tasks = ArrayList<Runnable>()
        val model = StudentDetailViewModel(repository, holder, WorkspaceExecutors({ tasks.add(it) }, directExecutor))
        model.open(7)
        model.open(8)
        tasks.reversed().forEach { it.run() }
        assertEquals(2, tasks.size)
        assertEquals(8L, (model.state as StudentDetailUiState.Loaded).student.profile.id)
    }

    @Test
    fun everyRefusalHasItsProblem() {
        val cases = listOf(
            StudentDetailResult.Unreachable(UnreachableCause.NETWORK) to StudentDetailProblem.NETWORK,
            StudentDetailResult.Unreachable(UnreachableCause.SERVER) to StudentDetailProblem.SERVER,
            StudentDetailResult.NotFound to StudentDetailProblem.NOT_FOUND,
            StudentDetailResult.Forbidden to StudentDetailProblem.NOT_ALLOWED,
            StudentDetailResult.AppNotAllowed to StudentDetailProblem.NOT_ALLOWED,
            StudentDetailResult.NoWorkspace to StudentDetailProblem.NOT_ALLOWED,
            StudentDetailResult.SignedOut to StudentDetailProblem.SIGNED_OUT,
        )
        cases.forEachIndexed { index, (result, problem) ->
            answer = { result }
            open(index + 1L)
            assertEquals("$result", unavailable(problem), viewModel.state)
        }
        assertEquals(
            listOf(StudentDetailProblem.NETWORK, StudentDetailProblem.SERVER),
            StudentDetailProblem.entries.filter { it.canRetry },
        )
    }

    @Test
    fun retryAsksAgainOnlyOnceAndOnlyWhenItCanHelp() {
        answer = { StudentDetailResult.Unreachable(UnreachableCause.NETWORK) }
        open(7)
        answer = ::found
        viewModel.retry()
        viewModel.retry()
        io.runAll()
        assertEquals(7L, shownId())
        assertEquals(listOf(7L, 7L), asked)

        answer = { StudentDetailResult.NotFound }
        open(9)
        viewModel.retry()
        io.runAll()
        assertEquals(listOf(7L, 7L, 9L), asked)
    }

    @Test
    fun retryDoesNothingWithoutAFailure() {
        viewModel.retry()
        open(7)
        viewModel.retry()
        io.runAll()
        assertEquals(listOf(7L), asked)
    }

    @Test
    fun aRepositoryThatThrowsIsAServerProblem() {
        answer = { error("boom") }
        open(7)
        assertEquals(unavailable(StudentDetailProblem.SERVER), viewModel.state)
    }

    @Test
    fun closeForgetsTheStudentAndReopeningLoadsAgain() {
        open(7)
        viewModel.close()
        assertEquals(StudentDetailUiState.Loading, viewModel.state)
        open(7)
        assertEquals(listOf(7L, 7L), asked)
    }

    @Test
    fun closeIgnoresAnAnswerStillOnItsWay() {
        viewModel.open(7)
        viewModel.close()
        io.runAll()
        assertEquals(StudentDetailUiState.Loading, viewModel.state)
    }

    @Test
    fun signOutDropsTheStudent() {
        open(7)
        assertTrue(viewModel.state is StudentDetailUiState.Loaded)
        holder.signOut()
        io.runAll()
        assertFalse(viewModel.state is StudentDetailUiState.Loaded)
    }
}
