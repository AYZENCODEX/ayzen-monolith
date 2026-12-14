package tech.ayzen.okass.home

import tech.ayzen.okass.core.workspace.Workspace
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.workspace.WorkspaceUiState

/**
 * The one place that decides whether owner screens may open: only a server answer of [WorkspaceResult.Owner].
 * Loading, every refusal and every failure keep them closed. The server still authorizes each request.
 */
fun WorkspaceUiState.ownerOrNull(): WorkspaceResult.Owner? = (this as? WorkspaceUiState.Loaded)?.result as? WorkspaceResult.Owner

fun WorkspaceUiState.ownerWorkspaceOrNull(): Workspace? = ownerOrNull()?.workspace
