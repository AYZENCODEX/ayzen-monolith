package tech.ayzen.okass.guardians

import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.guardians.GuardianDetail
import tech.ayzen.okass.core.workspace.guardians.GuardianDetailTotals
import tech.ayzen.okass.core.workspace.guardians.GuardianPayment
import tech.ayzen.okass.core.workspace.guardians.GuardianStudent

@RunWith(AndroidJUnit4::class)
class GuardianDetailScreenTest {
    @get:Rule
    val compose = createComposeRule()

    private val student = GuardianStudent(7, "Sample One", null, null, null, emptyList(), 1_500, null)

    private fun show(detail: GuardianDetail, onOpenStudent: (Long) -> Unit = {}) = compose.setContent {
        OkassTheme {
            GuardianDetailScreen(GuardianDetailUiState.Loaded(detail), onBack = {}, onRetry = {}, onOpenStudent = onOpenStudent)
        }
    }

    @Test
    fun showsTheMaskedPhoneAndOnlyTheFiguresTheServerSent() {
        show(
            GuardianDetail(
                "Sample Guardian",
                "father",
                "017\u2022\u202245",
                null,
                listOf(student),
                emptyList(),
                GuardianDetailTotals(1, null, null, null),
            ),
        )
        compose.onNodeWithText("017\u2022\u202245", substring = true).assertExists()
        compose.onNodeWithText("WhatsApp", substring = true).assertDoesNotExist()
        compose.onNodeWithText("Latest payments", substring = true).assertDoesNotExist()
    }

    @Test
    fun aMissingNameAndAmountShowNothingInvented() {
        val payment = GuardianPayment(1, 7, null, null, "pending", null, null, null)
        show(GuardianDetail(null, null, null, null, emptyList(), listOf(payment), null))
        compose.onNodeWithText("Unnamed guardian").assertExists()
        compose.onNodeWithText("Latest payments (1)").assertExists()
    }

    @Test
    fun tappingAChildOpensThatStudent() {
        var opened = 0L
        show(GuardianDetail("Sample", null, null, null, listOf(student), emptyList(), null)) { opened = it }
        compose.onNodeWithText("Sample One").performClick()
        assertEquals(7L, opened)
    }
}
