package tech.ayzen.okass.guardians

import androidx.compose.ui.test.assertHasNoClickAction
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectory
import tech.ayzen.okass.core.workspace.guardians.GuardianSummary
import tech.ayzen.okass.core.workspace.guardians.GuardianTotals

@RunWith(AndroidJUnit4::class)
class GuardianListScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private fun show(directory: GuardianDirectory, onOpen: ((Long) -> Unit)? = null) = compose.setContent {
        OkassTheme { GuardianListScreen(GuardianListUiState.Loaded(directory), onRetry = {}, onOpenGuardian = onOpen) }
    }

    private fun guardian(id: Long, name: String?, phone: String?, optIn: Boolean? = null) =
        GuardianSummary(id, name, "Parent", phone, optIn, null, emptyList())

    @Test
    fun showsTheMaskedPhoneAndWhatsAppOffOnlyWhenTheServerSaidSo() {
        show(
            GuardianDirectory(listOf(guardian(1, "Sample One", "017\u2022\u2022\u202245", optIn = false)), false, emptyList(), false, null),
        )
        compose.onNodeWithText("Parent", substring = true).assertExists()
        compose.onNodeWithText("017\u2022\u2022\u202245", substring = true).assertExists()
        compose.onNodeWithText("WhatsApp off", substring = true).assertExists()
    }

    @Test
    fun aMissingNameAndPhoneShowNothingInvented() {
        show(GuardianDirectory(listOf(guardian(2, null, null)), false, emptyList(), false, null))
        compose.onNodeWithText("Unnamed guardian").assertExists()
        compose.onNodeWithText("WhatsApp off", substring = true).assertDoesNotExist()
    }

    @Test
    fun rowsCannotBeTappedWhileThereIsNoDetailScreen() {
        show(GuardianDirectory(listOf(guardian(3, "Sample Three", null)), false, emptyList(), false, null))
        compose.onNodeWithText("Sample Three").assertHasNoClickAction()
    }

    @Test
    fun aCutListSaysHowManyOfHowMany() {
        show(GuardianDirectory(listOf(guardian(4, "Sample Four", null)), true, emptyList(), false, GuardianTotals(900, null, null)))
        compose.onNodeWithText("Showing 1 of 900 guardians").assertExists()
    }
}
