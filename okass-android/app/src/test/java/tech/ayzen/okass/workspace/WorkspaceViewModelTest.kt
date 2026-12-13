package tech.ayzen.okass.workspace

import org.junit.Assert.assertEquals
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceRepository
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager

class WorkspaceViewModelTest {
    private var answer: () -> WorkspaceResult = { WorkspaceResult.NotOwner }
    private var calls = 0
    private val repository = object : WorkspaceRepository {
        override fun load(): WorkspaceResult {
            calls++
            return answer()
        }
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = WorkspaceViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    private fun loaded(result: WorkspaceResult) = WorkspaceUiState.Loaded(result)

    @Test
    fun startLoadsOnce() {
        viewModel.start()
        viewModel.start()
        assertEquals(WorkspaceUiState.Loading, viewModel.state)
        io.runAll()
        viewModel.start()
        io.runAll()
        assertEquals(1, calls)
        assertEquals(loaded(WorkspaceResult.NotOwner), viewModel.state)
    }

    @Test
    fun reloadAsksAgainButNotWhileRunning() {
        viewModel.start()
        viewModel.reload()
        io.runAll()
        answer = { WorkspaceResult.NoWorkspace }
        viewModel.reload()
        assertEquals(WorkspaceUiState.Loading, viewModel.state)
        io.runAll()
        assertEquals(2, calls)
        assertEquals(loaded(WorkspaceResult.NoWorkspace), viewModel.state)
    }

    @Test
    fun signOutDropsTheWorkspaceAndALateAnswer() {
        viewModel.start()
        holder.signOut()
        io.runAll()
        assertEquals(WorkspaceUiState.Loading, viewModel.state)
    }

    @Test
    fun theNextSessionLoadsAfresh() {
        viewModel.start()
        io.runAll()
        holder.signOut()
        assertEquals(WorkspaceUiState.Loading, viewModel.state)
        viewModel.start()
        io.runAll()
        assertEquals(2, calls)
    }

    @Test
    fun anUnexpectedFailureIsShownNotThrown() {
        answer = { error("boom") }
        viewModel.start()
        io.runAll()
        assertEquals(loaded(WorkspaceResult.Unreachable(UnreachableCause.SERVER)), viewModel.state)
    }
}
