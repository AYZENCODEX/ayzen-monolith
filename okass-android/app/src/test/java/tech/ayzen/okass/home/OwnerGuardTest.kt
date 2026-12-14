package tech.ayzen.okass.home

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import tech.ayzen.okass.core.workspace.SubscriptionStatus
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.Workspace
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.core.workspace.WorkspaceStatus
import tech.ayzen.okass.workspace.WorkspaceUiState

class OwnerGuardTest {
    private val workspace = Workspace(7, "Alpha", "go", WorkspaceStatus.ACTIVE)

    private fun loaded(result: WorkspaceResult) = WorkspaceUiState.Loaded(result)

    @Test
    fun onlyAnOwnerAnswerOpensOwnerScreens() {
        for (subscription in SubscriptionStatus.entries) {
            assertEquals(workspace, loaded(WorkspaceResult.Owner(workspace, subscription)).ownerWorkspaceOrNull())
        }
        val paused = workspace.copy(status = WorkspaceStatus.PAUSED)
        assertEquals(paused, loaded(WorkspaceResult.Owner(paused, SubscriptionStatus.CURRENT)).ownerWorkspaceOrNull())
    }

    @Test
    fun everyOtherStateKeepsThemClosed() {
        val closed = listOf(
            WorkspaceUiState.Loading,
            loaded(WorkspaceResult.NotOwner),
            loaded(WorkspaceResult.NoWorkspace),
            loaded(WorkspaceResult.AppNotAllowed),
            loaded(WorkspaceResult.SignedOut),
            loaded(WorkspaceResult.Unreachable(UnreachableCause.NETWORK)),
            loaded(WorkspaceResult.Unreachable(UnreachableCause.SERVER)),
        )
        for (state in closed) {
            assertNull(state.toString(), state.ownerWorkspaceOrNull())
            assertNull(state.toString(), state.ownerOrNull())
        }
    }

    @Test
    fun theOwnerAnswerKeepsItsSubscriptionForTheNotices() {
        val owner = WorkspaceResult.Owner(workspace, SubscriptionStatus.EXPIRED)
        assertEquals(owner, loaded(owner).ownerOrNull())
    }
}
