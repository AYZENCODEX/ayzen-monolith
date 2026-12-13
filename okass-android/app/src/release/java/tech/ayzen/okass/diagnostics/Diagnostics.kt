package tech.ayzen.okass.diagnostics

import androidx.navigation.NavGraphBuilder
import androidx.navigation.NavController
import tech.ayzen.okass.core.auth.SessionDiagnostics
import tech.ayzen.okass.workspace.WorkspaceUiState

/** Release builds have no diagnostics: no route, no link, no screen code. */
@Suppress("UNUSED_PARAMETER")
fun NavGraphBuilder.diagnosticsDestination(
    session: () -> SessionDiagnostics,
    workspace: () -> WorkspaceUiState,
    onBack: () -> Unit,
) = Unit

@Suppress("UNUSED_PARAMETER")
fun diagnosticsLink(navController: NavController): HomeExtra = {}

