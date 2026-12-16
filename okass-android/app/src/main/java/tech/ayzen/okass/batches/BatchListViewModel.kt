package tech.ayzen.okass.batches

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.batches.BatchList
import tech.ayzen.okass.core.workspace.batches.BatchRepository
import tech.ayzen.okass.core.workspace.batches.BatchResult
import tech.ayzen.okass.core.workspace.batches.BatchStatus
import tech.ayzen.okass.core.workspace.batches.BatchSummary
import tech.ayzen.okass.session.SessionHolder
import tech.ayzen.okass.students.StudentsProblem
import tech.ayzen.okass.workspace.WorkspaceExecutors
import javax.inject.Inject

/** Which batches are shown. The server sends all of them in one answer, so the filter is applied here, on each batch's own status. */
enum class BatchFilter { ACTIVE, ARCHIVED, ALL }

/** How the shown batches are ordered. Only server-sent fields are compared; nothing is calculated. */
enum class BatchSort { NAME, STUDENTS, DUE }

sealed interface BatchListUiState {
    data object Loading : BatchListUiState

    /** The bounded list as the server sent it. What is shown is [visibleBatches] of it. */
    data class Loaded(val list: BatchList) : BatchListUiState

    data class Unavailable(val problem: StudentsProblem) : BatchListUiState
}

/**
 * The batches shown for [filter], in [sort] order. A batch whose status the server did not send (or sent as something
 * this app does not know) is shown only under [BatchFilter.ALL]: it is not guessed active or archived. A missing figure
 * sorts last. Ties fall back to the name (ignoring case), then the id, which is also the server's own order.
 */
fun visibleBatches(rows: List<BatchSummary>, filter: BatchFilter, sort: BatchSort): List<BatchSummary> {
    val shown = rows.filter {
        when (filter) {
            BatchFilter.ACTIVE -> it.status == BatchStatus.ACTIVE
            BatchFilter.ARCHIVED -> it.status == BatchStatus.ARCHIVED
            BatchFilter.ALL -> true
        }
    }
    val byName = compareBy<BatchSummary>({ it.name.lowercase() }, { it.id })
    val ordering = when (sort) {
        BatchSort.NAME -> byName
        BatchSort.STUDENTS -> compareByDescending<BatchSummary, Long?>(nullsFirst()) { it.studentCount }.then(byName)
        BatchSort.DUE -> compareByDescending<BatchSummary, Long?>(nullsFirst()) { it.dueBdt }.then(byName)
    }
    return shown.sortedWith(ordering)
}

/**
 * The owner's batch list. Held in memory only and dropped when the session ends; an answer that arrives afterwards is
 * ignored. Filter and sort change what is shown without a new request. A failed refresh keeps the earlier list with a
 * notice; lost access drops it. No automatic retry, and a second tap while a request runs is ignored.
 */
@HiltViewModel
class BatchListViewModel @Inject constructor(
    private val repository: BatchRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: BatchListUiState by mutableStateOf(BatchListUiState.Loading)
        private set

    var filter: BatchFilter by mutableStateOf(BatchFilter.ACTIVE)
        private set

    var sort: BatchSort by mutableStateOf(BatchSort.NAME)
        private set

    /** True while the list is being asked for again. The earlier list stays visible. */
    var refreshing: Boolean by mutableStateOf(false)
        private set

    /** Set when a refresh failed and the earlier list is still shown. Cleared by the next attempt. */
    var notice: StudentsProblem? by mutableStateOf(null)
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

    fun selectFilter(next: BatchFilter) {
        filter = next
    }

    fun selectSort(next: BatchSort) {
        sort = next
    }

    /** Asks the server again. Ignored while a request is running. */
    fun reload() {
        if (!inFlight) load()
    }

    private fun load() {
        requested = true
        inFlight = true
        notice = null
        val earlier = state as? BatchListUiState.Loaded
        refreshing = earlier != null
        if (earlier == null) state = BatchListUiState.Loading
        val started = ++generation
        executors.io.execute {
            val result = try {
                repository.list()
            } catch (_: Exception) {
                BatchResult.Unreachable(UnreachableCause.SERVER)
            }
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    refreshing = false
                    apply(result, earlier)
                }
            }
        }
    }

    private fun apply(result: BatchResult<BatchList>, earlier: BatchListUiState.Loaded?) {
        if (result is BatchResult.Loaded) {
            state = BatchListUiState.Loaded(result.value)
            return
        }
        val problem = result.problem()
        if (earlier != null && problem.retryable) {
            // A passing problem must not wipe a list the owner is reading. It stays, with a notice.
            notice = problem
        } else {
            state = BatchListUiState.Unavailable(problem)
        }
    }

    private fun reset() {
        generation++
        requested = false
        inFlight = false
        refreshing = false
        notice = null
        filter = BatchFilter.ACTIVE
        sort = BatchSort.NAME
        state = BatchListUiState.Loading
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }
}

private val StudentsProblem.retryable: Boolean
    get() = this == StudentsProblem.NETWORK || this == StudentsProblem.SERVER

internal fun BatchResult<*>.problem(): StudentsProblem = when (this) {
    is BatchResult.Unreachable -> if (cause == UnreachableCause.NETWORK) StudentsProblem.NETWORK else StudentsProblem.SERVER

    // A list has no id, so "not found" here would be a server fault.
    BatchResult.NotFound -> StudentsProblem.SERVER

    BatchResult.NoWorkspace, BatchResult.AppNotAllowed, BatchResult.Forbidden -> StudentsProblem.NOT_ALLOWED

    BatchResult.SignedOut -> StudentsProblem.SIGNED_OUT

    is BatchResult.Loaded -> error("A loaded answer is not a problem")
}
