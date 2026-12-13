package tech.ayzen.okass.navigation

import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.test.DeviceConfigurationOverride
import androidx.compose.ui.test.ForcedSize
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasClickAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.v2.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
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

@RunWith(AndroidJUnit4::class)
class OkassShellTest {
    @get:Rule
    val compose = createAndroidComposeRule<ComponentActivity>()

    @Composable
    private fun Shell(width: Int) {
        DeviceConfigurationOverride(DeviceConfigurationOverride.ForcedSize(DpSize(width.dp, 640.dp))) {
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

    private fun tab(label: Int) = compose.onNode(hasText(compose.activity.getString(label)) and hasClickAction())

    @Test
    fun narrowWindowUsesBottomBar() {
        compose.setContent { Shell(360) }
        compose.onNodeWithTag(BOTTOM_BAR_TAG).assertExists()
        compose.onNodeWithTag(RAIL_TAG).assertDoesNotExist()
    }

    @Test
    fun mediumWindowUsesRail() {
        compose.setContent { Shell(700) }
        compose.onNodeWithTag(RAIL_TAG).assertExists()
        compose.onNodeWithTag(BOTTOM_BAR_TAG).assertDoesNotExist()
    }

    @Test
    fun wideWindowUsesDrawer() {
        compose.setContent { Shell(1000) }
        compose.onNodeWithTag(DRAWER_TAG).assertExists()
        compose.onNodeWithTag(BOTTOM_BAR_TAG).assertDoesNotExist()
    }

    @Test
    fun backFromATabReturnsHome() {
        compose.setContent { Shell(360) }
        tab(R.string.nav_account).performClick()
        compose.onNodeWithText("account screen").assertExists()
        compose.runOnUiThread { compose.activity.onBackPressedDispatcher.onBackPressed() }
        compose.onNodeWithText("home screen").assertExists()
    }

    @Test
    fun selectedTabSurvivesRecreation() {
        val restoration = StateRestorationTester(compose)
        restoration.setContent { Shell(360) }
        tab(R.string.nav_account).performClick()
        restoration.emulateSavedInstanceStateRestore()
        compose.onNodeWithText("account screen").assertExists()
        tab(R.string.nav_account).assertIsSelected()
    }
}
