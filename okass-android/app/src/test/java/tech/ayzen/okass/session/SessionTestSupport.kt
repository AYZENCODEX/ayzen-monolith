package tech.ayzen.okass.session

import tech.ayzen.okass.core.auth.AuthClock
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.RefreshResult
import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.auth.SessionStore
import tech.ayzen.okass.core.auth.StoredSession
import tech.ayzen.okass.core.auth.TokenRefresher
import tech.ayzen.okass.core.auth.TokenRevoker
import java.util.concurrent.Executor

/** In-memory stand-ins so view model and holder tests run on the JVM without a device. */
class InMemorySessionStore(var stored: StoredSession = StoredSession.None) : SessionStore {
    override fun load(): StoredSession = stored

    override fun save(tokens: AuthTokens) {
        stored = StoredSession.Found(tokens)
    }

    override fun clear() {
        stored = StoredSession.None
    }
}

class ScriptedRefresher(var result: RefreshResult = RefreshResult.Unavailable) : TokenRefresher {
    override fun refresh(refreshToken: String): RefreshResult = result
}

class RecordingRevoker : TokenRevoker {
    val revoked = ArrayList<Pair<String, Boolean>>()

    override fun revoke(token: String, isRefreshToken: Boolean): Boolean {
        revoked.add(token to isRefreshToken)
        return true
    }
}

class QueuedExecutor : Executor {
    private val tasks = ArrayDeque<Runnable>()

    override fun execute(command: Runnable) {
        tasks.addLast(command)
    }

    fun runAll() {
        while (tasks.isNotEmpty()) tasks.removeFirst().run()
    }
}

val directExecutor = Executor { it.run() }

fun testManager(store: SessionStore, refresher: TokenRefresher = ScriptedRefresher(), revoker: TokenRevoker = RecordingRevoker()) =
    SessionManager(store, refresher, revoker, AuthClock { 1_000_000L })

fun testHolder(manager: SessionManager) = SessionHolder(manager, SessionExecutors(io = directExecutor, main = directExecutor))
