package tech.ayzen.okass.core.workspace.batches

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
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

private class BatchNoStore : SessionStore {
    override fun load(): StoredSession = StoredSession.None

    override fun save(tokens: AuthTokens) = Unit

    override fun clear() = Unit
}

private class BatchTransport : ApiTransport {
    private val answers = ArrayDeque<() -> ApiResponse>()
    val sent = ArrayList<Pair<String, String>>()

    fun on(vararg responses: ApiResponse) = apply { responses.forEach { r -> answers.addLast { r } } }

    fun offline() = apply { answers.addLast { throw IOException("offline") } }

    override fun get(path: String, accessToken: String): ApiResponse {
        sent.add(path to accessToken)
        return answers.removeFirst().invoke()
    }
}

class HttpBatchRepositoryTest {
    private var now = 1_000_000L
    private var refresh: RefreshResult = RefreshResult.Unavailable
    private val transport = BatchTransport()
    private val session = SessionManager(
        store = BatchNoStore(),
        refresher = object : TokenRefresher {
            override fun refresh(refreshToken: String): RefreshResult = refresh
        },
        revoker = object : TokenRevoker {
            override fun revoke(token: String, isRefreshToken: Boolean): Boolean = true
        },
        clock = AuthClock { now },
    )
    private val repository = HttpBatchRepository(session, transport)

    /** Time moves on after sign-in, as it does in the app: a token just issued is not renewed in the same minute. */
    private fun signIn() {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        now += 60_000
    }

    private fun ok(body: String) = ApiResponse(200, body)

    @Test
    fun theListAsksForTheWebsListWithNoFilterAndOnlyTheBearerToken() {
        signIn()
        transport.on(ok(batchList(batchCard())))
        val result = repository.list() as BatchResult.Loaded
        assertEquals(1, result.value.rows.size)
        assertEquals(listOf("/api/coaching/dashboard/batches" to "A1"), transport.sent)
    }

    @Test
    fun theDetailAndTheRosterSendOnlyTheId() {
        signIn()
        transport.on(ok(BATCH_DETAIL), ok(BATCH_ROSTER))
        assertTrue(repository.detail(3) is BatchResult.Loaded)
        assertTrue(repository.roster(3) is BatchResult.Loaded)
        assertEquals(listOf("/api/coaching/batches/3", "/api/coaching/batches/3/roster"), transport.sent.map { it.first })
        assertTrue(transport.sent.none { it.first.contains("workspace", true) || it.first.contains("?") })
    }

    @Test
    fun aBatchOfAnotherWorkspaceIsNotFound() {
        signIn()
        transport.on(ApiResponse(404, """{"error":"Batch not found"}"""), ApiResponse(404, """{"error":"Batch not found"}"""))
        assertEquals(BatchResult.NotFound, repository.detail(99))
        assertEquals(BatchResult.NotFound, repository.roster(99))
    }

    @Test
    fun aRecordForAnotherIdIsNeverShownUnderTheAskedId() {
        signIn()
        transport.on(ok(BATCH_DETAIL), ok(BATCH_ROSTER))
        assertEquals(BatchResult.Unreachable(UnreachableCause.SERVER), repository.detail(4))
        assertEquals(BatchResult.Unreachable(UnreachableCause.SERVER), repository.roster(4))
    }

    @Test
    fun aNonPositiveIdIsNotRequested() {
        signIn()
        assertEquals(BatchResult.NotFound, repository.detail(0))
        assertEquals(BatchResult.NotFound, repository.roster(-1))
        assertTrue(transport.sent.isEmpty())
    }

    @Test
    fun everyRefusalAndFailureHasItsOwnResult() {
        val cases = listOf(
            ApiResponse(404, """{"error":"No coaching workspace","needsSetup":true}""") to BatchResult.NoWorkspace,
            ApiResponse(403, """{"error":"x","code":"CLIENT_NOT_ALLOWED"}""") to BatchResult.AppNotAllowed,
            ApiResponse(403, """{"error":"Forbidden"}""") to BatchResult.Forbidden,
            ApiResponse(404, "<html>Cannot GET</html>") to BatchResult.Unreachable(UnreachableCause.SERVER),
            ApiResponse(400, """{"error":"Invalid batch id"}""") to BatchResult.Unreachable(UnreachableCause.SERVER),
            ApiResponse(500, "{}") to BatchResult.Unreachable(UnreachableCause.SERVER),
            ApiResponse(200, "not json") to BatchResult.Unreachable(UnreachableCause.SERVER),
            ApiResponse(200, """{"today":"x"}""") to BatchResult.Unreachable(UnreachableCause.SERVER),
        )
        signIn()
        for ((response, expected) in cases) {
            transport.on(response)
            assertEquals("${response.status} ${response.body}", expected, repository.list())
        }
    }

    @Test
    fun noNetworkIsNotASignOut() {
        signIn()
        transport.offline()
        assertEquals(BatchResult.Unreachable(UnreachableCause.NETWORK), repository.list())
        assertEquals(SessionState.SignedIn, session.state)
    }

    @Test
    fun aRejectedTokenIsRenewedOnce() {
        signIn()
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, 9_000_000L, "openid"))
        transport.on(ApiResponse(401, "{}"), ok(batchList(batchCard())))
        assertTrue(repository.list() is BatchResult.Loaded)
        assertEquals(listOf("A1", "A2"), transport.sent.map { it.second })
    }

    @Test
    fun aRefusedRefreshSignsOut() {
        signIn()
        refresh = RefreshResult.Rejected
        transport.on(ApiResponse(401, "{}"))
        assertEquals(BatchResult.SignedOut, repository.list())
        assertFalse(session.state == SessionState.SignedIn)
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), session.state)
    }
}
