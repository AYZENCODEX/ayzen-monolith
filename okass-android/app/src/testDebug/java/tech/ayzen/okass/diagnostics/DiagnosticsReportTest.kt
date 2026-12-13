package tech.ayzen.okass.diagnostics

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.SessionDiagnostics
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.auth.SignedOutReason
import tech.ayzen.okass.core.workspace.SubscriptionStatus
import tech.ayzen.okass.core.workspace.Workspace
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.core.workspace.WorkspaceStatus
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceUiState

class DiagnosticsReportTest {
    private val build =
        BuildInfo("dev", "okass-android", "http://localhost:3000", "http://10.0.2.2:3000", "tech.ayzen.okass.dev:/oauth2redirect")

    private fun rows(session: SessionDiagnostics, workspace: WorkspaceUiState = WorkspaceUiState.Loading) =
        DiagnosticsReport.rows(session, workspace, build).associate { it.label to it.value }

    private val signedOut = SessionDiagnostics(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), false, false, null, null, false)

    @Test
    fun signedOutShowsTheReasonAndNoTokens() {
        val r = rows(signedOut)
        assertEquals("signed out (session_revoked)", r["Session"])
        assertEquals("none", r["Access token"])
        assertEquals("none", r["Refresh token"])
        assertEquals("closed", r["Owner screens"])
    }

    @Test
    fun expiryIsShownAsTimeLeftOrTimeAgo() {
        val live = signedOut.copy(state = SessionState.SignedIn, hasAccessToken = true, accessTokenExpiresInMillis = 90_000)
        assertEquals("present, expires in 90s", DiagnosticsReport.accessTokenLabel(live))
        assertEquals("present, expired 5s ago", DiagnosticsReport.accessTokenLabel(live.copy(accessTokenExpiresInMillis = -5_000)))
        assertEquals("present, no expiry", DiagnosticsReport.accessTokenLabel(live.copy(accessTokenExpiresInMillis = null)))
    }

    @Test
    fun ownerOpensOwnerScreensAndTheWorkspaceNameIsNotShown() {
        val owner = WorkspaceResult.Owner(Workspace(7, "Secret Institute Name", "go", WorkspaceStatus.PAUSED), SubscriptionStatus.EXPIRED)
        val r = rows(signedOut.copy(state = SessionState.SignedIn), WorkspaceUiState.Loaded(owner))
        assertEquals("open", r["Owner screens"])
        assertEquals("owner, paused, subscription expired", r["Workspace"])
        assertFalse(r.values.any { it.contains("Secret Institute") })
    }

    @Test
    fun nonOwnerAndFailureStatesAreNamedAndClosed() {
        val r = rows(signedOut, WorkspaceUiState.Loaded(WorkspaceResult.NotOwner))
        assertEquals("not owner", r["Workspace"])
        assertEquals("closed", r["Owner screens"])
    }

    @Test
    fun aRealSessionSnapshotNeverContainsTheTokens() {
        val manager = testManager(InMemorySessionStore())
        manager.onSignedIn(AuthTokens("ACCESS-SECRET", "REFRESH-SECRET", "ID-SECRET", 1_000_000L + 120_000, "openid profile"))
        val snapshot = manager.diagnostics()
        assertTrue(snapshot.hasAccessToken && snapshot.hasRefreshToken)
        assertEquals(120_000L, snapshot.accessTokenExpiresInMillis)
        val shown = snapshot.toString() + rows(snapshot).toString() + rows(snapshot).values.joinToString()
        assertFalse(shown.contains("SECRET"))
    }
}
