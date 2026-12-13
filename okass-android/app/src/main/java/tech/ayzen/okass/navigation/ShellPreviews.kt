package tech.ayzen.okass.navigation

import android.content.res.Configuration
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme

/** The three layouts, so the bottom bar, rail and drawer are checked by eye in Android Studio. Sample text only. */
@Preview(name = "Phone, bottom bar", widthDp = 360, heightDp = 640, showBackground = true)
@Preview(name = "Phone, dark", widthDp = 360, heightDp = 640, showBackground = true, uiMode = Configuration.UI_MODE_NIGHT_YES)
@Preview(name = "Tablet, rail", widthDp = 700, heightDp = 640, showBackground = true)
@Preview(name = "Large, drawer", widthDp = 1000, heightDp = 640, showBackground = true)
private annotation class ShellPreview

@ShellPreview
@Composable
private fun ShellHomePreview() {
    OkassTheme {
        OkassShell(selected = TopDestination.HOME, onSelect = {}) { Text("Sample home content") }
    }
}

@ShellPreview
@Composable
private fun ShellAccountPreview() {
    OkassTheme {
        OkassShell(selected = TopDestination.ACCOUNT, onSelect = {}) { Text("Sample account content") }
    }
}

/** No destination selected (signing in, refusals): only the top bar. */
@Preview(name = "No navigation", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun ShellWithoutNavigationPreview() {
    OkassTheme {
        OkassShell(selected = null, onSelect = {}) { Text("Sample status screen") }
    }
}
