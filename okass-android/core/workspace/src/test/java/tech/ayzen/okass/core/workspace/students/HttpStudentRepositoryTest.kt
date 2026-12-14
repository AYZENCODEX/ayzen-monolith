package tech.ayzen.okass.core.workspace.students

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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

private const val BASE = "/api/coaching/students?enrolled=active&limit=30&offset=0"

/** Sample people, test only. The phone number is here to prove it is never read. */
private fun body(total: Long = 2, rows: String = DEFAULT_ROWS) =
    """{"total":$total,"limit":30,"offset":0,"students":[$rows]}"""

private const val DEFAULT_ROWS =
    """{"id":7,"fullName":"Sample One","nickname":"S1","schoolCollege":"Sample School","guardianPhone":"01700000000",""" +
        """"dueBdt":2500,"overdueBdt":1000,"batches":[{"enrollmentId":11,"batchId":3,"batchName":"Batch A"}]},""" +
        """{"id":8,"fullName":"Sample Two","nickname":null,"schoolCollege":null,"guardianPhone":null,"dueBdt":0,"overdueBdt":0,"batches":[]}"""

private class EmptyStore : SessionStore {
    override fun load(): StoredSession = StoredSession.None

    override fun save(tokens: AuthTokens) = Unit

    override fun clear() = Unit
}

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

class HttpStudentRepositoryTest {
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
    private val repository = HttpStudentRepository(session, transport)
    private val server = StudentListResult.Unreachable(UnreachableCause.SERVER)

    private fun list(query: StudentQuery = StudentQuery()): StudentListResult {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        now += 60_000
        return repository.list(query)
    }

    private fun sentPath() = transport.sent.last().first

    @Test
    fun aPageIsLoadedWithTheBearerToken() {
        transport.on(ApiResponse(200, body()))
        val page = (list() as StudentListResult.Loaded).page
        assertEquals(listOf(BASE to "A1"), transport.sent)
        assertEquals(2L, page.total)
        assertEquals(listOf("Sample One", "Sample Two"), page.students.map { it.fullName })
        val first = page.students[0]
        assertEquals(StudentRow(7, "Sample One", "S1", "Sample School", listOf(StudentBatch(11, 3, "Batch A")), 2500, 1000), first)
        assertNull(page.students[1].nickname)
        assertTrue(page.students[1].batches.isEmpty())
    }

    @Test
    fun noWorkspaceIdIsEverSent() {
        transport.on(ApiResponse(200, body()))
        list(StudentQuery(search = "ab", batchId = 3))
        assertTrue(!sentPath().contains("workspace", ignoreCase = true))
    }

    @Test
    fun searchAndFilterUseTheConfirmedParameters() {
        transport.on(ApiResponse(200, body()), ApiResponse(200, body()), ApiResponse(200, body()))
        list(StudentQuery(search = "  Rahim ", scope = StudentScope.ALL, offset = 30))
        assertEquals("/api/coaching/students?enrolled=any&limit=30&offset=30&search=Rahim", sentPath())
        list(StudentQuery(batchId = 9))
        assertEquals("/api/coaching/students?enrolled=active&limit=30&offset=0&batchId=9", sentPath())
        list(StudentQuery(search = "   "))
        assertEquals(BASE, sentPath())
    }

    @Test
    fun searchTextIsEncodedSoItCannotAddParameters() {
        transport.on(ApiResponse(200, body()), ApiResponse(200, body()))
        list(StudentQuery(search = "a&batchId=1 #x"))
        assertEquals("$BASE&search=a%26batchId%3D1+%23x", sentPath())
        // Bangla letters travel as UTF-8 percent escapes.
        list(StudentQuery(search = "\u0995"))
        assertEquals("$BASE&search=%E0%A6%95", sentPath())
    }

    @Test
    fun everyValueIsBounded() {
        val cases = listOf(
            StudentQuery(limit = 0, offset = -4) to "limit=1&offset=0",
            StudentQuery(limit = 500) to "limit=100&offset=0",
            StudentQuery(limit = Int.MAX_VALUE, offset = Int.MIN_VALUE) to "limit=100&offset=0",
        )
        for ((query, expected) in cases) {
            transport.on(ApiResponse(200, body()))
            list(query)
            assertTrue(sentPath(), sentPath().contains(expected))
        }
        transport.on(ApiResponse(200, body()))
        list(StudentQuery(search = "x".repeat(500), batchId = 0))
        assertEquals("$BASE&search=" + "x".repeat(80), sentPath())
        transport.on(ApiResponse(200, body()))
        // A cut in the middle of a surrogate pair drops the half character.
        list(StudentQuery(search = "x".repeat(79) + "\uD83D\uDE00"))
        assertEquals("$BASE&search=" + "x".repeat(79), sentPath())
    }

    @Test
    fun theGuardianPhoneIsNeverKept() {
        transport.on(ApiResponse(200, body()))
        val page = (list() as StudentListResult.Loaded).page
        assertTrue(!page.toString().contains("01700000000"))
    }

    @Test
    fun missingFiguresStayNullAndUnreadableRowsAreLeftOutButCounted() {
        val rows = """{"id":1,"fullName":"Sample One","dueBdt":"900","overdueBdt":1.5},{"fullName":"No Id"},""" +
            """{"id":3,"fullName":"  "},{"id":4,"fullName":"Sample Four","batches":[{"batchId":1,"batchName":"X"}]},5,null"""
        transport.on(ApiResponse(200, body(total = 90, rows = rows)))
        val page = (list(StudentQuery(offset = 60)) as StudentListResult.Loaded).page
        assertEquals(listOf("Sample One", "Sample Four"), page.students.map { it.fullName })
        assertEquals(null, page.students[0].dueBdt)
        assertEquals(null, page.students[0].overdueBdt)
        assertTrue(page.students[1].batches.isEmpty())
        // Six entries arrived, so the next page starts after all of them.
        assertEquals(6, page.received)
        assertEquals(66, page.nextOffset)
        assertTrue(page.hasMore)
    }

    @Test
    fun hasMoreStopsAtTheTotalAndOnAnEmptyPage() {
        assertTrue(!StudentPage(emptyList(), 5, 0, 0).hasMore)
        assertTrue(!StudentPage(emptyList(), 2, 0, 2).hasMore)
        assertTrue(StudentPage(emptyList(), 3, 0, 2).hasMore)
    }

    @Test
    fun anEmptyWorkspaceIsAnEmptyPageNotAnError() {
        transport.on(ApiResponse(200, body(total = 0, rows = "")))
        val page = (list() as StudentListResult.Loaded).page
        assertTrue(page.students.isEmpty())
        assertEquals(0L, page.total)
        assertTrue(!page.hasMore)
    }

    @Test
    fun badAnswersAreServerErrorsNeverAnEmptyList() {
        val bodies = listOf(
            "",
            "not json",
            "[]",
            "{}",
            """{"students":[]}""",
            """{"total":"3","students":[]}""",
            """{"total":-1,"students":[]}""",
            """{"total":2}""",
        )
        for (text in bodies) {
            transport.on(ApiResponse(200, text))
            assertEquals(text, server, list())
        }
        for (status in listOf(400, 429, 500, 502, 503)) {
            transport.on(ApiResponse(status, "{}"))
            assertEquals("$status", server, list())
        }
    }

    @Test
    fun refusalsHaveTheirOwnStates() {
        transport.on(ApiResponse(404, """{"error":"No coaching workspace","needsSetup":true}"""))
        assertEquals(StudentListResult.NoWorkspace, list())
        transport.on(ApiResponse(404, "<html>Not found</html>"))
        assertEquals(server, list())
        transport.on(ApiResponse(403, """{"error":"x","code":"CLIENT_NOT_ALLOWED"}"""))
        assertEquals(StudentListResult.AppNotAllowed, list())
        transport.on(ApiResponse(403, """{"error":"Forbidden"}"""), ApiResponse(403, ""))
        assertEquals(StudentListResult.Forbidden, list())
        assertEquals(StudentListResult.Forbidden, list())
    }

    @Test
    fun noNetworkIsNotASignOut() {
        transport.offline()
        assertEquals(StudentListResult.Unreachable(UnreachableCause.NETWORK), list())
        assertEquals(SessionState.SignedIn, session.state)
    }

    @Test
    fun aRefusedTokenIsRenewedOnce() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, 9_000_000, "openid"))
        transport.on(ApiResponse(401, "{}"), ApiResponse(200, body()))
        assertTrue(list() is StudentListResult.Loaded)
        assertEquals(listOf(BASE to "A1", BASE to "A2"), transport.sent)
    }

    @Test
    fun aRevokedSessionSignsOut() {
        refresh = RefreshResult.Rejected
        transport.on(ApiResponse(401, "{}"))
        assertEquals(StudentListResult.SignedOut, list())
        assertEquals(SessionState.SignedOut(SignedOutReason.SESSION_REVOKED), session.state)
    }

    @Test
    fun withoutASessionNothingIsSent() {
        session.restore()
        assertEquals(StudentListResult.SignedOut, repository.list(StudentQuery()))
        assertEquals(0, transport.sent.size)
    }
}
