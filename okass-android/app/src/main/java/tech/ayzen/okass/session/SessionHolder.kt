package tech.ayzen.okass.session

import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.SessionDiagnostics
import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.auth.SessionState
import java.util.concurrent.CopyOnWriteArrayList
import javax.inject.Inject
import javax.inject.Singleton

/**
 * The app's view of the signed-in session. It moves [SessionManager]'s blocking work off the main thread and reports
 * state changes back on it. Tokens stay inside the manager: nothing here exposes one to the UI.
 */
@Singleton
class SessionHolder @Inject constructor(private val manager: SessionManager, private val executors: SessionExecutors) {
    private val observers = CopyOnWriteArrayList<(SessionState) -> Unit>()

    init {
        manager.addListener { executors.main.execute(::notifyObservers) }
    }

    val state: SessionState get() = manager.state

    /** Token-free snapshot for the debug diagnostics screen. */
    fun diagnostics(): SessionDiagnostics = manager.diagnostics()

    /** Called on the main thread with the latest state after each change. */
    fun observe(observer: (SessionState) -> Unit) {
        observers.add(observer)
    }

    fun stopObserving(observer: (SessionState) -> Unit) {
        observers.remove(observer)
    }

    /** Loads the saved session. The result arrives through [observe]. */
    fun restore() {
        executors.io.execute { manager.restore() }
    }

    /** Stores a completed sign-in, then calls [onDone] on the main thread. */
    fun onSignedIn(tokens: AuthTokens, onDone: () -> Unit) {
        executors.io.execute {
            manager.onSignedIn(tokens)
            executors.main.execute(onDone)
        }
    }

    /** Signs out on the device at once and asks the server to revoke the tokens. The result arrives through [observe]. */
    fun signOut() {
        executors.io.execute { manager.signOut() }
    }

    private fun notifyObservers() {
        val latest = manager.state
        for (observer in observers) observer(latest)
    }
}
