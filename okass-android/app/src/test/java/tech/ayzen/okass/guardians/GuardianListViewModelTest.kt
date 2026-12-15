package tech.ayzen.okass.guardians

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectory
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectoryRepository
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectoryResult
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.students.StudentsProblem
import tech.ayzen.okass.workspace.WorkspaceExecutors

private val empty = GuardianDirectory(emptyList(), false, emptyList(), false, null)

class GuardianListViewModelTest {
    private var answer: GuardianDirectoryResult = GuardianDirectoryResult.Loaded(empty)
    private var asked = 0
    private val repository = object : GuardianDirectoryRepository {
        override fun directory(): GuardianDirectoryResult {
            asked++
            return answer
        }
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = GuardianListViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    @Test
    fun startLoadsOnceAndShowsTheDirectory() {
        assertEquals(GuardianListUiState.Loading, viewModel.state)
        viewModel.start()
        viewModel.start()
        io.runAll()
        viewModel.start()
        io.runAll()
        assertEquals(GuardianListUiState.Loaded(empty), viewModel.state)
        assertEquals(1, asked)
    }

    @Test
    fun failuresAreMappedAndOnlyRetryableOnesCanBeRetried() {
        val cases = mapOf(
            GuardianDirectoryResult.Unreachable(UnreachableCause.NETWORK) to StudentsProblem.NETWORK,
            GuardianDirectoryResult.Unreachable(UnreachableCause.SERVER) to StudentsProblem.SERVER,
            GuardianDirectoryResult.Forbidden to StudentsProblem.NOT_ALLOWED,
            GuardianDirectoryResult.AppNotAllowed to StudentsProblem.NOT_ALLOWED,
            GuardianDirectoryResult.NoWorkspace to StudentsProblem.NOT_ALLOWED,
            GuardianDirectoryResult.SignedOut to StudentsProblem.SIGNED_OUT,
        )
        for ((result, problem) in cases) assertEquals(GuardianListUiState.Unavailable(problem), result.toState())
    }

    @Test
    fun retryAsksAgainAfterAFailure() {
        answer = GuardianDirectoryResult.Unreachable(UnreachableCause.NETWORK)
        viewModel.start()
        io.runAll()
        assertTrue(viewModel.state is GuardianListUiState.Unavailable)
        answer = GuardianDirectoryResult.Loaded(empty)
        viewModel.retry()
        io.runAll()
        assertEquals(GuardianListUiState.Loaded(empty), viewModel.state)
        assertEquals(2, asked)
    }

    @Test
    fun retryIsIgnoredWhileARequestRuns() {
        viewModel.start()
        viewModel.retry()
        io.runAll()
        assertEquals(1, asked)
    }

    @Test
    fun anAnswerThatArrivesAfterSignOutIsDropped() {
        viewModel.start()
        holder.signOut()
        io.runAll()
        assertEquals(GuardianListUiState.Loading, viewModel.state)
        viewModel.start()
        io.runAll()
        assertEquals(GuardianListUiState.Loaded(empty), viewModel.state)
    }

    @Test
    fun aThrownErrorBecomesAServerProblem() {
        val throwing = object : GuardianDirectoryRepository {
            override fun directory(): GuardianDirectoryResult = error("boom")
        }
        val vm = GuardianListViewModel(throwing, holder, WorkspaceExecutors(io, directExecutor))
        vm.start()
        io.runAll()
        assertEquals(GuardianListUiState.Unavailable(StudentsProblem.SERVER), vm.state)
    }
}
