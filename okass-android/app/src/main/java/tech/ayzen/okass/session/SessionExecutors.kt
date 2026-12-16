package tech.ayzen.okass.session

import java.util.concurrent.Executor

/**
 * Where session work runs. [io] is one background thread, so restore, sign-in and sign-out keep their order and never
 * touch the disk or network on the main thread. [main] delivers results to the UI. Tests pass direct executors.
 */
class SessionExecutors(val io: Executor, val main: Executor)
