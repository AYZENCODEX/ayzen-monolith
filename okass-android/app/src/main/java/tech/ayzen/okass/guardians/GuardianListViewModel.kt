package tech.ayzen.okass.guardians

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectory
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectoryRepository
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectoryResult
import tech.ayzen.okass.session.SessionHolder
import tech.ayzen.okass.students.StudentsProblem
import tech.ayzen.okass.workspace.WorkspaceExecutors
import javax.inject.Inject

sealed interface GuardianListUiState {
    data object Loading : GuardianListUiState

    /** The bounded directory. Phones in it are already masked. */
    data class Loaded(val directory: GuardianDirectory) : GuardianListUiState

    /** The reasons are the same as for the student list, so the same type is used. */
    data class Unavailable(val problem: StudentsProblem) : GuardianListUiState
}

/**
 * Loads the guardian directory once per session and keeps it in memory only. Guardians are other people's contact
 * details, so it is dropped when the session ends and an answer that arrives afterwards is ignored.
 */
@HiltViewModel
class GuardianListViewModel @Inject constructor(
    private val repository: GuardianDirectoryRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: GuardianListUiState by mutableStateOf(GuardianListUiState.Loading)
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

    /** Tries again after a failure. Ignored while a request is running. */
    fun retry() {
        if (!inFlight) load()
    }

    private fun load() {
        requested = true
        inFlight = true
        state = GuardianListUiState.Loading
        val started = ++generation
        executors.io.execute {
            val result = try {
                repository.directory()
            } catch (_: Exception) {
                GuardianDirectoryResult.Unreachable(UnreachableCause.SERVER)
            }
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    state = result.toState()
                }
            }
        }
    }

    private fun reset() {
        generation++
        requested = false
        inFlight = false
        state = GuardianListUiState.Loading
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }
}

internal fun GuardianDirectoryResult.toState(): GuardianListUiState = when (this) {
    is GuardianDirectoryResult.Loaded -> GuardianListUiState.Loaded(directory)

    is GuardianDirectoryResult.Unreachable ->
        GuardianListUiState.Unavailable(if (cause == UnreachableCause.NETWORK) StudentsProblem.NETWORK else StudentsProblem.SERVER)

    GuardianDirectoryResult.NoWorkspace, GuardianDirectoryResult.AppNotAllowed, GuardianDirectoryResult.Forbidden ->
        GuardianListUiState.Unavailable(StudentsProblem.NOT_ALLOWED)

    GuardianDirectoryResult.SignedOut -> GuardianListUiState.Unavailable(StudentsProblem.SIGNED_OUT)
}
