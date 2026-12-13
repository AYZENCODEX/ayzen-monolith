package tech.ayzen.okass.core.designsystem.state

import android.content.res.Configuration
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme

/** Light and dark, so both palettes are checked by eye in Android Studio. */
@Preview(name = "Light", showBackground = true, widthDp = 360)
@Preview(name = "Dark", showBackground = true, widthDp = 360, uiMode = Configuration.UI_MODE_NIGHT_YES)
private annotation class OkassPreviews

@Composable
private fun PreviewFrame(content: @Composable () -> Unit) {
    OkassTheme { Surface { Column { content() } } }
}

@OkassPreviews
@Composable
private fun LoadingPreview() = PreviewFrame { LoadingState() }

@OkassPreviews
@Composable
private fun ErrorWithRetryPreview() = PreviewFrame {
    ErrorState(title = "Can’t reach OKASS", message = "Check your connection, then try again.", onRetry = {})
}

@OkassPreviews
@Composable
private fun ErrorRetryingPreview() = PreviewFrame {
    ErrorState(title = "OKASS has a problem", message = "The server could not answer this request.", onRetry = {}, retrying = true)
}

@OkassPreviews
@Composable
private fun ErrorWithoutRetryPreview() = PreviewFrame {
    ErrorState(title = "Owners only", message = "This app is for the institute owner.")
}

@OkassPreviews
@Composable
private fun EmptyPreview() = PreviewFrame { EmptyState(title = "Nothing here yet", message = "Records will appear here once they exist.") }

@OkassPreviews
@Composable
private fun EmptyWithActionPreview() = PreviewFrame {
    EmptyState(title = "No results", message = "Try a different filter.", action = {
        OutlinedButton(onClick = {}) { Text("Clear filter") }
    })
}

@OkassPreviews
@Composable
private fun OfflineBannerPreview() = PreviewFrame { OfflineBanner(onRetry = {}) }

@OkassPreviews
@Composable
private fun OfflineBannerWithoutRetryPreview() = PreviewFrame { OfflineBanner() }
