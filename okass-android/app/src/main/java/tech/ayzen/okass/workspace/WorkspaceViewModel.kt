package tech.ayzen.okass.workspace

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceRepository
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.session.SessionHolder
import javax.inject.Inject

sealed interface WorkspaceUiState {
    data object Loading : WorkspaceUiState

    data class Loaded(val result: WorkspaceResult) : WorkspaceUiState
}

/**
 * Loads the workspace for the signed-in account and keeps it in memory only. Ending the session drops it, and an answer
 * that arrives afterwards is ignored, so one account never sees another's workspace.
 */
@HiltViewModel
class WorkspaceViewModel @Inject constructor(
    private val repository: WorkspaceRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: WorkspaceUiState by mutableStateOf(WorkspaceUiState.Loading)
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

    /** Asks the server again. Ignored while a request is running. */
    fun reload() {
        if (!inFlight) load()
    }

    private fun load() {
        requested = true
        inFlight = true
        state = WorkspaceUiState.Loading
        val started = ++generation
        executors.io.execute {
            val result = try {
                repository.load()
            } catch (_: Exception) {
                WorkspaceResult.Unreachable(UnreachableCause.SERVER)
            }
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    state = WorkspaceUiState.Loaded(result)
                }
            }
        }
    }

    private fun reset() {
        generation++
        requested = false
        inFlight = false
        state = WorkspaceUiState.Loading
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }
}
