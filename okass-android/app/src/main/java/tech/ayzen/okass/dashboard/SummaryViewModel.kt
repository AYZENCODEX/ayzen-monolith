package tech.ayzen.okass.dashboard

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.SummaryRepository
import tech.ayzen.okass.core.workspace.summary.SummaryResult
import tech.ayzen.okass.session.SessionHolder
import tech.ayzen.okass.workspace.WorkspaceExecutors
import javax.inject.Inject

/** Why the overview cannot be shown. The screen chooses the words; none of these carries a server message. */
enum class SummaryProblem {
    /** No answer from the server. Trying again can help. */
    NETWORK,

    /** The server answered with an error or something this app cannot read. Trying again can help. */
    SERVER,

    /** Another role, another client or no workspace. Trying again will not help. */
    NOT_ALLOWED,

    /** The session ended. The session state moves the app to sign-in. */
    SIGNED_OUT,
}

sealed interface SummaryUiState {
    data object Loading : SummaryUiState

    /** Real figures from the server. Any figure the server did not send is null inside [summary]. */
    data class Loaded(val summary: ConsoleSummary) : SummaryUiState

    data class Unavailable(val problem: SummaryProblem) : SummaryUiState
}

/** Whether another try could give a different answer. */
val SummaryProblem.canRetry: Boolean
    get() = this == SummaryProblem.NETWORK || this == SummaryProblem.SERVER

/**
 * Loads the owner overview and keeps it in memory only. It holds student names (the absence list), so it is dropped when the
 * session ends, an answer that arrives afterwards is ignored, and nothing is written to disk.
 */
@HiltViewModel
class SummaryViewModel @Inject constructor(
    private val repository: SummaryRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: SummaryUiState by mutableStateOf(SummaryUiState.Loading)
        private set

    private var generation = 0
    private var requested = false
    private var inFlight = false

    private val observer: (SessionState) -> Unit = { if (it != SessionState.SignedIn) reset() }

    init {
        session.observe(observer)
    }

    /** Loads once per session. Safe to call again after the screen is recreated. */
    fun start() {
        if (!requested) load()
    }

    /** Asks the server again. Ignored while a request is running, so a second tap cannot send a second request. */
    fun reload() {
        if (!inFlight) load()
    }

    private fun load() {
        requested = true
        inFlight = true
        state = SummaryUiState.Loading
        val started = ++generation
        executors.io.execute {
            val result = try {
                repository.load()
            } catch (_: Exception) {
                SummaryResult.Unreachable(UnreachableCause.SERVER)
            }
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    state = result.toUiState()
                }
            }
        }
    }

    private fun reset() {
        generation++
        requested = false
        inFlight = false
        state = SummaryUiState.Loading
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }
}

internal fun SummaryResult.toUiState(): SummaryUiState = when (this) {
    is SummaryResult.Loaded -> SummaryUiState.Loaded(summary)

    is SummaryResult.Unreachable -> SummaryUiState.Unavailable(
        if (cause == UnreachableCause.NETWORK) SummaryProblem.NETWORK else SummaryProblem.SERVER,
    )

    SummaryResult.NotOwner, SummaryResult.NoWorkspace, SummaryResult.AppNotAllowed, SummaryResult.Forbidden ->
        SummaryUiState.Unavailable(SummaryProblem.NOT_ALLOWED)

    SummaryResult.SignedOut -> SummaryUiState.Unavailable(SummaryProblem.SIGNED_OUT)
}
