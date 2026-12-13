package tech.ayzen.okass.workspace

import java.util.concurrent.Executor

/** Kept apart from the session's thread so a slow server never delays signing out. Tests pass direct executors. */
class WorkspaceExecutors(val io: Executor, val main: Executor)
