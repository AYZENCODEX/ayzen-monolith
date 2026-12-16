package tech.ayzen.okass.core.workspace.guardians

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthClock
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.RefreshResult
import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.auth.SessionStore
import tech.ayzen.okass.core.auth.StoredSession
import tech.ayzen.okass.core.auth.TokenRefresher
import tech.ayzen.okass.core.auth.TokenRevoker
import tech.ayzen.okass.core.workspace.ApiResponse
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.UnreachableCause
import java.io.IOException

private const val PATH = "/api/coaching/guardians"
private const val PHONE = "01712345678"
private const val PHONE_WITH_CODE = "+8801812345678"
private const val H = PhoneMask.HIDDEN

/** The shape the server sends, with sample people. Extra columns are there to prove they are ignored. */
private val FULL_BODY = """
{
 "guardians":[
  {"linkId":51,"phone":"$PHONE","name":"Sample Guardian","relation":"father","whatsappOptIn":true,"dueBdt":2500,
   "students":[
     {"id":7,"fullName":"Sample One","dueBdt":1500,"batches":[{"id":3,"name":"Batch A"}]},
     {"id":8,"fullName":"Sample Two","dueBdt":1000,"batches":[]}]},
  {"linkId":52,"phone":"$PHONE_WITH_CODE","name":null,"relation":"mother","whatsappOptIn":false,"dueBdt":0,
   "students":[{"id":9,"fullName":"Sample Three","dueBdt":0,"batches":[{"id":3,"name":"Batch A"}]}]}
 ],
 "withoutGuardian":[{"id":11,"fullName":"Sample Four"}],
 "totals":{"guardians":2,"withDue":1,"whatsappOff":1,"withoutGuardian":1}
}
""".trimIndent()

private fun rows(count: Int) = (1..count).joinToString(",") {
    """{"linkId":$it,"phone":"0170000${it.toString().padStart(4, '0')}","name":"Sample $it","relation":"father",
        "whatsappOptIn":true,"dueBdt":0,"students":[]}"""
}

private class NoStore : SessionStore {
    override fun load(): StoredSession = StoredSession.None

    override fun save(tokens: AuthTokens) = Unit

    override fun clear() = Unit
}

private class GuardianTransport : ApiTransport {
    private val answers = ArrayDeque<() -> ApiResponse>()
    val sent = ArrayList<Pair<String, String>>()

    fun on(vararg responses: ApiResponse) = apply { responses.forEach { r -> answers.addLast { r } } }

    fun offline() = apply { answers.addLast { throw IOException("offline") } }

    override fun get(path: String, accessToken: String): ApiResponse {
        sent.add(path to accessToken)
        return answers.removeFirst().invoke()
    }
}

class HttpGuardianDirectoryRepositoryTest {
    private var now = 1_000_000L
    private var refresh: RefreshResult = RefreshResult.Unavailable
    private val transport = GuardianTransport()
    private val session = SessionManager(
        store = NoStore(),
        refresher = object : TokenRefresher {
            override fun refresh(refreshToken: String): RefreshResult = refresh
        },
        revoker = object : TokenRevoker {
            override fun revoke(token: String, isRefreshToken: Boolean): Boolean = true
        },
        clock = AuthClock { now },
    )
    private val repository = HttpGuardianDirectoryRepository(session, transport)
    private val server = GuardianDirectoryResult.Unreachable(UnreachableCause.SERVER)

    private fun load(): GuardianDirectoryResult {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        now += 60_000
        return repository.directory()
    }

    private fun loaded(body: String): GuardianDirectory {
        transport.on(ApiResponse(200, body))
        return (load() as GuardianDirectoryResult.Loaded).directory
    }

    private fun answer(status: Int, body: String): GuardianDirectoryResult {
        transport.on(ApiResponse(status, body))
        return load()
    }

    @Test
    fun onlyTheListPathIsSentWithTheBearerToken() {
        loaded(FULL_BODY)
        assertEquals(listOf(PATH to "A1"), transport.sent)
    }

    @Test
    fun guardiansAreReadWithTheirChildrenAndBatches() {
        val directory = loaded(FULL_BODY)
        assertEquals(listOf(51L, 52L), directory.guardians.map { it.linkId })
        val first = directory.guardians.first()
        assertEquals("Sample Guardian", first.name)
        assertEquals("father", first.relation)
        assertEquals(true, first.whatsappOptIn)
        assertEquals(2500L, first.dueBdt)
        assertEquals(
            listOf(
                GuardianChild(7, "Sample One", 1500, listOf(GuardianBatch(3, "Batch A"))),
                GuardianChild(8, "Sample Two", 1000, emptyList()),
            ),
            first.students,
        )
        assertNull(directory.guardians[1].name)
        assertEquals(false, directory.guardians[1].whatsappOptIn)
    }

    @Test
    fun phonesAreMasked() {
        val directory = loaded(FULL_BODY)
        assertEquals("017$H$H$H$H$H${H}78", directory.guardians[0].maskedPhone)
        assertEquals("+880$H$H$H$H$H$H${H}678", directory.guardians[1].maskedPhone)
    }

    @Test
    fun noFullPhoneIsKeptAnywhere() {
        assertTrue(FULL_BODY.contains(PHONE))
        val text = loaded(FULL_BODY).toString()
        assertFalse(text.contains(PHONE))
        assertFalse(text.contains("12345"))
        assertFalse(text.contains("81234"))
    }

    @Test
    fun totalsAndStudentsWithoutAGuardianAreRead() {
        val directory = loaded(FULL_BODY)
        assertEquals(GuardianTotals(2, 1, 1), directory.totals)
        assertEquals(listOf(StudentWithoutGuardian(11, "Sample Four")), directory.withoutGuardian)
        assertFalse(directory.withoutGuardianMayBeMore)
        assertFalse(directory.truncated)
    }

    @Test
    fun aMissingFigureIsNullNotZero() {
        val directory = loaded("""{"guardians":[{"linkId":5,"dueBdt":"100"}]}""")
        assertNull(directory.guardians.single().dueBdt)
        assertNull(directory.guardians.single().maskedPhone)
        assertNull(directory.totals)
    }

    @Test
    fun aRowWithNoIdIsLeftOutAndAnIdSeenAlreadyIsNotShownTwice() {
        val directory = loaded(
            """{"guardians":[{"name":"No Id"},{"linkId":5,"name":"First"},{"linkId":5,"name":"Again"},{"linkId":6}]}""",
        )
        assertEquals(listOf(5L, 6L), directory.guardians.map { it.linkId })
        assertEquals("First", directory.guardians.first().name)
    }

    @Test
    fun blankNamesAreNullNotEmptyText() {
        val guardian = loaded("""{"guardians":[{"linkId":5,"name":"  ","relation":""}]}""").guardians.single()
        assertNull(guardian.name)
        assertNull(guardian.relation)
    }

    @Test
    fun aNoGuardianWorkspaceIsAnEmptyListNotAnError() {
        val directory = loaded("""{"guardians":[],"withoutGuardian":[],"totals":{"guardians":0,"withDue":0,"whatsappOff":0}}""")
        assertEquals(emptyList<GuardianSummary>(), directory.guardians)
        assertEquals(GuardianTotals(0, 0, 0), directory.totals)
    }

    @Test
    fun aVeryLargeListIsCutAndSaysSo() {
        val directory = loaded("""{"guardians":[${rows(GuardianDirectory.MAX_GUARDIANS + 25)}],"totals":{"guardians":525}}""")
        assertEquals(GuardianDirectory.MAX_GUARDIANS, directory.guardians.size)
        assertTrue(directory.truncated)
        assertEquals(1L, directory.guardians.first().linkId)
        // The real count is still the server's.
        assertEquals(525L, directory.totals!!.guardians)
    }

    @Test
    fun aListExactlyAtTheLimitIsNotTruncated() {
        val directory = loaded("""{"guardians":[${rows(GuardianDirectory.MAX_GUARDIANS)}]}""")
        assertEquals(GuardianDirectory.MAX_GUARDIANS, directory.guardians.size)
        assertFalse(directory.truncated)
    }

    @Test
    fun theServersSilentLimitOnUnlinkedStudentsIsReported() {
        fun unlinked(count: Int) = (1..count).joinToString(",") { """{"id":$it,"fullName":"Sample $it"}""" }
        val atLimit = loaded("""{"guardians":[],"withoutGuardian":[${unlinked(GuardianDirectory.SERVER_WITHOUT_GUARDIAN_LIMIT)}]}""")
        assertTrue(atLimit.withoutGuardianMayBeMore)
        val below = loaded("""{"guardians":[],"withoutGuardian":[${unlinked(GuardianDirectory.SERVER_WITHOUT_GUARDIAN_LIMIT - 1)}]}""")
        assertFalse(below.withoutGuardianMayBeMore)
    }

    @Test
    fun aBodyWithoutAGuardianListIsNotAnEmptyDirectory() {
        assertEquals(server, answer(200, """{"totals":{"guardians":0}}"""))
        assertEquals(server, answer(200, "[]"))
        assertEquals(server, answer(200, "not json"))
        assertEquals(server, answer(200, ""))
    }

    @Test
    fun refusalsAreDistinct() {
        assertEquals(GuardianDirectoryResult.NoWorkspace, answer(404, """{"error":"x","needsSetup":true}"""))
        assertEquals(GuardianDirectoryResult.AppNotAllowed, answer(403, """{"code":"CLIENT_NOT_ALLOWED"}"""))
        assertEquals(GuardianDirectoryResult.Forbidden, answer(403, """{"code":"FORBIDDEN"}"""))
        assertEquals(server, answer(500, ""))
        assertEquals(server, answer(404, """{"error":"Not found"}"""))
    }

    @Test
    fun noNetworkIsReported() {
        transport.offline()
        assertEquals(GuardianDirectoryResult.Unreachable(UnreachableCause.NETWORK), load())
    }

    @Test
    fun aRejectedTokenIsRenewedOnce() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, now + 7_200_000, "openid"))
        transport.on(ApiResponse(401, ""), ApiResponse(200, """{"guardians":[]}"""))
        assertTrue(load() is GuardianDirectoryResult.Loaded)
        assertEquals(listOf("A1", "A2"), transport.sent.map { it.second })
    }

    @Test
    fun aRefusedRefreshSignsOut() {
        refresh = RefreshResult.Rejected
        transport.on(ApiResponse(401, ""))
        assertEquals(GuardianDirectoryResult.SignedOut, load())
    }
}
