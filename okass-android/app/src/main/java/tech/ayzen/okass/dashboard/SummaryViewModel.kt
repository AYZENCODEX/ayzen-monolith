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

    /** The period the owner picked. It always matches the figures on screen: a failed change goes back to the shown one. */
    var range: DashboardRange by mutableStateOf(DashboardRange.DEFAULT)
        private set

    /** True while figures that are already on screen are being refreshed. The earlier figures stay visible. */
    var refreshing: Boolean by mutableStateOf(false)
        private set

    /** Set when a refresh failed and the earlier figures are still shown. Cleared by the next attempt. */
    var refreshProblem: SummaryProblem? by mutableStateOf(null)
        private set

    private var shownRange = DashboardRange.DEFAULT
    private var generation = 0
    private var requested = false
    private var inFlight = false

    private val observer: (SessionState) -> Unit = { if (it != SessionState.SignedIn) reset() }

    init {
        session.observe(observer)
    }

    /** Loads once per session. Safe to call again after the screen is recreated. */
    fun start() {
        if (!requested) load(range)
    }

    /**
     * Asks the server again, for the period on screen. Ignored while a request is running, so a second tap or pull cannot
     * send a second request. There is no automatic retry: only the owner's own action sends a request again.
     */
    fun reload() {
        if (!inFlight) load(range)
    }

    /** Shows another period. A change replaces a request that is still running, so only the latest choice is answered. */
    fun selectRange(selected: DashboardRange) {
        if (selected == range) return
        range = selected
        load(selected)
    }

    private fun load(target: DashboardRange) {
        requested = true
        inFlight = true
        val earlier = state as? SummaryUiState.Loaded
        if (earlier == null) state = SummaryUiState.Loading else refreshing = true
        refreshProblem = null
        val started = ++generation
        executors.io.execute {
            val result = try {
                repository.load(target.days)
            } catch (_: Exception) {
                SummaryResult.Unreachable(UnreachableCause.SERVER)
            }
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    refreshing = false
                    apply(result, target, earlier)
                }
            }
        }
    }

    private fun apply(result: SummaryResult, target: DashboardRange, earlier: SummaryUiState.Loaded?) {
        val next = result.toUiState()
        when {
            next is SummaryUiState.Loaded -> {
                state = next
                shownRange = target
                range = target
            }

            // A passing problem must not wipe figures the owner is reading. They stay, with a notice.
            earlier != null && next is SummaryUiState.Unavailable && next.problem.canRetry -> {
                refreshProblem = next.problem
                range = shownRange
            }

            // Access was lost: figures from before are no longer the owner's to see.
            else -> {
                state = next
                range = shownRange
            }
        }
    }

    private fun reset() {
        generation++
        requested = false
        inFlight = false
        refreshing = false
        refreshProblem = null
        range = DashboardRange.DEFAULT
        shownRange = DashboardRange.DEFAULT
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
