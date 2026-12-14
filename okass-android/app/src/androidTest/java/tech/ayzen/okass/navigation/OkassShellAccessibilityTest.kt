package tech.ayzen.okass.navigation

import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertTouchHeightIsAtLeast
import androidx.compose.ui.test.assertTouchWidthIsAtLeast
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassTheme

/** Accessibility of the owner shell at the three layouts: every destination is named, selectable and large enough. */
@RunWith(AndroidJUnit4::class)
class OkassShellAccessibilityTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Composable
    private fun Shell(width: Int) {
        DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(width.dp, 640.dp))) {
            OkassTheme {
                val navController = rememberNavController()
                val entry by navController.currentBackStackEntryAsState()
                OkassShell(TopDestination.fromRoute(entry?.destination?.route), navController::selectTab) {
                    NavHost(navController, startDestination = TopDestination.HOME.route) {
                        composable(TopDestination.HOME.route) { Text("home screen") }
                        composable(TopDestination.ACCOUNT.route) { Text("account screen") }
                    }
                }
            }
        }
    }

    private fun destination(label: Int) = compose.onNode(hasText(compose.activity.getString(label)) and hasClickAction())

    private fun checkDestinations() {
        destination(R.string.nav_home).assertIsSelected().assertTouchHeightIsAtLeast(48.dp).assertTouchWidthIsAtLeast(48.dp)
        destination(R.string.nav_students).assertIsNotSelected().assertTouchHeightIsAtLeast(48.dp).assertTouchWidthIsAtLeast(48.dp)
        destination(R.string.nav_account).assertIsNotSelected().assertTouchHeightIsAtLeast(48.dp).assertTouchWidthIsAtLeast(48.dp)
    }

    @Test
    fun bottomBarDestinationsAreNamedSelectableAndLargeEnough() {
        compose.setContent { Shell(360) }
        checkDestinations()
        // Bottom bar items are tabs for screen readers.
        destination(R.string.nav_account).assert(SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Tab))
    }

    @Test
    fun railDestinationsAreNamedSelectableAndLargeEnough() {
        compose.setContent { Shell(700) }
        checkDestinations()
    }

    @Test
    fun drawerDestinationsAreNamedSelectableAndLargeEnough() {
        compose.setContent { Shell(1000) }
        checkDestinations()
    }

    @Test
    fun topBarNamesTheCurrentScreen() {
        compose.setContent { Shell(360) }
        // "Home" appears in the top bar and in the bar item; both are text, so a screen reader hears the screen's name.
        compose.onNode(hasText(compose.activity.getString(R.string.nav_home)) and !hasClickAction()).assertExists()
        compose.onNodeWithText("home screen").assertExists()
    }

    @Test
    fun navigationIconsAreDecorative() {
        compose.setContent { Shell(360) }
        // The label already names each destination, so its icon must not add a second spoken name.
        val noDescription = SemanticsMatcher.keyNotDefined(SemanticsProperties.ContentDescription)
        destination(R.string.nav_home).assert(noDescription)
        destination(R.string.nav_students).assert(noDescription)
        destination(R.string.nav_account).assert(noDescription)
    }
}
