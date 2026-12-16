package tech.ayzen.okass.students

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.students.StudentDetail
import tech.ayzen.okass.core.workspace.students.StudentDetailRepository
import tech.ayzen.okass.core.workspace.students.StudentDetailResult
import tech.ayzen.okass.session.SessionHolder
import tech.ayzen.okass.workspace.WorkspaceExecutors
import javax.inject.Inject

/** Why a student cannot be shown. The screen chooses the words; none of these carries a server message. */
enum class StudentDetailProblem {
    /** No answer from the server. Trying again can help. */
    NETWORK,

    /** The server answered with an error or something this app cannot read. Trying again can help. */
    SERVER,

    /** The workspace has no such student. */
    NOT_FOUND,

    /** Another client, no workspace or no permission. Trying again will not help. */
    NOT_ALLOWED,

    /** The session ended. The session state moves the app to sign-in. */
    SIGNED_OUT,
}

val StudentDetailProblem.canRetry: Boolean
    get() = this == StudentDetailProblem.NETWORK || this == StudentDetailProblem.SERVER

sealed interface StudentDetailUiState {
    data object Loading : StudentDetailUiState

    data class Loaded(val student: StudentDetail) : StudentDetailUiState

    data class Unavailable(val problem: StudentDetailProblem) : StudentDetailUiState
}

/**
 * Loads one student and keeps the answer in memory only. It is personal data, so it is dropped when the screen is left
 * ([close]), when another student is opened and when the session ends; an answer that arrives afterwards is ignored.
 */
@HiltViewModel
class StudentDetailViewModel @Inject constructor(
    private val repository: StudentDetailRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: StudentDetailUiState by mutableStateOf(StudentDetailUiState.Loading)
        private set

    private var openId: Long? = null
    private var generation = 0
    private var inFlight = false

    private val observer: (SessionState) -> Unit = { if (it != SessionState.SignedIn) close() }

    init {
        session.observe(observer)
    }

    /** Loads [studentId]. Safe to call again for the same student after the screen is recreated. */
    fun open(studentId: Long) {
        if (studentId == openId) return
        openId = studentId
        load(studentId)
    }

    /** Tries again after a failure that trying again can help with. */
    fun retry() {
        val id = openId ?: return
        val failed = state as? StudentDetailUiState.Unavailable ?: return
        if (!inFlight && failed.problem.canRetry) load(id)
    }

    /** Forgets the student. Call when the screen is left for good, not when it is only recreated. */
    fun close() {
        generation++
        openId = null
        inFlight = false
        state = StudentDetailUiState.Loading
    }

    private fun load(studentId: Long) {
        inFlight = true
        state = StudentDetailUiState.Loading
        val started = ++generation
        executors.io.execute {
            val result = fetch(studentId)
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    state = result.toUiState()
                }
            }
        }
    }

    private fun fetch(studentId: Long): StudentDetailResult = try {
        repository.detail(studentId)
    } catch (_: Exception) {
        StudentDetailResult.Unreachable(UnreachableCause.SERVER)
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }
}

private fun StudentDetailResult.toUiState(): StudentDetailUiState = when (this) {
    is StudentDetailResult.Loaded -> StudentDetailUiState.Loaded(student)

    is StudentDetailResult.Unreachable -> StudentDetailUiState.Unavailable(
        if (cause == UnreachableCause.NETWORK) StudentDetailProblem.NETWORK else StudentDetailProblem.SERVER,
    )

    StudentDetailResult.NotFound -> StudentDetailUiState.Unavailable(StudentDetailProblem.NOT_FOUND)

    StudentDetailResult.NoWorkspace, StudentDetailResult.AppNotAllowed, StudentDetailResult.Forbidden ->
        StudentDetailUiState.Unavailable(StudentDetailProblem.NOT_ALLOWED)

    StudentDetailResult.SignedOut -> StudentDetailUiState.Unavailable(StudentDetailProblem.SIGNED_OUT)
}
