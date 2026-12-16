package tech.ayzen.okass.guardians

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.guardians.GuardianDetail
import tech.ayzen.okass.core.workspace.guardians.GuardianDetailRepository
import tech.ayzen.okass.core.workspace.guardians.GuardianDetailResult
import tech.ayzen.okass.session.SessionHolder
import tech.ayzen.okass.workspace.WorkspaceExecutors
import javax.inject.Inject

/** Why a guardian cannot be shown. The screen chooses the words; none of these carries a server message. */
enum class GuardianDetailProblem { NETWORK, SERVER, NOT_FOUND, NOT_ALLOWED, SIGNED_OUT }

val GuardianDetailProblem.canRetry: Boolean
    get() = this == GuardianDetailProblem.NETWORK || this == GuardianDetailProblem.SERVER

sealed interface GuardianDetailUiState {
    data object Loading : GuardianDetailUiState

    data class Loaded(val guardian: GuardianDetail) : GuardianDetailUiState

    data class Unavailable(val problem: GuardianDetailProblem) : GuardianDetailUiState
}

/**
 * Loads one guardian by link id and keeps the answer in memory only. It is dropped when the screen is left ([close]),
 * when another guardian is opened and when the session ends; an answer that arrives afterwards is ignored.
 */
@HiltViewModel
class GuardianDetailViewModel @Inject constructor(
    private val repository: GuardianDetailRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: GuardianDetailUiState by mutableStateOf(GuardianDetailUiState.Loading)
        private set

    private var openId: Long? = null
    private var generation = 0
    private var inFlight = false

    private val observer: (SessionState) -> Unit = { if (it != SessionState.SignedIn) close() }

    init {
        session.observe(observer)
    }

    /** Loads [linkId]. Safe to call again for the same guardian after the screen is recreated. */
    fun open(linkId: Long) {
        if (linkId == openId) return
        openId = linkId
        load(linkId)
    }

    fun retry() {
        val id = openId ?: return
        val failed = state as? GuardianDetailUiState.Unavailable ?: return
        if (!inFlight && failed.problem.canRetry) load(id)
    }

    /** Forgets the guardian. Call when the screen is left for good, not when it is only recreated. */
    fun close() {
        generation++
        openId = null
        inFlight = false
        state = GuardianDetailUiState.Loading
    }

    private fun load(linkId: Long) {
        inFlight = true
        state = GuardianDetailUiState.Loading
        val started = ++generation
        executors.io.execute {
            val result = try {
                repository.detail(linkId)
            } catch (_: Exception) {
                GuardianDetailResult.Unreachable(UnreachableCause.SERVER)
            }
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    state = result.toUiState()
                }
            }
        }
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }
}

internal fun GuardianDetailResult.toUiState(): GuardianDetailUiState = when (this) {
    is GuardianDetailResult.Loaded -> GuardianDetailUiState.Loaded(detail)

    is GuardianDetailResult.Unreachable -> GuardianDetailUiState.Unavailable(
        if (cause == UnreachableCause.NETWORK) GuardianDetailProblem.NETWORK else GuardianDetailProblem.SERVER,
    )

    GuardianDetailResult.NotFound -> GuardianDetailUiState.Unavailable(GuardianDetailProblem.NOT_FOUND)

    GuardianDetailResult.NoWorkspace, GuardianDetailResult.AppNotAllowed, GuardianDetailResult.Forbidden ->
        GuardianDetailUiState.Unavailable(GuardianDetailProblem.NOT_ALLOWED)

    GuardianDetailResult.SignedOut -> GuardianDetailUiState.Unavailable(GuardianDetailProblem.SIGNED_OUT)
}
