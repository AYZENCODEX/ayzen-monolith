package tech.ayzen.okass.core.designsystem.state

import androidx.compose.material3.Text
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.designsystem.assertTouchHeightIsAtLeast

/** Loading, error, empty and offline states: announced to screen readers, retry only when it can help. */
@RunWith(AndroidJUnit4::class)
class StateSemanticsTest {
    @get:Rule
    val compose = createComposeRule()

    private val polite = SemanticsMatcher.expectValue(SemanticsProperties.LiveRegion, LiveRegionMode.Polite)

    @Test
    fun loadingStateIsAnnouncedPolitely() {
        compose.setContent { OkassTheme { LoadingState() } }
        compose.onNode(hasText("Loading…") and polite).assertExists()
    }

    @Test
    fun errorStateIsAnnouncedAndRetryRunsOnce() {
        var retries = 0
        compose.setContent {
            OkassTheme { ErrorState(title = "Can’t reach OKASS", message = "Check your connection.", onRetry = { retries++ }) }
        }
        compose.onNode(hasText("Can’t reach OKASS") and hasText("Check your connection.") and polite).assertExists()
        compose.onNodeWithText("Try again").assertHasClickAction().assertTouchHeightIsAtLeast(48.dp).performClick()
        assertEquals(1, retries)
    }

    @Test
    fun errorStateWithoutRetryOffersNoButton() {
        compose.setContent { OkassTheme { ErrorState(title = "Owners only", message = "Sign in with an owner account.") } }
        compose.onNodeWithText("Try again").assertDoesNotExist()
        compose.onNodeWithText("Trying again…").assertDoesNotExist()
    }

    @Test
    fun retryButtonIsDisabledWhileRetrying() {
        compose.setContent { OkassTheme { ErrorState(title = "Failed", message = "Try later.", onRetry = {}, retrying = true) } }
        compose.onNodeWithText("Try again").assertDoesNotExist()
        compose.onNodeWithText("Trying again…").assertIsNotEnabled()
    }

    @Test
    fun retryButtonIsEnabledWhenIdle() {
        compose.setContent { OkassTheme { RetryButton(onClick = {}) } }
        compose.onNodeWithText("Try again").assertIsEnabled().assertTouchHeightIsAtLeast(48.dp)
    }

    @Test
    fun emptyStateIsNotAnErrorAndOffersNoRetry() {
        compose.setContent { OkassTheme { EmptyState(title = "No students yet", message = "Students appear here once added.") } }
        compose.onNodeWithText("No students yet").assertExists()
        compose.onNodeWithText("Try again").assertDoesNotExist()
    }

    @Test
    fun emptyStateShowsItsActionWhenGiven() {
        compose.setContent {
            OkassTheme { EmptyState(title = "No students yet", message = "Nothing to show.", action = { Text("Add a student") }) }
        }
        compose.onNodeWithText("Add a student").assertExists()
    }

    @Test
    fun offlineBannerIsAnnouncedAndDoesNotReplaceContent() {
        compose.setContent {
            OkassTheme {
                OfflineBanner()
                Text("cached content")
            }
        }
        compose.onNode(hasText("No connection. Check your network and try again.") and polite).assertExists()
        compose.onNodeWithText("cached content").assertExists()
        compose.onNodeWithText("Try again").assertDoesNotExist()
    }

    @Test
    fun offlineBannerRetryIsDisabledWhileRetrying() {
        compose.setContent { OkassTheme { OfflineBanner(onRetry = {}, retrying = true) } }
        compose.onNodeWithText("Trying again…").assertIsNotEnabled().assertTouchHeightIsAtLeast(48.dp)
    }

    @Test
    fun offlineBannerRetryRunsWhenOffered() {
        var retries = 0
        compose.setContent { OkassTheme { OfflineBanner(onRetry = { retries++ }) } }
        compose.onNodeWithText("Try again").assertTouchHeightIsAtLeast(48.dp).performClick()
        assertEquals(1, retries)
    }
}
