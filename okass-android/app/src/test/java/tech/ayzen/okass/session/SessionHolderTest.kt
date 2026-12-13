package tech.ayzen.okass.session

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.auth.SignedOutReason
import tech.ayzen.okass.core.auth.StoredSession

class SessionHolderTest {
    private val store = InMemorySessionStore()
    private val revoker = RecordingRevoker()
    private val manager = testManager(store, revoker = revoker)
    private val holder = testHolder(manager)

    private fun tokens() = AuthTokens("A1", "R1", null, 5_000_000L, "openid")

    @Test
    fun observersHearRestoreResult() {
        val seen = ArrayList<SessionState>()
        holder.observe { seen.add(it) }
        holder.restore()
        assertEquals(listOf<SessionState>(SessionState.SignedOut(SignedOutReason.NO_SESSION)), seen)
    }

    @Test
    fun restoreOfASavedSessionSignsIn() {
        store.stored = StoredSession.Found(tokens())
        holder.restore()
        assertEquals(SessionState.SignedIn, holder.state)
    }

    @Test
    fun signInStoresThenReportsDone() {
        var done = false
        holder.onSignedIn(tokens()) { done = true }
        assertTrue(done)
        assertEquals(SessionState.SignedIn, holder.state)
        assertEquals("R1", (store.stored as StoredSession.Found).tokens.refreshToken)
    }

    @Test
    fun signOutClearsAndRevokes() {
        holder.onSignedIn(tokens()) {}
        holder.signOut()
        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), holder.state)
        assertEquals(StoredSession.None, store.stored)
        assertEquals(listOf("R1" to true, "A1" to false), revoker.revoked)
    }

    @Test
    fun aStoppedObserverHearsNothingMore() {
        val seen = ArrayList<SessionState>()
        val observer: (SessionState) -> Unit = { seen.add(it) }
        holder.observe(observer)
        holder.stopObserving(observer)
        holder.restore()
        assertTrue(seen.isEmpty())
    }

    @Test
    fun workRunsOnTheIoExecutorAndResultsOnTheMainOne() {
        val io = QueuedExecutor()
        val main = QueuedExecutor()
        val queued = SessionHolder(manager, SessionExecutors(io, main))
        val seen = ArrayList<SessionState>()
        queued.observe { seen.add(it) }

        queued.restore()
        assertEquals(SessionState.NotRestored, queued.state)
        assertTrue(seen.isEmpty())

        io.runAll()
        assertTrue(seen.isEmpty())
        main.runAll()
        assertEquals(listOf<SessionState>(SessionState.SignedOut(SignedOutReason.NO_SESSION)), seen)
    }
}
