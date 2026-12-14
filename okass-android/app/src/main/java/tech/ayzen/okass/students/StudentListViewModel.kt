package tech.ayzen.okass.students

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.students.StudentListResult
import tech.ayzen.okass.core.workspace.students.StudentPage
import tech.ayzen.okass.core.workspace.students.StudentQuery
import tech.ayzen.okass.core.workspace.students.StudentRepository
import tech.ayzen.okass.core.workspace.students.StudentRow
import tech.ayzen.okass.core.workspace.students.StudentScope
import tech.ayzen.okass.session.SessionHolder
import tech.ayzen.okass.workspace.WorkspaceExecutors
import javax.inject.Inject

/** Why the list cannot be shown. The screen chooses the words; none of these carries a server message. */
enum class StudentsProblem {
    /** No answer from the server. Trying again can help. */
    NETWORK,

    /** The server answered with an error or something this app cannot read. Trying again can help. */
    SERVER,

    /** Another client, no workspace or no permission. Trying again will not help. */
    NOT_ALLOWED,

    /** The session ended. The session state moves the app to sign-in. */
    SIGNED_OUT,
}

val StudentsProblem.canRetry: Boolean
    get() = this == StudentsProblem.NETWORK || this == StudentsProblem.SERVER

sealed interface StudentListUiState {
    data object Loading : StudentListUiState

    /**
     * What the server returned for the search and filter on screen. [total] is the server's count of all matches;
     * [students] holds only the pages loaded so far. [canLoadMore] is false once everything is loaded or [capped].
     * [capped] means more exist but the app stops at [StudentListViewModel.MAX_LOADED] rows and asks the owner to narrow
     * the search instead.
     */
    data class Loaded(
        val students: List<StudentRow>,
        val total: Long,
        val canLoadMore: Boolean,
        val capped: Boolean,
    ) : StudentListUiState

    data class Unavailable(val problem: StudentsProblem) : StudentListUiState
}

/**
 * Loads the student list one bounded page at a time and keeps it in memory only. It holds student names, so it is dropped
 * when the session ends and an answer that arrives afterwards is ignored. The list on screen always belongs to
 * [appliedSearch] and [scope]; text the owner is still typing in [searchText] is sent only when they press search, so a
 * request is never sent per keystroke and half-typed phone numbers never leave the phone.
 */
@HiltViewModel
class StudentListViewModel @Inject constructor(
    private val repository: StudentRepository,
    private val session: SessionHolder,
    private val executors: WorkspaceExecutors,
) : ViewModel() {
    var state: StudentListUiState by mutableStateOf(StudentListUiState.Loading)
        private set

    /** The text in the search box. It may be ahead of the list on screen. */
    var searchText: String by mutableStateOf("")
        private set

    var scope: StudentScope by mutableStateOf(StudentScope.ENROLLED)
        private set

    /** True while a further page is being fetched. The pages already shown stay visible. */
    var loadingMore: Boolean by mutableStateOf(false)
        private set

    /** Set when a further page failed and the earlier pages are still shown. Cleared by the next attempt. */
    var loadMoreProblem: StudentsProblem? by mutableStateOf(null)
        private set

    /** The search the list on screen belongs to. Empty for the full list. */
    var appliedSearch: String by mutableStateOf("")
        private set

    private var nextOffset = 0
    private var generation = 0
    private var requested = false
    private var inFlight = false

    private val observer: (SessionState) -> Unit = { if (it != SessionState.SignedIn) reset() }

    init {
        session.observe(observer)
    }

    /** Loads the first page once per session. Safe to call again after the screen is recreated. */
    fun start() {
        if (!requested) loadFirst()
    }

    fun onSearchTextChange(text: String) {
        searchText = text.take(StudentQuery.MAX_SEARCH_LENGTH)
        // Emptying the box (the clear button) goes back to the full list at once.
        if (searchText.isBlank() && appliedSearch.isNotEmpty()) submitSearch()
    }

    /** Sends the typed search. Ignored when it is what is already shown and nothing failed. */
    fun submitSearch() {
        val wanted = searchText.trim()
        if (wanted == appliedSearch && state !is StudentListUiState.Unavailable) return
        appliedSearch = wanted
        loadFirst()
    }

    fun selectScope(selected: StudentScope) {
        if (selected == scope) return
        scope = selected
        loadFirst()
    }

    /** Tries the first page again after a failure. Ignored while a request is running. */
    fun retry() {
        if (!inFlight) loadFirst()
    }

    /** Fetches the next page. Ignored while a request is running, when everything is loaded, and at the cap. */
    fun loadMore() {
        val shown = state as? StudentListUiState.Loaded ?: return
        if (!shown.canLoadMore || inFlight || loadingMore) return
        loadingMore = true
        loadMoreProblem = null
        val started = generation
        val query = query(nextOffset)
        executors.io.execute {
            val result = fetch(query)
            executors.main.execute {
                if (started == generation) {
                    loadingMore = false
                    appendPage(result, shown)
                }
            }
        }
    }

    private fun loadFirst() {
        requested = true
        inFlight = true
        loadingMore = false
        loadMoreProblem = null
        state = StudentListUiState.Loading
        val started = ++generation
        val query = query(0)
        executors.io.execute {
            val result = fetch(query)
            executors.main.execute {
                if (started == generation) {
                    inFlight = false
                    showFirst(result)
                }
            }
        }
    }

    private fun query(offset: Int) = StudentQuery(search = appliedSearch, scope = scope, offset = offset)

    private fun fetch(query: StudentQuery): StudentListResult = try {
        repository.list(query)
    } catch (_: Exception) {
        StudentListResult.Unreachable(UnreachableCause.SERVER)
    }

    private fun showFirst(result: StudentListResult) {
        if (result is StudentListResult.Loaded) {
            nextOffset = result.page.nextOffset
            state = loaded(result.page.students, result.page)
        } else {
            state = StudentListUiState.Unavailable(result.problem())
        }
    }

    private fun appendPage(result: StudentListResult, shown: StudentListUiState.Loaded) {
        if (result is StudentListResult.Loaded) {
            nextOffset = result.page.nextOffset
            // A student enrolled or renamed between two requests can move across a page edge. Each person is listed once.
            val known = shown.students.mapTo(HashSet()) { it.id }
            val added = result.page.students.filter { known.add(it.id) }
            state = loaded(shown.students + added, result.page)
        } else {
            val problem = result.problem()
            if (problem.canRetry) {
                loadMoreProblem = problem
            } else {
                // Access was lost: the names from before are no longer the owner's to see.
                state = StudentListUiState.Unavailable(problem)
            }
        }
    }

    private fun loaded(students: List<StudentRow>, page: StudentPage): StudentListUiState.Loaded {
        val more = page.hasMore
        val capped = more && students.size >= MAX_LOADED
        return StudentListUiState.Loaded(students, page.total, canLoadMore = more && !capped, capped = capped)
    }

    private fun reset() {
        generation++
        requested = false
        inFlight = false
        loadingMore = false
        loadMoreProblem = null
        appliedSearch = ""
        nextOffset = 0
        searchText = ""
        scope = StudentScope.ENROLLED
        state = StudentListUiState.Loading
    }

    override fun onCleared() {
        session.stopObserving(observer)
    }

    companion object {
        /** The most rows kept in memory. Beyond this the owner narrows the search. */
        const val MAX_LOADED = 300
    }
}

internal fun StudentListResult.problem(): StudentsProblem = when (this) {
    is StudentListResult.Unreachable ->
        if (cause == UnreachableCause.NETWORK) StudentsProblem.NETWORK else StudentsProblem.SERVER

    StudentListResult.NoWorkspace, StudentListResult.AppNotAllowed, StudentListResult.Forbidden -> StudentsProblem.NOT_ALLOWED

    StudentListResult.SignedOut -> StudentsProblem.SIGNED_OUT

    // Not a problem; callers handle Loaded before asking.
    is StudentListResult.Loaded -> StudentsProblem.SERVER
}
