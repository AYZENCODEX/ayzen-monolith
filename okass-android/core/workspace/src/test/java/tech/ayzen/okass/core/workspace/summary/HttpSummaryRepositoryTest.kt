package tech.ayzen.okass.core.workspace.summary

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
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
import tech.ayzen.okass.core.workspace.ApiResponse
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.UnreachableCause
import java.io.IOException

private const val PATH = "/api/coaching/console/summary"

private fun ok(body: String = summaryBody()) = ApiResponse(200, body)

private class EmptyStore : SessionStore {
    override fun load(): StoredSession = StoredSession.None

    override fun save(tokens: AuthTokens) = Unit

    override fun clear() = Unit
}

/** Answers from one queue, whatever the query string, and records exactly what was sent. */
private class ScriptedTransport : ApiTransport {
    private val answers = ArrayDeque<() -> ApiResponse>()
    val sent = ArrayList<Pair<String, String>>()

    fun on(vararg responses: ApiResponse) = apply { responses.forEach { r -> answers.addLast { r } } }

    fun offline() = apply { answers.addLast { throw IOException("offline") } }

    override fun get(path: String, accessToken: String): ApiResponse {
        sent.add(path to accessToken)
        return answers.removeFirst().invoke()
    }
}

class HttpSummaryRepositoryTest {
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
    private val repository = HttpSummaryRepository(session, transport)

    private fun load(days: Int = SummaryRepository.DEFAULT_DAYS): SummaryResult {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        // Past the window in which a refused token counts as "just issued".
        now += 60_000
        return repository.load(days)
    }

    private val server = SummaryResult.Unreachable(UnreachableCause.SERVER)

    @Test
    fun anOwnersSummaryIsLoadedWithTheBearerToken() {
        transport.on(ok())
        val result = load() as SummaryResult.Loaded
        assertEquals("Alpha Coaching", result.summary.workspaceName)
        assertEquals(42L, result.summary.counts.students)
        assertEquals(listOf("$PATH?days=14" to "A1"), transport.sent)
    }

    @Test
    fun noWorkspaceIdIsEverSent() {
        transport.on(ok())
        load()
        assertTrue(transport.sent.none { it.first.contains("workspace", ignoreCase = true) })
    }

    @Test
    fun theTrendLengthIsAlwaysWithinWhatTheServerAccepts() {
        for ((asked, sent) in listOf(14 to 14, 7 to 7, 60 to 60, 0 to 7, -5 to 7, 61 to 60, 100_000 to 60, Int.MAX_VALUE to 60)) {
            transport.on(ok())
            load(asked)
            assertEquals("asked for $asked", "$PATH?days=$sent", transport.sent.last().first)
        }
    }

    @Test
    fun otherRolesAreRefused() {
        for (role in listOf("assistant", "teacher", "student", "Owner", "")) {
            transport.on(ok(summaryBody(role = role)))
            assertEquals(role, SummaryResult.NotOwner, load())
        }
    }

    @Test
    fun noWorkspaceNeedsTheServerFlag() {
        transport.on(ApiResponse(404, """{"error":"No coaching workspace","needsSetup":true}"""))
        assertEquals(SummaryResult.NoWorkspace, load())
        transport.on(ApiResponse(404, "<html>Not found</html>"))
        assertEquals(server, load())
    }

    @Test
    fun aClientThatIsNotAllowedIsItsOwnState() {
        transport.on(ApiResponse(403, """{"error":"x","code":"CLIENT_NOT_ALLOWED"}"""))
        assertEquals(SummaryResult.AppNotAllowed, load())
    }

    @Test
    fun aMemberWithoutThePermissionIsForbidden() {
        transport.on(ApiResponse(403, """{"error":"Forbidden","code":"FORBIDDEN"}"""), ApiResponse(403, ""))
        assertEquals(SummaryResult.Forbidden, load())
        assertEquals(SummaryResult.Forbidden, load())
    }

    @Test
    fun badAnswersAreServerErrorsNeverEmptyFigures() {
        val bodies = listOf("", "not json", "[]", "{}", """{"counts":{"students":5}}""", """{"workspace":{"name":"A"}}""")
        for (body in bodies) {
            transport.on(ok(body))
            assertEquals(body, server, load())
        }
        for (status in listOf(400, 429, 500, 502, 503)) {
            transport.on(ApiResponse(status, "{}"))
            assertEquals("$status", server, load())
        }
    }

    @Test
    fun anAnswerWithMissingBlocksStillLoadsWithNullFigures() {
        transport.on(ok("""{"workspace":{"name":"A","role":"owner"}}"""))
        val summary = (load() as SummaryResult.Loaded).summary
        assertEquals(null, summary.money.duesTotal)
        assertEquals(null, summary.counts.students)
    }

    @Test
    fun noNetworkIsNotASignOut() {
        transport.offline()
        assertEquals(SummaryResult.Unreachable(UnreachableCause.NETWORK), load())
        assertEquals(SessionState.SignedIn, session.state)
    }

    @Test
    fun aRefusedTokenIsRenewedOnce() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, 9_000_000, "openid"))
        transport.on(ApiResponse(401, "{}"), ok())
        assertTrue(load() is SummaryResult.Loaded)
        assertEquals(listOf("$PATH?days=14" to "A1", "$PATH?days=14" to "A2"), transport.sent)
    }

    @Test
    fun aRenewedTokenThatIsRefusedEndsTheSession() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, 9_000_000, "openid"))
        transport.on(ApiResponse(401, "{}"), ApiResponse(401, "{}"))
        assertEquals(SummaryResult.SignedOut, load())
        assertEquals(SessionState.SignedOut(SignedOutReason.TOKEN_REJECTED), session.state)
        assertEquals(2, transport.sent.size)
    }

    @Test
    fun aRevokedSessionSignsOut() {
        refresh = RefreshResult.Rejected
        transport.on(ApiResponse(401, "{}"))
        assertEquals(SummaryResult.SignedOut, load())
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), session.state)
    }

    @Test
    fun aRefreshThatCannotReachTheServerKeepsTheSession() {
        transport.on(ApiResponse(401, "{}"))
        assertEquals(SummaryResult.Unreachable(UnreachableCause.NETWORK), load())
        assertEquals(SessionState.SignedIn, session.state)
    }

    @Test
    fun withoutASessionNothingIsSent() {
        session.restore()
        assertEquals(SummaryResult.SignedOut, repository.load())
        assertEquals(0, transport.sent.size)
    }
}
