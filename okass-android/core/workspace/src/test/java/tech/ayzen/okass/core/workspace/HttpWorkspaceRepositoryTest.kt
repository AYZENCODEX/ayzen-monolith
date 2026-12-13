package tech.ayzen.okass.core.workspace

import org.junit.Assert.assertEquals
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthClock
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.RefreshResult
import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.auth.SessionStore
import tech.ayzen.okass.core.auth.SignedOutReason
import tech.ayzen.okass.core.auth.StoredSession
import tech.ayzen.okass.core.auth.TokenRefresher
import tech.ayzen.okass.core.auth.TokenRevoker
import java.io.IOException

private const val ME = "/api/coaching/me"
private const val SUBSCRIPTION = "/api/coaching/subscription"

private fun me(role: String = "owner", status: String = "active") =
    """{"workspace":{"id":7,"name":"Alpha Coaching","planKey":"go","status":"$status"},"role":"$role","nav":[{"x":1}]}"""

private fun ok(body: String) = ApiResponse(200, body)

private class EmptyStore : SessionStore {
    override fun load(): StoredSession = StoredSession.None

    override fun save(tokens: AuthTokens) = Unit

    override fun clear() = Unit
}

/** Answers each path from its own queue and records what was sent. */
private class ScriptedTransport : ApiTransport {
    private val answers = HashMap<String, ArrayDeque<() -> ApiResponse>>()
    val sent = ArrayList<Pair<String, String>>()

    fun on(path: String, vararg responses: ApiResponse) = apply {
        responses.forEach { response -> answers.getOrPut(path) { ArrayDeque() }.addLast { response } }
    }

    fun offline(path: String) = apply {
        answers.getOrPut(path) { ArrayDeque() }.addLast { throw IOException("offline") }
    }

    override fun get(path: String, accessToken: String): ApiResponse {
        sent.add(path to accessToken)
        return answers.getValue(path).removeFirst().invoke()
    }
}

class HttpWorkspaceRepositoryTest {
    private var now = 1_000_000L
    private var refresh: RefreshResult = RefreshResult.Unavailable
    private val transport = ScriptedTransport()
    private val session = SessionManager(
        store = EmptyStore(),
        refresher = object : TokenRefresher {
            override fun refresh(refreshToken: String): RefreshResult = refresh
        },
        revoker = object : TokenRevoker {
            override fun revoke(token: String, isRefreshToken: Boolean): Boolean = true
        },
        clock = AuthClock { now },
    )
    private val repository = HttpWorkspaceRepository(session, transport)

    private fun signIn() {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        // Past the window in which a refused token counts as "just issued".
        now += 60_000
    }

    private fun load(): WorkspaceResult {
        signIn()
        return repository.load()
    }

    private fun alpha(status: WorkspaceStatus = WorkspaceStatus.ACTIVE) = Workspace(7, "Alpha Coaching", "go", status)

    @Test
    fun ownerWithACurrentSubscription() {
        transport.on(ME, ok(me())).on(SUBSCRIPTION, ok("""{"lapsed":false}"""))
        assertEquals(WorkspaceResult.Owner(alpha(), SubscriptionStatus.CURRENT), load())
        assertEquals(listOf(ME to "A1", SUBSCRIPTION to "A1"), transport.sent)
    }

    @Test
    fun pausedAndExpiredAreBothReported() {
        transport.on(ME, ok(me(status = "paused"))).on(SUBSCRIPTION, ok("""{"lapsed":true}"""))
        assertEquals(WorkspaceResult.Owner(alpha(WorkspaceStatus.PAUSED), SubscriptionStatus.EXPIRED), load())
    }

    @Test
    fun aStatusThisAppDoesNotKnowIsNotActive() {
        transport.on(ME, ok(me(status = "suspended"))).on(SUBSCRIPTION, ok("""{"lapsed":false}"""))
        assertEquals(WorkspaceStatus.PAUSED, (load() as WorkspaceResult.Owner).workspace.status)
    }

    @Test
    fun otherRolesAreRefusedAndNothingElseIsRequested() {
        for (role in listOf("assistant", "teacher", "student", "Owner", "")) {
            transport.on(ME, ok(me(role = role)))
            assertEquals(role, WorkspaceResult.NotOwner, load())
        }
        assertEquals(List(5) { ME }, transport.sent.map { it.first })
    }

    @Test
    fun noWorkspaceNeedsTheServerFlag() {
        transport.on(ME, ApiResponse(404, """{"error":"No coaching workspace","needsSetup":true}"""))
        assertEquals(WorkspaceResult.NoWorkspace, load())
        transport.on(ME, ApiResponse(404, "<html>Not found</html>"))
        assertEquals(WorkspaceResult.Unreachable(UnreachableCause.SERVER), load())
    }

    @Test
    fun aClientThatIsNotAllowedIsItsOwnState() {
        transport.on(ME, ApiResponse(403, """{"error":"x","code":"CLIENT_NOT_ALLOWED"}"""))
        assertEquals(WorkspaceResult.AppNotAllowed, load())
    }

    @Test
    fun badAnswersNeverGrantAccess() {
        val bodies = listOf(
            "",
            "not json",
            "[]",
            """{"role":"owner"}""",
            """{"role":"owner","workspace":{"id":"7","name":"A","planKey":"go","status":"active"}}""",
        )
        for (body in bodies) {
            transport.on(ME, ok(body))
            assertEquals(body, WorkspaceResult.Unreachable(UnreachableCause.SERVER), load())
        }
        transport.on(ME, ApiResponse(500, "{}"))
        assertEquals(WorkspaceResult.Unreachable(UnreachableCause.SERVER), load())
    }

    @Test
    fun noNetworkIsNotASignOut() {
        transport.offline(ME)
        assertEquals(WorkspaceResult.Unreachable(UnreachableCause.NETWORK), load())
        assertEquals(SessionState.SignedIn, session.state)
    }

    @Test
    fun anUnreadableSubscriptionIsUnknownNotCurrent() {
        transport.on(ME, ok(me()), ok(me()), ok(me()))
            .on(SUBSCRIPTION, ApiResponse(500, "{}"), ok("""{"lapsed":"false"}"""))
        assertEquals(SubscriptionStatus.UNKNOWN, (load() as WorkspaceResult.Owner).subscription)
        assertEquals(SubscriptionStatus.UNKNOWN, (load() as WorkspaceResult.Owner).subscription)
        transport.offline(SUBSCRIPTION)
        assertEquals(SubscriptionStatus.UNKNOWN, (load() as WorkspaceResult.Owner).subscription)
    }

    @Test
    fun aRefusedTokenIsRenewedOnce() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, 9_000_000, "openid"))
        transport.on(ME, ApiResponse(401, "{}"), ok(me())).on(SUBSCRIPTION, ok("""{"lapsed":false}"""))
        assertEquals(WorkspaceResult.Owner(alpha(), SubscriptionStatus.CURRENT), load())
        assertEquals(listOf(ME to "A1", ME to "A2", SUBSCRIPTION to "A2"), transport.sent)
    }

    @Test
    fun aRenewedTokenThatIsRefusedEndsTheSession() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, 9_000_000, "openid"))
        transport.on(ME, ApiResponse(401, "{}"), ApiResponse(401, "{}"))
        assertEquals(WorkspaceResult.SignedOut, load())
        assertEquals(SessionState.SignedOut(SignedOutReason.TOKEN_REJECTED), session.state)
        assertEquals(2, transport.sent.size)
    }

    @Test
    fun aRevokedSessionSignsOut() {
        refresh = RefreshResult.Rejected
        transport.on(ME, ApiResponse(401, "{}"))
        assertEquals(WorkspaceResult.SignedOut, load())
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), session.state)
    }

    @Test
    fun aRefreshThatCannotReachTheServerKeepsTheSession() {
        transport.on(ME, ApiResponse(401, "{}"))
        assertEquals(WorkspaceResult.Unreachable(UnreachableCause.NETWORK), load())
        assertEquals(SessionState.SignedIn, session.state)
    }

    @Test
    fun withoutASessionNothingIsSent() {
        session.restore()
        assertEquals(WorkspaceResult.SignedOut, repository.load())
        assertEquals(0, transport.sent.size)
    }
}
