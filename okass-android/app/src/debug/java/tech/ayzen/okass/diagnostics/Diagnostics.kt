package tech.ayzen.okass.diagnostics

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavController
import androidx.navigation.NavGraphBuilder
import androidx.navigation.compose.composable
import tech.ayzen.okass.BuildConfig
import tech.ayzen.okass.core.auth.SessionDiagnostics
import tech.ayzen.okass.workspace.WorkspaceUiState

private const val ROUTE = "diagnostics"

private val buildInfo = BuildInfo(
    environment = BuildConfig.ENVIRONMENT,
    clientId = BuildConfig.OIDC_CLIENT_ID,
    issuerUrl = BuildConfig.OIDC_ISSUER_URL,
    apiBaseUrl = BuildConfig.API_BASE_URL,
    redirectUri = BuildConfig.OIDC_REDIRECT_URI,
)

/** Debug builds only. The screen reads token-free snapshots, so it cannot show a token. */
fun NavGraphBuilder.diagnosticsDestination(
    session: () -> SessionDiagnostics,
    workspace: () -> WorkspaceUiState,
    onBack: () -> Unit,
) {
    composable(ROUTE) { DiagnosticsScreen(session, workspace, onBack) }
}

fun diagnosticsLink(navController: NavController): HomeExtra = {
    OutlinedButton(onClick = { navController.navigate(ROUTE) }) { Text("Auth diagnostics (debug)") }
}

@Composable
private fun DiagnosticsScreen(session: () -> SessionDiagnostics, workspace: () -> WorkspaceUiState, onBack: () -> Unit) {
    var reads by remember { mutableIntStateOf(0) }
    // Re-read the snapshots each time "Refresh" is pressed.
    val rows = remember(reads) { DiagnosticsReport.rows(session(), workspace(), buildInfo) }
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text("Auth diagnostics", style = MaterialTheme.typography.headlineSmall)
        Text("Debug build. Shows state only, never tokens.", style = MaterialTheme.typography.bodySmall)
        for (row in rows) {
            Column {
                Text(row.label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(row.value, style = MaterialTheme.typography.bodyLarge)
            }
        }
        OutlinedButton(onClick = { reads++ }) { Text("Refresh") }
        OutlinedButton(onClick = onBack) { Text("Back") }
    }
}
