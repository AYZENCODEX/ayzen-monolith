package tech.ayzen.okass.diagnostics

import tech.ayzen.okass.core.auth.SessionDiagnostics
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.home.ownerWorkspaceOrNull
import tech.ayzen.okass.workspace.WorkspaceUiState
import kotlin.math.abs

/** Build settings shown on the screen. All of them are public values, none is a secret. */
data class BuildInfo(
    val environment: String,
    val clientId: String,
    val issuerUrl: String,
    val apiBaseUrl: String,
    val redirectUri: String,
)

class DiagnosticsRow(val label: String, val value: String)

/**
 * Turns the session, the workspace result and the build settings into display rows. The inputs carry no token, and the
 * workspace name is left out, so a screenshot of this screen reveals nothing private.
 */
object DiagnosticsReport {
    fun rows(session: SessionDiagnostics, workspace: WorkspaceUiState, build: BuildInfo): List<DiagnosticsRow> = listOf(
        DiagnosticsRow("Environment", build.environment),
        DiagnosticsRow("Client ID", build.clientId),
        DiagnosticsRow("Issuer", build.issuerUrl),
        DiagnosticsRow("API", build.apiBaseUrl),
        DiagnosticsRow("Redirect URI", build.redirectUri),
        DiagnosticsRow("Session", sessionLabel(session.state)),
        DiagnosticsRow("Access token", accessTokenLabel(session)),
        DiagnosticsRow("Refresh token", if (session.hasRefreshToken) "present" else "none"),
        DiagnosticsRow("Scope", session.scope ?: "none"),
        DiagnosticsRow("Refresh", if (session.refreshCoolingDown) "paused after a failure" else "ready"),
        DiagnosticsRow("Workspace", workspaceLabel(workspace)),
        DiagnosticsRow("Owner screens", if (workspace.ownerWorkspaceOrNull() != null) "open" else "closed"),
    )

    fun sessionLabel(state: SessionState): String = when (state) {
        SessionState.NotRestored -> "not restored"
        SessionState.SignedIn -> "signed in"
        is SessionState.SignedOut -> "signed out (${state.reason.name.lowercase()})"
    }

    fun accessTokenLabel(session: SessionDiagnostics): String {
        if (!session.hasAccessToken) return "none"
        val left = session.accessTokenExpiresInMillis ?: return "present, no expiry"
        val seconds = abs(left) / 1000
        return if (left >= 0) "present, expires in ${seconds}s" else "present, expired ${seconds}s ago"
    }

    fun workspaceLabel(state: WorkspaceUiState): String = when (state) {
        WorkspaceUiState.Loading -> "loading"
        is WorkspaceUiState.Loaded -> when (val result = state.result) {
            is WorkspaceResult.Owner -> "owner, ${result.workspace.status.name.lowercase()}, subscription ${result.subscription.name.lowercase()}"
            WorkspaceResult.NotOwner -> "not owner"
            WorkspaceResult.NoWorkspace -> "no workspace"
            WorkspaceResult.AppNotAllowed -> "app not allowed"
            is WorkspaceResult.Unreachable -> "unreachable (${result.cause.name.lowercase()})"
            WorkspaceResult.SignedOut -> "signed out"
        }
    }
}
