package tech.ayzen.okass.guardians

import android.content.res.Configuration
import androidx.compose.runtime.Composable
import androidx.compose.ui.tooling.preview.Preview
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.core.workspace.guardians.GuardianBatch
import tech.ayzen.okass.core.workspace.guardians.GuardianChild
import tech.ayzen.okass.core.workspace.guardians.GuardianDirectory
import tech.ayzen.okass.core.workspace.guardians.GuardianSummary
import tech.ayzen.okass.core.workspace.guardians.GuardianTotals
import tech.ayzen.okass.core.workspace.guardians.StudentWithoutGuardian
import tech.ayzen.okass.students.StudentsProblem

/** Preview-only people and phone masks. They are never shown outside Android Studio's preview pane. */
private val previewDirectory = GuardianDirectory(
    guardians = listOf(
        GuardianSummary(
            1,
            "Sample Guardian One",
            "Mother",
            "017\u2022\u2022\u2022\u2022\u202245",
            false,
            3_000,
            listOf(GuardianChild(1, "Sample Student One", 3_000, listOf(GuardianBatch(1, "Sample Batch A")))),
        ),
        GuardianSummary(2, null, null, null, null, null, emptyList()),
    ),
    truncated = false,
    withoutGuardian = listOf(StudentWithoutGuardian(9, "Sample Student Nine")),
    withoutGuardianMayBeMore = true,
    totals = GuardianTotals(2, 1, 1),
)

@Preview(name = "Guardians", widthDp = 360, heightDp = 640, showBackground = true)
@Preview(name = "Guardians, dark", widthDp = 360, heightDp = 640, showBackground = true, uiMode = Configuration.UI_MODE_NIGHT_YES)
@Composable
private fun GuardianListPreview() {
    OkassTheme { GuardianListScreen(GuardianListUiState.Loaded(previewDirectory), onRetry = {}) }
}

@Preview(name = "Guardians, offline", widthDp = 360, heightDp = 640, showBackground = true)
@Composable
private fun GuardianListOfflinePreview() {
    OkassTheme { GuardianListScreen(GuardianListUiState.Unavailable(StudentsProblem.NETWORK), onRetry = {}) }
}
