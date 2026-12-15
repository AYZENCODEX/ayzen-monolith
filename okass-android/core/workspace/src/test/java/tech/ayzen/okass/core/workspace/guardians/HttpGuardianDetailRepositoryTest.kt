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

private val PAGE = """
{
 "guardian":{"phone":"01712345678","name":"Sample Guardian","relation":"father","whatsappOptIn":false,
   "links":[{"id":51,"studentId":7,"name":"Sample Guardian","relation":"father"},{"id":52,"studentId":8,"name":null,"relation":"father"}]},
 "students":[
  {"studentId":7,"fullName":"Sample One","nickname":"S1","schoolCollege":"Sample School","relation":"father",
   "batches":[{"id":3,"name":"Batch A"}],"dueBdt":1500,"absenceRatePct":0,"testPct":72},
  {"studentId":8,"fullName":"Sample Two","nickname":null,"schoolCollege":null,"relation":"father","batches":[],"dueBdt":0,"absenceRatePct":10,"testPct":null}],
 "payments":[{"id":90,"studentId":7,"amount":"1500.00","method":"bkash","status":"verified","period":"2026-11",
   "claimedAt":"2026-11-05T09:30:00.000Z","verifiedAt":null},
   {"id":91,"studentId":8,"amount":700,"method":null,"status":"pending","period":"2026-12","claimedAt":"not a date","verifiedAt":null}],
 "totals":{"students":2,"dueBdt":1500,"dueStudents":1,"avgAbsencePct":5,"avgTestPct":72,"atRisk":0}
}
""".trimIndent()

private class DetailNoStore : SessionStore {
    override fun load(): StoredSession = StoredSession.None

    override fun save(tokens: AuthTokens) = Unit

    override fun clear() = Unit
}

private class DetailTransport : ApiTransport {
    private val answers = ArrayDeque<() -> ApiResponse>()
    val sent = ArrayList<Pair<String, String>>()

    fun on(vararg responses: ApiResponse) = apply { responses.forEach { r -> answers.addLast { r } } }

    fun offline() = apply { answers.addLast { throw IOException("offline") } }

    override fun get(path: String, accessToken: String): ApiResponse {
        sent.add(path to accessToken)
        return answers.removeFirst().invoke()
    }
}

class HttpGuardianDetailRepositoryTest {
    private var now = 1_000_000L
    private val transport = DetailTransport()
    private val session = SessionManager(
        store = DetailNoStore(),
        refresher = object : TokenRefresher {
            override fun refresh(refreshToken: String): RefreshResult = RefreshResult.Unavailable
        },
        revoker = object : TokenRevoker {
            override fun revoke(token: String, isRefreshToken: Boolean): Boolean = true
        },
        clock = AuthClock { now },
    )
    private val repository = HttpGuardianDetailRepository(session, transport)

    private fun load(linkId: Long = 51): GuardianDetailResult {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        now += 60_000
        return repository.detail(linkId)
    }

    private fun answer(status: Int, body: String): GuardianDetailResult {
        transport.on(ApiResponse(status, body))
        return load()
    }

    private fun detail(body: String = PAGE) = (answer(200, body) as GuardianDetailResult.Loaded).detail

    @Test
    fun theAddressHoldsOnlyTheLinkId() {
        detail()
        assertEquals(listOf("/api/coaching/guardians/link/51" to "A1"), transport.sent)
    }

    @Test
    fun thePhoneIsMaskedAndNeverKept() {
        val d = detail()
        assertTrue(d.maskedPhone!!.contains(PhoneMask.HIDDEN))
        assertFalse(d.toString().contains("01712345678"))
    }

    @Test
    fun studentsPaymentsAndTotalsAreRead() {
        val d = detail()
        assertEquals("Sample Guardian", d.name)
        assertEquals(false, d.whatsappOptIn)
        assertEquals(listOf(7L, 8L), d.students.map { it.id })
        assertEquals(72, d.students[0].testPct)
        assertNull(d.students[1].testPct)
        assertEquals("Batch A", d.students[0].batches.single().name)
        assertEquals(1500L, d.payments[0].amountBdt)
        assertEquals(java.time.LocalDate.of(2026, 11, 5), d.payments[0].claimedOn)
        assertNull(d.payments[1].claimedOn)
        assertEquals(GuardianDetailTotals(2, 1500, 1, 72), d.totals)
    }

    @Test
    fun aPageForAnotherLinkIsRefused() {
        assertEquals(GuardianDetailResult.Unreachable(UnreachableCause.SERVER), answer(200, PAGE.replace("\"id\":51", "\"id\":99")))
    }

    @Test
    fun aBodyThatIsNotAPageIsAServerProblem() {
        assertEquals(GuardianDetailResult.Unreachable(UnreachableCause.SERVER), answer(200, "[]"))
        assertEquals(GuardianDetailResult.Unreachable(UnreachableCause.SERVER), answer(200, "{\"guardian\":{}}"))
    }

    @Test
    fun failuresAreMapped() {
        assertEquals(GuardianDetailResult.NotFound, answer(404, "{\"error\":\"Guardian not found\"}"))
        assertEquals(GuardianDetailResult.Unreachable(UnreachableCause.SERVER), answer(404, "<html>no route</html>"))
        assertEquals(GuardianDetailResult.Forbidden, answer(403, "{\"error\":\"Forbidden\"}"))
        assertEquals(GuardianDetailResult.AppNotAllowed, answer(403, "{\"code\":\"CLIENT_NOT_ALLOWED\"}"))
        assertEquals(GuardianDetailResult.Unreachable(UnreachableCause.SERVER), answer(500, ""))
    }

    @Test
    fun anInvalidIdIsNotSent() {
        assertEquals(GuardianDetailResult.NotFound, repository.detail(0))
        assertTrue(transport.sent.isEmpty())
    }
}
