package tech.ayzen.okass.core.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class SessionManagerTest {
    private class FakeClock(var now: Long = 1_000_000L) : AuthClock {
        override fun nowMillis(): Long = now
    }

    private class FakeStore(var stored: StoredSession = StoredSession.None) : SessionStore {
        var saveCalls = 0
        var clearCalls = 0
        var failSaves = false
        var failClears = false

        val savedTokens: AuthTokens? get() = (stored as? StoredSession.Found)?.tokens

        override fun load(): StoredSession = stored

        override fun save(tokens: AuthTokens) {
            saveCalls++
            if (failSaves) throw SessionStoreException("disk full")
            stored = StoredSession.Found(tokens)
        }

        override fun clear() {
            clearCalls++
            if (failClears) throw SessionStoreException("cannot delete")
            stored = StoredSession.None
        }
    }

    private class FakeRefresher(vararg results: RefreshResult) : TokenRefresher {
        private val queue = ArrayDeque(results.toList())
        val calls = ArrayList<String>()
        var onRefresh: () -> Unit = {}
        var throwInstead = false

        override fun refresh(refreshToken: String): RefreshResult {
            calls.add(refreshToken)
            onRefresh()
            if (throwInstead) throw IllegalStateException("boom")
            return queue.removeFirstOrNull() ?: RefreshResult.Unavailable
        }
    }

    private class FakeRevoker(var acknowledges: Boolean = true) : TokenRevoker {
        val revoked = ArrayList<Pair<String, Boolean>>()
        var throwInstead = false
        var onRevoke: () -> Unit = {}

        override fun revoke(token: String, isRefreshToken: Boolean): Boolean {
            onRevoke()
            revoked.add(token to isRefreshToken)
            if (throwInstead) throw IllegalStateException("boom")
            return acknowledges
        }
    }

    private val clock = FakeClock()
    private val store = FakeStore()
    private val revoker = FakeRevoker()
    private val states = ArrayList<SessionState>()

    private fun manager(refresher: TokenRefresher, cooldown: Long = 15_000L) = SessionManager(store, refresher, revoker, clock, cooldown)
        .also { m -> m.addListener { states.add(it) } }

    private fun tokens(
        access: String = "A1",
        refresh: String? = "R1",
        expiresInMillis: Long? = 3_600_000L,
        scope: String? = "openid profile email",
    ) = AuthTokens(access, refresh, "ID-SECRET", expiresInMillis?.let { clock.now + it }, scope)

    private fun refreshed(access: String, refresh: String?, expiresInMillis: Long? = 3_600_000L, scope: String? = "openid profile email") =
        RefreshResult.Refreshed(AuthTokens(access, refresh, null, expiresInMillis?.let { clock.now + it }, scope))

    private fun tokenOf(result: TokenResult): String = (result as TokenResult.Token).accessToken

    // ---- restore -------------------------------------------------------------------------------------------------

    @Test
    fun restoreWithNothingStoredIsSignedOut() {
        val m = manager(FakeRefresher())
        assertEquals(SessionState.NotRestored, m.state)
        assertEquals(SessionState.SignedOut(SignedOutReason.NO_SESSION), m.restore())
        assertEquals(TokenResult.SignedOut(SignedOutReason.NO_SESSION), m.accessToken())
    }

    @Test
    fun restoreWithAValidTokenSignsInWithoutTouchingTheNetwork() {
        store.stored = StoredSession.Found(tokens())
        val refresher = FakeRefresher()
        val m = manager(refresher)

        assertEquals(SessionState.SignedIn, m.restore())
        assertEquals("A1", tokenOf(m.accessToken()))
        assertTrue(refresher.calls.isEmpty())
    }

    @Test
    fun restoreIsIdempotent() {
        store.stored = StoredSession.Found(tokens())
        val m = manager(FakeRefresher())
        m.restore()
        store.stored = StoredSession.None
        assertEquals(SessionState.SignedIn, m.restore())
    }

    @Test
    fun unreadableStorageIsRemovedAndReported() {
        store.stored = StoredSession.Unreadable
        val m = manager(FakeRefresher())
        assertEquals(SessionState.SignedOut(SignedOutReason.STORAGE_UNREADABLE), m.restore())
        assertEquals(StoredSession.None, store.stored)
        assertEquals(1, store.clearCalls)
    }

    @Test
    fun expiredAccessTokenWithoutRefreshTokenIsAnExpiredSessionAndIsRemoved() {
        store.stored = StoredSession.Found(tokens(refresh = null, expiresInMillis = -1L))
        val m = manager(FakeRefresher())
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_EXPIRED), m.restore())
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun expiredAccessTokenWithARefreshTokenRestoresThenRenewsOnFirstUse() {
        store.stored = StoredSession.Found(tokens(expiresInMillis = -1L))
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        val m = manager(refresher)

        assertEquals(SessionState.SignedIn, m.restore())
        assertTrue(refresher.calls.isEmpty())
        assertEquals("A2", tokenOf(m.accessToken()))
        assertEquals(listOf("R1"), refresher.calls)
    }

    // ---- refresh and rotation ------------------------------------------------------------------------------------

    @Test
    fun aTokenValidForMoreThanTheSkewIsUsedAsIs() {
        val refresher = FakeRefresher()
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 3_600_000L))
        assertEquals("A1", tokenOf(m.accessToken()))
        assertTrue(refresher.calls.isEmpty())
    }

    @Test
    fun aTokenAboutToExpireIsRefreshedFirst() {
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = AuthTokens.DEFAULT_SKEW_MILLIS - 1))
        assertEquals("A2", tokenOf(m.accessToken()))
        assertEquals(1, refresher.calls.size)
    }

    @Test
    fun theRotatedRefreshTokenIsStoredAndUsedNextTime() {
        val refresher = FakeRefresher(refreshed("A2", "R2", expiresInMillis = 60_000L), refreshed("A3", "R3"))
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))

        assertEquals("A2", tokenOf(m.accessToken()))
        assertEquals("R2", store.savedTokens!!.refreshToken)
        assertEquals("A2", store.savedTokens!!.accessToken)

        clock.now += 120_000L
        assertEquals("A3", tokenOf(m.accessToken()))
        assertEquals(listOf("R1", "R2"), refresher.calls)
        assertEquals("R3", store.savedTokens!!.refreshToken)
    }

    @Test
    fun aRefreshAnswerWithoutANewRefreshTokenDropsTheSpentOne() {
        val refresher = FakeRefresher(refreshed("A2", refresh = null, expiresInMillis = 60_000L))
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))

        assertEquals("A2", tokenOf(m.accessToken()))
        assertNull(store.savedTokens!!.refreshToken)

        // The spent token must not come back: once A2 runs out the session is over instead of replaying R1.
        clock.now += 120_000L
        assertEquals(TokenResult.SignedOut(SignedOutReason.SESSION_EXPIRED), m.accessToken())
        assertEquals(listOf("R1"), refresher.calls)
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun theGrantedScopeSurvivesARefreshThatOmitsIt() {
        val refresher = FakeRefresher(refreshed("A2", "R2", scope = null))
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))
        m.accessToken()
        assertEquals("openid profile email", store.savedTokens!!.scope)
    }

    @Test
    fun aRefreshAnswerWithoutAnExpiryIsAssumedShortLivedNotExpiredForever() {
        val refresher = FakeRefresher(refreshed("A2", "R2", expiresInMillis = null))
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))
        assertEquals("A2", tokenOf(m.accessToken()))
        assertEquals("A2", tokenOf(m.accessToken()))
        assertEquals(1, refresher.calls.size)
        assertEquals(clock.now + SessionManager.ASSUMED_LIFETIME_MILLIS, store.savedTokens!!.accessTokenExpiresAtMillis)
    }

    @Test
    fun theIdTokenIsNeverWrittenToStorage() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())
        assertNull(store.savedTokens!!.idToken)
    }

    // ---- expiry, revocation, failures -----------------------------------------------------------------------------

    @Test
    fun aRejectedRefreshTokenEndsTheSessionAndClearsStorage() {
        val refresher = FakeRefresher(RefreshResult.Rejected)
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))

        assertEquals(TokenResult.SignedOut(SignedOutReason.SESSION_REVOKED), m.accessToken())
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), m.state)
        assertEquals(StoredSession.None, store.stored)
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), states.last())

        // No further network calls and no retry loop once the session is over.
        assertEquals(TokenResult.SignedOut(SignedOutReason.SESSION_REVOKED), m.accessToken())
        assertEquals(1, refresher.calls.size)
    }

    @Test
    fun aNetworkFailureKeepsTheSessionAndStorage() {
        val refresher = FakeRefresher(RefreshResult.Unavailable)
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))
        val savesBefore = store.saveCalls

        assertEquals(TokenResult.Unavailable, m.accessToken())
        assertEquals(SessionState.SignedIn, m.state)
        assertEquals("R1", store.savedTokens!!.refreshToken)
        assertEquals(savesBefore, store.saveCalls)
        assertEquals(0, store.clearCalls)
    }

    @Test
    fun afterAFailureTheServerIsLeftAloneUntilTheCooldownEnds() {
        val refresher = FakeRefresher(RefreshResult.Unavailable, refreshed("A2", "R2"))
        val m = manager(refresher, cooldown = 15_000L)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))

        assertEquals(TokenResult.Unavailable, m.accessToken())
        clock.now += 14_999L
        assertEquals(TokenResult.Unavailable, m.accessToken())
        assertEquals(1, refresher.calls.size)

        clock.now += 1L
        assertEquals("A2", tokenOf(m.accessToken()))
        assertEquals(2, refresher.calls.size)
    }

    @Test
    fun aRefresherThatThrowsIsTreatedAsUnavailableNotASignOut() {
        val refresher = FakeRefresher().apply { throwInstead = true }
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))
        assertEquals(TokenResult.Unavailable, m.accessToken())
        assertEquals(SessionState.SignedIn, m.state)
    }

    @Test
    fun anExpiredTokenWithNoRefreshTokenEndsTheSession() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens(refresh = null, expiresInMillis = 120_000L))
        assertEquals("A1", tokenOf(m.accessToken()))
        clock.now += 120_000L
        assertEquals(TokenResult.SignedOut(SignedOutReason.SESSION_EXPIRED), m.accessToken())
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun ifTheNewSessionCannotBeStoredTheSpentTokenIsRemovedFromDisk() {
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))
        store.failSaves = true

        assertEquals("A2", tokenOf(m.accessToken()))
        // The file still held R1, which the server has now spent. It must not survive to be replayed after a restart.
        assertEquals(StoredSession.None, store.stored)
        assertEquals("A2", tokenOf(m.accessToken()))
    }

    // ---- 401 from the API ----------------------------------------------------------------------------------------

    @Test
    fun aRefusedOlderTokenForcesARefreshEvenIfItLooksValid() {
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        val m = manager(refresher)
        m.onSignedIn(tokens())
        clock.now += 60_000L

        assertEquals("A2", tokenOf(m.onAccessTokenRejected("A1")))
        assertEquals(listOf("R1"), refresher.calls)
    }

    @Test
    fun aRefusedTokenThatWasAlreadyReplacedReturnsTheCurrentOneWithoutRefreshing() {
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        val m = manager(refresher)
        m.onSignedIn(tokens())
        clock.now += 60_000L
        m.onAccessTokenRejected("A1")

        assertEquals("A2", tokenOf(m.onAccessTokenRejected("A1")))
        assertEquals(1, refresher.calls.size)
    }

    @Test
    fun aFreshlyIssuedTokenThatIsRefusedEndsTheSessionInsteadOfLooping() {
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        val m = manager(refresher)
        m.onSignedIn(tokens())

        assertEquals(TokenResult.SignedOut(SignedOutReason.TOKEN_REJECTED), m.onAccessTokenRejected("A1"))
        assertTrue(refresher.calls.isEmpty())
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun aRefreshedTokenThatIsImmediatelyRefusedAlsoEndsTheSession() {
        val refresher = FakeRefresher(refreshed("A2", "R2"), refreshed("A3", "R3"))
        val m = manager(refresher)
        m.onSignedIn(tokens())
        clock.now += 60_000L
        assertEquals("A2", tokenOf(m.onAccessTokenRejected("A1")))

        assertEquals(TokenResult.SignedOut(SignedOutReason.TOKEN_REJECTED), m.onAccessTokenRejected("A2"))
        assertEquals(1, refresher.calls.size)
    }

    // ---- concurrency ----------------------------------------------------------------------------------------------

    @Test
    fun manyCallersAtOnceCauseExactlyOneRefresh() {
        val started = CountDownLatch(1)
        val release = CountDownLatch(1)
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        refresher.onRefresh = {
            started.countDown()
            release.await(5, TimeUnit.SECONDS)
        }
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))

        val results = java.util.Collections.synchronizedList(ArrayList<TokenResult>())
        val workers = List(8) { thread { results.add(m.accessToken()) } }
        assertTrue(started.await(5, TimeUnit.SECONDS))
        Thread.sleep(100)
        release.countDown()
        workers.forEach { it.join(5_000) }

        assertEquals(1, refresher.calls.size)
        assertEquals(8, results.size)
        assertTrue(results.all { it is TokenResult.Token && it.accessToken == "A2" })
        assertEquals("R2", store.savedTokens!!.refreshToken)
    }

    // ---- sign-in and sign-out -------------------------------------------------------------------------------------

    @Test
    fun signInStoresTheSessionAndNotifiesListeners() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())
        assertEquals(SessionState.SignedIn, m.state)
        assertEquals("R1", store.savedTokens!!.refreshToken)
        assertEquals(listOf<SessionState>(SessionState.SignedIn), states)
    }

    @Test
    fun signInStillWorksInMemoryWhenStorageFailsAndClearsAnyOlderFile() {
        store.stored = StoredSession.Found(tokens(access = "OLD", refresh = "OLD-R"))
        store.failSaves = true
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())

        assertEquals("A1", tokenOf(m.accessToken()))
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun signOutClearsLocallyFirstAndRevokesBothTokens() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())
        // By the time the server is contacted the device must already be signed out.
        revoker.onRevoke = {
            assertEquals(StoredSession.None, store.stored)
            assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.state)
        }

        assertEquals(ServerRevocation.REVOKED, m.signOut())
        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.state)
        assertEquals(StoredSession.None, store.stored)
        assertEquals(listOf("R1" to true, "A1" to false), revoker.revoked)
        assertEquals(TokenResult.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.accessToken())
    }

    @Test
    fun signOutWorksWhenTheServerCannotBeReached() {
        revoker.acknowledges = false
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())

        assertEquals(ServerRevocation.FAILED, m.signOut())
        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.state)
        assertEquals(StoredSession.None, store.stored)
        assertEquals(listOf("R1" to true), revoker.revoked)
    }

    @Test
    fun signOutWorksWhenTheRevokerThrows() {
        revoker.throwInstead = true
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())
        assertEquals(ServerRevocation.FAILED, m.signOut())
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun signOutWithoutARefreshTokenNeedsNoServerCall() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens(refresh = null))
        assertEquals(ServerRevocation.NOT_NEEDED, m.signOut())
        assertTrue(revoker.revoked.isEmpty())
        assertEquals(StoredSession.None, store.stored)
    }

    @Test
    fun signOutWhenNotSignedInIsHarmless() {
        val m = manager(FakeRefresher())
        m.restore()
        assertEquals(ServerRevocation.NOT_NEEDED, m.signOut())
        assertTrue(revoker.revoked.isEmpty())
    }

    @Test
    fun signOutKeepsTheDeviceSignedOutEvenIfTheFileCannotBeDeleted() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens())
        store.failClears = true
        m.signOut()
        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.state)
        assertEquals(TokenResult.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.accessToken())
    }

    @Test
    fun signingOutWhileARefreshIsRunningDiscardsItAndRevokesTheNewRefreshToken() {
        val started = CountDownLatch(1)
        val release = CountDownLatch(1)
        val refresher = FakeRefresher(refreshed("A2", "R2"))
        refresher.onRefresh = {
            started.countDown()
            release.await(5, TimeUnit.SECONDS)
        }
        val m = manager(refresher)
        m.onSignedIn(tokens(expiresInMillis = 1_000L))

        var refreshResult: TokenResult? = null
        val worker = thread { refreshResult = m.accessToken() }
        assertTrue(started.await(5, TimeUnit.SECONDS))

        assertEquals(ServerRevocation.REVOKED, m.signOut())
        release.countDown()
        worker.join(5_000)

        assertEquals(TokenResult.SignedOut(SignedOutReason.USER_SIGNED_OUT), refreshResult)
        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), m.state)
        assertEquals(StoredSession.None, store.stored)
        assertTrue(revoker.revoked.contains("R2" to true))
    }

    @Test
    fun listenersHearEachStateChangeOnceInOrder() {
        val refresher = FakeRefresher(RefreshResult.Rejected)
        val m = manager(refresher)
        m.restore()
        m.onSignedIn(tokens(expiresInMillis = 1_000L))
        m.accessToken()
        assertEquals(
            listOf(
                SessionState.SignedOut(SignedOutReason.NO_SESSION),
                SessionState.SignedIn,
                SessionState.SignedOut(SignedOutReason.SESSION_REVOKED),
            ),
            states,
        )
    }

    @Test
    fun tokenResultsAndStateNeverPrintATokenAndStorageHoldsNoIdToken() {
        val m = manager(FakeRefresher())
        m.onSignedIn(tokens(access = "ACCESS-SECRET"))
        val result = m.accessToken()
        assertFalse(result.toString().contains("ACCESS-SECRET"))
        assertFalse(m.state.toString().contains("ACCESS-SECRET"))
        assertNotNull(store.savedTokens)
    }

    // ---- diagnostics ---------------------------------------------------------------------------------------------

    @Test
    fun diagnosticsDescribeTheSessionWithoutAnyTokenValue() {
        store.stored = StoredSession.Found(tokens(access = "ACCESS-SECRET", refresh = "REFRESH-SECRET", expiresInMillis = 120_000))
        val m = manager(FakeRefresher())
        m.restore()

        val d = m.diagnostics()
        assertEquals(SessionState.SignedIn, d.state)
        assertTrue(d.hasAccessToken && d.hasRefreshToken)
        assertEquals(120_000L, d.accessTokenExpiresInMillis)
        assertEquals("openid profile email", d.scope)
        assertFalse(d.refreshCoolingDown)
        assertFalse(d.toString().contains("SECRET"))

        clock.now += 150_000
        assertEquals(-30_000L, m.diagnostics().accessTokenExpiresInMillis)
    }

    @Test
    fun diagnosticsAfterSignOutHaveNoTokensAndTheReason() {
        store.stored = StoredSession.Found(tokens())
        val m = manager(FakeRefresher())
        m.restore()
        m.signOut()

        val d = m.diagnostics()
        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), d.state)
        assertFalse(d.hasAccessToken || d.hasRefreshToken)
        assertEquals(null, d.accessTokenExpiresInMillis)
        assertEquals(null, d.scope)
        assertEquals(StoredSession.None, store.load())
    }

    @Test
    fun diagnosticsShowTheCooldownAfterAFailedRefresh() {
        store.stored = StoredSession.Found(tokens(expiresInMillis = 1_000))
        val m = manager(FakeRefresher())
        m.restore()
        assertEquals(TokenResult.Unavailable, m.accessToken())
        assertTrue(m.diagnostics().refreshCoolingDown)
        clock.now += 20_000
        assertFalse(m.diagnostics().refreshCoolingDown)
    }
}
