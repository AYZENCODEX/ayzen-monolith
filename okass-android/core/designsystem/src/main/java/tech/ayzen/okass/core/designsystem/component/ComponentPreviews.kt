package tech.ayzen.okass.core.designsystem.component

import android.content.res.Configuration
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.OkassTheme
import java.time.LocalDate

/** Light and dark. Every value here is sample text for Android Studio only. */
@Preview(name = "Light", showBackground = true, widthDp = 360)
@Preview(name = "Dark", showBackground = true, widthDp = 360, uiMode = Configuration.UI_MODE_NIGHT_YES)
private annotation class ComponentPreview

@Composable
private fun Frame(content: @Composable () -> Unit) {
    OkassTheme {
        Surface {
            Column(Modifier.padding(OkassDesign.spacing.lg), verticalArrangement = Arrangement.spacedBy(OkassDesign.spacing.sm)) {
                content()
            }
        }
    }
}

@ComponentPreview
@Composable
private fun CardPreview() = Frame {
    OkassCard { Text("Sample card") }
    OkassCard(onClick = {}) { Text("Sample clickable card") }
}

@ComponentPreview
@Composable
private fun MetricTilePreview() = Frame {
    MetricTile(label = "Sample metric", value = "123", supporting = "Sample note")
    MetricTile(label = "Value not sent", value = null)
}

@ComponentPreview
@Composable
private fun ListRowPreview() = Frame {
    ListRow(title = "Sample row", supporting = "Second line", onClick = {}, trailing = { Text("Due") })
    ListRow(title = "A much longer sample title that has to wrap onto a second line on a narrow phone")
}

@ComponentPreview
@Composable
private fun FilterChipRowPreview() = Frame {
    FilterChipRow(options = listOf("All", "Active", "Archived"), isSelected = { it == "Active" }, label = { it }, onClick = {})
}

@ComponentPreview
@Composable
private fun SearchFieldPreview() = Frame {
    SearchField(query = "", onQueryChange = {}, label = "Search")
    SearchField(query = "Sample", onQueryChange = {}, label = "Search")
}

@ComponentPreview
@Composable
private fun ConfirmationDialogPreview() = Frame {
    ConfirmationDialog(title = "Sample action?", message = "What will change.", confirmLabel = "Confirm", onConfirm = {}, onDismiss = {})
}

@ComponentPreview
@Composable
private fun ConfirmationDialogBusyPreview() = Frame {
    ConfirmationDialog(
        title = "Sample action?",
        message = "What will change.",
        confirmLabel = "Confirm",
        onConfirm = {},
        onDismiss = {},
        busy = true,
    )
}

private val sampleRange = DateRange(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 1, 31))

@ComponentPreview
@Composable
private fun DateRangeSelectorPreview() = Frame {
    DateRangeSelector(range = null, onRangeChange = {})
    DateRangeSelector(range = sampleRange, onRangeChange = {})
}

@ComponentPreview
@Composable
private fun DateRangeDialogPreview() = Frame { DateRangeDialog(initial = sampleRange, onApply = {}, onDismiss = {}) }
