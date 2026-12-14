package tech.ayzen.okass.students

import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.assertTouchHeightIsAtLeast
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.students.StudentBatch
import tech.ayzen.okass.core.workspace.students.StudentRow
import tech.ayzen.okass.core.workspace.students.StudentScope

/** Sample people, test only. Each test changes only what it is about. */
private fun student(
    id: Long = 1,
    name: String = "Sample One",
    nickname: String? = null,
    school: String? = null,
    batches: List<StudentBatch> = emptyList(),
    due: Long? = null,
    overdue: Long? = null,
) = StudentRow(id, name, nickname, school, batches, due, overdue)

private fun loaded(
    vararg students: StudentRow,
    total: Long = students.size.toLong(),
    canLoadMore: Boolean = false,
    capped: Boolean = false,
) = StudentListUiState.Loaded(students.toList(), total, canLoadMore, capped)

@RunWith(AndroidJUnit4::class)
class StudentListScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(state: StudentListUiState, controls: StudentListControls = StudentListControls()) {
        compose.setContent { OkassTheme { StudentListScreen(state, controls) } }
    }

    @Test
    fun aRowShowsTheNameNicknameBatchesAndSchool() {
        val batches = listOf(StudentBatch(1, 1, "Batch A"), StudentBatch(2, 2, "Batch B"))
        show(loaded(student(nickname = "S1", school = "Sample School", batches = batches)))
        compose.onNodeWithText("Sample One (S1)").assertExists()
        compose.onNodeWithText("Batch A, Batch B \u00B7 Sample School").assertExists()
    }

    @Test
    fun tappingARowOpensThatStudent() {
        var opened = 0L
        show(loaded(student(id = 42)), StudentListControls(onOpenStudent = { opened = it }))
        compose.onNodeWithText("Sample One").assertHasClickAction().performClick()
        assertEquals(42L, opened)
    }

    @Test
    fun aStudentWithoutABatchSaysSo() {
        show(loaded(student()))
        compose.onNodeWithText("No active batch").assertExists()
    }

    @Test
    fun duesAreShownAndSpokenAsTaka() {
        show(loaded(student(due = 2_500, overdue = 1_000)))
        compose.onNodeWithContentDescription("2,500 taka due. 1,000 taka overdue").assertExists()
    }

    @Test
    fun nothingIsShownForAMissingOrZeroAmount() {
        show(loaded(student(id = 1, due = null), student(id = 2, name = "Sample Two", due = 0, overdue = 0)))
        compose.onAllNodesWithContentDescription("due", substring = true).assertCountEquals(0)
        compose.onAllNodesWithText("due", substring = true).assertCountEquals(0)
    }

    @Test
    fun theFooterSaysHowManyAreShownAndOffersMore() {
        var asked = 0
        show(loaded(student(), total = 120, canLoadMore = true), StudentListControls(onLoadMore = { asked++ }))
        compose.onNodeWithText("Showing 1 of 120").assertExists()
        compose.onNodeWithText("Show more").assertHasClickAction().assertTouchHeightIsAtLeast(48.dp).performClick()
        assertEquals(1, asked)
    }

    @Test
    fun theButtonIsDisabledWhileMoreIsLoading() {
        show(loaded(student(), total = 120, canLoadMore = true), StudentListControls(loadingMore = true))
        compose.onNodeWithText("Loading…").assertIsNotEnabled()
    }

    @Test
    fun whenEverythingIsLoadedThereIsACountAndNoButton() {
        show(loaded(student(id = 1), student(id = 2, name = "Sample Two"), student(id = 3, name = "Sample Three")))
        compose.onNodeWithText("3 students").assertExists()
        compose.onAllNodesWithText("Show more").assertCountEquals(0)
    }

    @Test
    fun oneStudentIsSingular() {
        show(loaded(student()))
        compose.onNodeWithText("1 student").assertExists()
    }

    @Test
    fun atTheCapTheOwnerIsToldToNarrowTheSearch() {
        show(loaded(student(), total = 900, capped = true))
        compose.onNodeWithText("Showing the first 1. Search to narrow the list.").assertExists()
        compose.onAllNodesWithText("Show more").assertCountEquals(0)
    }

    @Test
    fun aFailedFurtherPageKeepsTheListAndOffersATryAgain() {
        var asked = 0
        show(
            loaded(student(), total = 120, canLoadMore = true),
            StudentListControls(loadMoreProblem = StudentsProblem.NETWORK, onLoadMore = { asked++ }),
        )
        compose.onNodeWithText("Sample One").assertExists()
        compose.onNodeWithText("Could not load more: no connection.").assertExists()
        compose.onNodeWithText("Try again").performClick()
        assertEquals(1, asked)
        compose.onAllNodesWithText("Show more").assertCountEquals(0)
    }

    @Test
    fun anEmptyListSaysSoWithoutBeingAnError() {
        show(loaded())
        compose.onNodeWithText("No students").assertExists()
        compose.onAllNodesWithText("Try again").assertCountEquals(0)
    }

    @Test
    fun anEmptySearchSaysThereIsNoMatch() {
        show(loaded(), StudentListControls(searching = true))
        compose.onNodeWithText("No match").assertExists()
    }

    @Test
    fun loadingShowsTheLoadingMessage() {
        show(StudentListUiState.Loading)
        compose.onNodeWithText("Loading students…").assertExists()
    }

    @Test
    fun failuresThatCanBeRetriedOfferIt() {
        var retries = 0
        show(StudentListUiState.Unavailable(StudentsProblem.NETWORK), StudentListControls(onRetry = { retries++ }))
        compose.onNodeWithText("Try again").assertHasClickAction().performClick()
        assertEquals(1, retries)
    }

    @Test
    fun aRefusalOffersNoRetry() {
        show(StudentListUiState.Unavailable(StudentsProblem.NOT_ALLOWED))
        compose.onNodeWithText("Students not available").assertExists()
        compose.onAllNodesWithText("Try again").assertCountEquals(0)
    }

    @Test
    fun typingReachesTheHandlerAndTheBoxIsLabelled() {
        var typed = ""
        show(loaded(student()), StudentListControls(onSearchTextChange = { typed = it }))
        compose.onNode(hasSetTextAction()).assertIsEnabled().performTextInput("ab")
        assertEquals("ab", typed)
    }

    @Test
    fun theFilterShowsAndChangesTheSelection() {
        var chosen: StudentScope? = null
        show(loaded(student()), StudentListControls(scope = StudentScope.ENROLLED, onScopeSelected = { chosen = it }))
        compose.onNodeWithText("Enrolled").assertIsSelected()
        compose.onNodeWithText("All students").assertIsNotSelected().performClick()
        assertEquals(StudentScope.ALL, chosen)
    }
}
