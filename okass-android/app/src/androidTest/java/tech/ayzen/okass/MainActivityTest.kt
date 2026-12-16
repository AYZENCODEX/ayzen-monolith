package tech.ayzen.okass

import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class MainActivityTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    @Test
    fun launchShowsSignInScreen() {
        // The saved session is read on a background thread first, so the sign-in screen appears a moment after launch.
        compose.waitUntil(timeoutMillis = 10_000) {
            compose.onAllNodesWithText(compose.activity.getString(R.string.signin_title)).fetchSemanticsNodes().isNotEmpty()
        }
        compose.onNodeWithText(compose.activity.getString(R.string.signin_title)).assertIsDisplayed()
        compose.onNodeWithText(compose.activity.getString(R.string.signin_button)).assertIsDisplayed().assertIsEnabled()
    }
}
