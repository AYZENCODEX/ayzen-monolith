package tech.ayzen.okass.guardians

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.guardians.GuardianDetail
import tech.ayzen.okass.core.workspace.guardians.GuardianDetailRepository
import tech.ayzen.okass.core.workspace.guardians.GuardianDetailResult
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceExecutors

private val sample = GuardianDetail("Sample", null, null, null, emptyList(), emptyList(), null)

class GuardianDetailViewModelTest {
    private var answer: GuardianDetailResult = GuardianDetailResult.Loaded(sample)
    private val asked = ArrayList<Long>()
    private val repository = object : GuardianDetailRepository {
        override fun detail(linkId: Long): GuardianDetailResult {
            asked.add(linkId)
            return answer
        }
    }
    private val holder = testHolder(testManager(InMemorySessionStore())).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val io = QueuedExecutor()
    private val viewModel = GuardianDetailViewModel(repository, holder, WorkspaceExecutors(io, directExecutor))

    @Test
    fun openLoadsTheGuardianOnceForTheSameId() {
        viewModel.open(5)
        viewModel.open(5)
        io.runAll()
        viewModel.open(5)
        io.runAll()
        assertEquals(GuardianDetailUiState.Loaded(sample), viewModel.state)
        assertEquals(listOf(5L), asked)
    }

    @Test
    fun openingAnotherGuardianDropsTheFirstAndIgnoresItsLateAnswer() {
        viewModel.open(5)
        viewModel.open(6)
        io.runAll()
        assertEquals(listOf(5L, 6L), asked)
        assertEquals(GuardianDetailUiState.Loaded(sample), viewModel.state)
    }

    @Test
    fun resultsAreMapped() {
        val cases = mapOf(
            GuardianDetailResult.NotFound to GuardianDetailProblem.NOT_FOUND,
            GuardianDetailResult.Forbidden to GuardianDetailProblem.NOT_ALLOWED,
            GuardianDetailResult.AppNotAllowed to GuardianDetailProblem.NOT_ALLOWED,
            GuardianDetailResult.NoWorkspace to GuardianDetailProblem.NOT_ALLOWED,
            GuardianDetailResult.SignedOut to GuardianDetailProblem.SIGNED_OUT,
            GuardianDetailResult.Unreachable(UnreachableCause.NETWORK) to GuardianDetailProblem.NETWORK,
            GuardianDetailResult.Unreachable(UnreachableCause.SERVER) to GuardianDetailProblem.SERVER,
        )
        for ((result, problem) in cases) assertEquals(GuardianDetailUiState.Unavailable(problem), result.toUiState())
    }

    @Test
    fun retryWorksOnlyAfterAFailureThatCanBeRetried() {
        answer = GuardianDetailResult.NotFound
        viewModel.open(5)
        io.runAll()
        viewModel.retry()
        io.runAll()
        assertEquals(1, asked.size)
        answer = GuardianDetailResult.Unreachable(UnreachableCause.NETWORK)
        viewModel.close()
        viewModel.open(5)
        io.runAll()
        answer = GuardianDetailResult.Loaded(sample)
        viewModel.retry()
        io.runAll()
        assertEquals(GuardianDetailUiState.Loaded(sample), viewModel.state)
        assertEquals(3, asked.size)
    }

    @Test
    fun closeAndSignOutDropTheGuardianAndALateAnswer() {
        viewModel.open(5)
        io.runAll()
        viewModel.close()
        assertEquals(GuardianDetailUiState.Loading, viewModel.state)
        viewModel.open(6)
        holder.signOut()
        io.runAll()
        assertEquals(GuardianDetailUiState.Loading, viewModel.state)
        assertTrue(asked.contains(6L))
    }
}
