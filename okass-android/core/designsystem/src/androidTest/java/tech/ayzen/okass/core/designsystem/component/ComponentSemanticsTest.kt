package tech.ayzen.okass.core.designsystem.component

import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertHasClickAction
import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.designsystem.assertTouchHeightIsAtLeast
import tech.ayzen.okass.core.designsystem.assertTouchWidthIsAtLeast
import java.time.LocalDate

/** Semantics, touch targets and the "no invented values" rule for the shared components. Sample text is test-only. */
@RunWith(AndroidJUnit4::class)
class ComponentSemanticsTest {
    @get:Rule
    val compose = createComposeRule()

    private val minTarget = 48.dp

    // MetricTile

    @Test
    fun metricTileIsReadAsOneItem() {
        compose.setContent { OkassTheme { MetricTile(label = "Students", value = "42", supporting = "this month") } }
        // One merged node carries the name, the value and the note, so a screen reader reads them together.
        compose.onNode(hasText("Students") and hasText("42") and hasText("this month")).assertExists()
    }

    @Test
    fun metricTileWithNoValueShowsDashAndIsSpokenAsNotAvailable() {
        compose.setContent { OkassTheme { MetricTile(label = "Collected", value = null) } }
        compose.onNodeWithText("—", useUnmergedTree = true).assertExists()
        compose.onNodeWithContentDescription("Not available", useUnmergedTree = true).assertExists()
        // The dash must never be replaced by an invented zero.
        compose.onNodeWithText("0", useUnmergedTree = true).assertDoesNotExist()
    }

    @Test
    fun metricTileCanSpeakItsValueDifferentlyFromHowItIsWritten() {
        compose.setContent { OkassTheme { MetricTile(label = "Dues", value = "৳48,500", valueDescription = "48,500 taka") } }
        compose.onNodeWithContentDescription("48,500 taka", useUnmergedTree = true).assertExists()
        compose.onNodeWithText("৳48,500", useUnmergedTree = true).assertExists()
    }

    @Test
    fun metricTileIsClickableOnlyWhenGivenAnAction() {
        compose.setContent {
            OkassTheme {
                MetricTile(label = "Plain", value = "1")
                MetricTile(label = "Tappable", value = "2", onClick = {})
            }
        }
        compose.onNode(hasText("Plain")).assertHasNoClickAction()
        compose.onNode(hasText("Tappable")).assertHasClickAction().assertTouchHeightIsAtLeast(minTarget)
    }

    // OkassCard

    @Test
    fun clickableCardRunsItsAction() {
        var taps = 0
        compose.setContent { OkassTheme { OkassCard(onClick = { taps++ }) { Text("Open details") } } }
        compose.onNodeWithText("Open details").assertHasClickAction().performClick()
        assertEquals(1, taps)
    }

    // ListRow

    @Test
    fun clickableRowIsAButtonWithAFullSizeTarget() {
        var taps = 0
        compose.setContent { OkassTheme { ListRow(title = "Student name", supporting = "Batch A", onClick = { taps++ }) } }
        compose.onNode(hasText("Student name"))
            .assertHasClickAction()
            .assert(SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Button))
            .assertTouchHeightIsAtLeast(minTarget)
            .performClick()
        assertEquals(1, taps)
    }

    @Test
    fun rowWithoutActionIsReadAsOneItemAndNotClickable() {
        compose.setContent { OkassTheme { ListRow(title = "Student name", supporting = "Batch A", trailing = { Text("Due") }) } }
        compose.onNode(hasText("Student name") and hasText("Batch A") and hasText("Due")).assertExists().assertHasNoClickAction()
    }

    // FilterChipRow

    @Test
    fun filterChipsReportSelectionAndHaveFullSizeTargets() {
        var selected by mutableStateOf("Active")
        compose.setContent {
            OkassTheme {
                FilterChipRow(options = listOf("All", "Active", "Archived"), isSelected = { it == selected }, label = { it }, onClick = {
                    selected =
                        it
                })
            }
        }
        compose.onNodeWithText("Active").assertIsSelected()
        compose.onNodeWithText("All").assertTouchHeightIsAtLeast(minTarget)
        compose.onNodeWithText("All").performClick()
        compose.onNodeWithText("All").assertIsSelected()
        assertEquals("All", selected)
    }

    // SearchField

    @Test
    fun searchFieldClearButtonAppearsOnlyWithTextAndNamesTheField() {
        var query by mutableStateOf("")
        compose.setContent { OkassTheme { SearchField(query = query, onQueryChange = { query = it }, label = "Search students") } }
        compose.onNodeWithContentDescription("Clear Search students").assertDoesNotExist()

        query = "ayesha"
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Clear Search students")
            .assertHasClickAction()
            .assertTouchHeightIsAtLeast(minTarget)
            .assertTouchWidthIsAtLeast(minTarget)
            .performClick()
        assertEquals("", query)
    }

    // ConfirmationDialog

    @Test
    fun confirmationDialogRunsConfirmAndCancel() {
        var confirmed = 0
        var dismissed = 0
        compose.setContent {
            OkassTheme {
                ConfirmationDialog(
                    title = "Verify payment",
                    message = "Amount, student and invoice",
                    confirmLabel = "Verify",
                    onConfirm = { confirmed++ },
                    onDismiss = { dismissed++ },
                )
            }
        }
        compose.onNodeWithText("Verify payment").assertExists()
        compose.onNodeWithText("Amount, student and invoice").assertExists()
        compose.onNodeWithText("Verify").assertIsEnabled().assertTouchHeightIsAtLeast(minTarget).performClick()
        compose.onNodeWithText("Cancel").assertIsEnabled().assertTouchHeightIsAtLeast(minTarget).performClick()
        assertEquals(1, confirmed)
        assertEquals(1, dismissed)
    }

    @Test
    fun confirmationDialogCannotBeTappedTwiceWhileBusy() {
        compose.setContent {
            OkassTheme {
                ConfirmationDialog(title = "Verify payment", message = "Details", confirmLabel = "Verify", onConfirm = {
                }, onDismiss = {}, busy = true)
            }
        }
        // The confirm label is replaced by "Working…" and both buttons are disabled.
        compose.onNodeWithText("Verify").assertDoesNotExist()
        compose.onNodeWithText("Working…").assertIsNotEnabled()
        compose.onNodeWithText("Cancel").assertIsNotEnabled()
    }

    // DateRangeSelector

    @Test
    fun dateRangeSelectorIsDescribedBeforeAndAfterChoosingDates() {
        var range by mutableStateOf<DateRange?>(null)
        compose.setContent { OkassTheme { DateRangeSelector(range = range, onRangeChange = { range = it }) } }
        compose.onNodeWithContentDescription("Date range: not selected. Opens a calendar.")
            .assertHasClickAction()
            .assertTouchHeightIsAtLeast(minTarget)

        range = DateRange(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 7))
        compose.waitForIdle()
        compose.onNodeWithContentDescription("Date range: not selected. Opens a calendar.").assertDoesNotExist()
        compose.onNode(
            SemanticsMatcher("description starts with \"Date range:\"") { node ->
                node.config.getOrNull(SemanticsProperties.ContentDescription)?.any { it.startsWith("Date range: ") } == true
            },
        ).assertExists()
    }

    @Test
    fun dateRangeDialogKeepsApplyDisabledUntilBothEndsArePicked() {
        var applied = false
        compose.setContent {
            OkassTheme { DateRangeSelector(range = null, onRangeChange = { applied = true }) }
        }
        compose.onNodeWithContentDescription("Date range: not selected. Opens a calendar.").performClick()
        compose.onNodeWithText("Apply").assertIsNotEnabled()
        compose.onNodeWithText("Cancel").assertIsEnabled().performClick()
        assertFalse(applied)
        compose.onAllNodes(hasText("Cancel")).assertCountEquals(0)
    }
}
