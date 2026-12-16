package tech.ayzen.okass.navigation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.width
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.PermanentDrawerSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import tech.ayzen.okass.R

const val BOTTOM_BAR_TAG = "shell_bottom_bar"
const val RAIL_TAG = "shell_rail"
const val DRAWER_TAG = "shell_drawer"

@get:StringRes
private val TopDestination.label: Int
    get() = when (this) {
        TopDestination.HOME -> R.string.nav_home
        TopDestination.STUDENTS -> R.string.nav_students
        TopDestination.BATCHES -> R.string.nav_batches
        TopDestination.GUARDIANS -> R.string.nav_guardians
        TopDestination.ACCOUNT -> R.string.nav_account
    }

@get:DrawableRes
private val TopDestination.icon: Int
    get() = when (this) {
        TopDestination.HOME -> R.drawable.ic_nav_home
        TopDestination.STUDENTS -> R.drawable.ic_nav_students
        TopDestination.BATCHES -> R.drawable.ic_nav_batches
        TopDestination.GUARDIANS -> R.drawable.ic_nav_guardians
        TopDestination.ACCOUNT -> R.drawable.ic_nav_account
    }

/**
 * Switches tabs without piling them up: Back from any tab returns to Home, Back from Home leaves the app, and each
 * tab gets its saved state back when it is opened again.
 */
fun NavController.selectTab(destination: TopDestination) {
    navigate(destination.route) {
        popUpTo(TopDestination.HOME.route) { saveState = true }
        launchSingleTop = true
        restoreState = true
    }
}

/**
 * Top bar plus the navigation that fits the window width. With [selected] null (signing in, refusals, sub-screens)
 * only the top bar is shown. [content] stays at the same place in the tree in every layout, so resizing or showing
 * the navigation does not reset the screen.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OkassShell(
    selected: TopDestination?,
    onSelect: (TopDestination) -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit,
) {
    BoxWithConstraints(modifier.fillMaxSize()) {
        val layout = navLayoutFor(maxWidth.value)
        Scaffold(
            // safeDrawing also keeps content clear of a display cutout in landscape.
            contentWindowInsets = WindowInsets.safeDrawing,
            topBar = {
                TopAppBar(title = { Text(stringResource(selected?.label ?: R.string.brand_name)) })
            },
            bottomBar = {
                if (selected != null && layout == NavLayout.BOTTOM_BAR) BottomBar(selected, onSelect)
            },
        ) { padding ->
            Row(Modifier.fillMaxSize().padding(padding).consumeWindowInsets(padding)) {
                if (selected != null && layout == NavLayout.RAIL) Rail(selected, onSelect)
                if (selected != null && layout == NavLayout.DRAWER) Drawer(selected, onSelect)
                Box(Modifier.weight(1f)) { content() }
            }
        }
    }
}

@Composable
private fun BottomBar(selected: TopDestination, onSelect: (TopDestination) -> Unit) {
    NavigationBar(Modifier.testTag(BOTTOM_BAR_TAG)) {
        for (destination in TopDestination.entries) {
            NavigationBarItem(
                selected = destination == selected,
                onClick = { onSelect(destination) },
                icon = { DestinationIcon(destination) },
                label = { Text(stringResource(destination.label)) },
            )
        }
    }
}

@Composable
private fun Rail(selected: TopDestination, onSelect: (TopDestination) -> Unit) {
    NavigationRail(Modifier.testTag(RAIL_TAG)) {
        for (destination in TopDestination.entries) {
            NavigationRailItem(
                selected = destination == selected,
                onClick = { onSelect(destination) },
                icon = { DestinationIcon(destination) },
                label = { Text(stringResource(destination.label)) },
            )
        }
    }
}

@Composable
private fun Drawer(selected: TopDestination, onSelect: (TopDestination) -> Unit) {
    PermanentDrawerSheet(Modifier.width(240.dp).testTag(DRAWER_TAG)) {
        for (destination in TopDestination.entries) {
            NavigationDrawerItem(
                label = { Text(stringResource(destination.label)) },
                selected = destination == selected,
                onClick = { onSelect(destination) },
                icon = { DestinationIcon(destination) },
                modifier = Modifier.padding(horizontal = 12.dp),
            )
        }
    }
}

/** Decorative: the label next to it already names the destination. */
@Composable
private fun DestinationIcon(destination: TopDestination) {
    Icon(painterResource(destination.icon), contentDescription = null)
}
