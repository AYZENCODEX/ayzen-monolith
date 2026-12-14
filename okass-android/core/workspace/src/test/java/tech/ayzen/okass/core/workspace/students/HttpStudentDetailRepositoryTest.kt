package tech.ayzen.okass.core.workspace.students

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

private const val PATH = "/api/coaching/students/7/full"
private const val PHONE = "01700000000"

/** The shape the server sends, with sample people. Extra columns are there to prove they are ignored. */
private val FULL_BODY = """
{
 "student":{"id":7,"workspaceId":1,"fullName":"Sample One","nickname":"S1","schoolCollege":"Sample School",
   "curriculum":"Sample Curriculum","fatherName":"Sample Father","motherName":"","address":null,
   "residentialAddress":"Sample Road","createdBy":1,"createdAt":"2026-01-01T00:00:00.000Z"},
 "batches":[{"batchId":3,"status":"active","joinedAt":"2026-01-02","batchName":"Batch A"}],
 "payments":[{"id":31,"invoiceId":21,"method":"cash","amount":1500,"status":"verified",
   "verifiedAt":"2026-02-02T10:00:00.000Z","createdAt":"2026-02-01T10:00:00.000Z","period":"2026-02"}],
 "progress":[{"batchId":3,"batchName":"Batch A","topicsTotal":2,"topicsDone":1,
   "topics":[{"id":41,"title":"Topic 1","status":"completed","masteryPct":80},
             {"id":42,"title":"Topic 2","status":"planned","masteryPct":null}]}],
 "guardians":[{"id":51,"workspaceId":1,"studentId":7,"name":"Sample Guardian","phone":"$PHONE","relation":"father",
   "whatsappOptIn":true}],
 "metrics":{"absenceRatePct":12.5,"testPerformancePct":78,"sessions":8,"present":7,"absent":1},
 "payment":{"dueBdt":2500,"paidBdt":0,"state":"due"},
 "invoices":[{"id":21,"period":"2026-02","amount":1500,"dueAt":"2026-02-10","status":"paid",
   "paidAt":"2026-02-02T10:00:00.000Z","voidNote":null}],
 "tests":[{"id":61,"testId":9,"marks":"78.50","recordedAt":"2026-02-05T00:00:00.000Z","title":"Weekly 1",
   "maxMarks":100,"testDate":"2026-02-04"},
          {"id":62,"testId":10,"marks":null,"title":"Weekly 2","maxMarks":50,"testDate":"2026-02-11"}],
 "attendance":{"startIso":"2026-01-01","endIso":"2026-04-30","max":1,"cells":[
   {"date":"2026-01-01","present":0,"absent":0,"late":0,"total":0,"status":"none"},
   {"date":"2026-01-02","present":0,"absent":0,"late":1,"total":1,"status":"late"}]}
}
""".trimIndent()

private const val MINIMAL_BODY = """{"student":{"id":7,"fullName":"Sample One"}}"""

private class NoStore : SessionStore {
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

class HttpStudentDetailRepositoryTest {
    private var now = 1_000_000L
    private var refresh: RefreshResult = RefreshResult.Unavailable
    private val transport = DetailTransport()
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
    private val repository = HttpStudentDetailRepository(session, transport)
    private val server = StudentDetailResult.Unreachable(UnreachableCause.SERVER)

    private fun load(id: Long = 7): StudentDetailResult {
        session.onSignedIn(AuthTokens("A1", "R1", null, now + 3_600_000, "openid"))
        now += 60_000
        return repository.detail(id)
    }

    private fun loaded(body: String): StudentDetail {
        transport.on(ApiResponse(200, body))
        return (load() as StudentDetailResult.Loaded).student
    }

    private fun answer(status: Int, body: String): StudentDetailResult {
        transport.on(ApiResponse(status, body))
        return load()
    }

    @Test
    fun onlyTheStudentIdIsSentWithTheBearerToken() {
        loaded(FULL_BODY)
        assertEquals(listOf(PATH to "A1"), transport.sent)
    }

    @Test
    fun theProfileEnrolmentsAndGuardiansAreRead() {
        val student = loaded(FULL_BODY)
        assertEquals(
            StudentProfile(
                7, "Sample One", "S1", "Sample School", "Sample Curriculum", "Sample Father", null, null, "Sample Road",
            ),
            student.profile,
        )
        assertEquals(listOf(StudentEnrollment(3, "Batch A", "active", "2026-01-02")), student.enrollments)
        assertEquals(listOf(StudentGuardian(51, "Sample Guardian", "father", true)), student.guardians)
    }

    @Test
    fun theGuardianPhoneIsNeverKept() {
        assertTrue(FULL_BODY.contains(PHONE))
        assertFalse(loaded(FULL_BODY).toString().contains(PHONE))
    }

    @Test
    fun moneyIsReadAsSent() {
        val student = loaded(FULL_BODY)
        assertEquals(StudentDues(2500, "due"), student.dues)
        assertEquals(
            listOf(StudentInvoice(21, "2026-02", 1500, "2026-02-10", "paid", "2026-02-02T10:00:00.000Z")),
            student.invoices,
        )
        val payment = student.payments!!.single()
        assertEquals(31L, payment.id)
        assertEquals(21L, payment.invoiceId)
        assertEquals(1500L, payment.amount)
        assertEquals("cash", payment.method)
        assertEquals("verified", payment.status)
    }

    @Test
    fun marksArriveAsAStringAndAnUnmarkedPaperIsNotZero() {
        val tests = loaded(FULL_BODY).tests!!
        assertEquals(StudentTestResult(61, "Weekly 1", "2026-02-04", 78.5, 100), tests[0])
        assertNull(tests[1].marks)
    }

    @Test
    fun percentagesProgressAndAttendanceAreRead() {
        val student = loaded(FULL_BODY)
        assertEquals(StudentMetrics(12.5, 78.0, 8, 7, 1), student.metrics)
        assertEquals(listOf(80.0, null), student.progress!!.single().topics.map { it.masteryPct })
        assertEquals(
            StudentAttendance("2026-01-01", "2026-04-30", listOf(AttendanceDay("2026-01-02", 0, 0, 1, "late"))),
            student.attendance,
        )
    }

    @Test
    fun aSectionThatWasNotSentIsNullAndAnEmptyOneIsEmpty() {
        val student = loaded(MINIMAL_BODY)
        assertNull(student.enrollments)
        assertNull(student.guardians)
        assertNull(student.metrics)
        assertNull(student.dues)
        assertNull(student.invoices)
        assertNull(student.payments)
        assertNull(student.tests)
        assertNull(student.progress)
        assertNull(student.attendance)

        val empty = loaded("""{"student":{"id":7,"fullName":"Sample One"},"invoices":[],"tests":{}}""")
        assertEquals(emptyList<StudentInvoice>(), empty.invoices)
        assertNull(empty.tests)
    }

    @Test
    fun aWrongTypeBecomesNullAndTheRowStays() {
        val student = loaded(
            """{"student":{"id":7,"fullName":"Sample One"},""" +
                """"invoices":[{"id":1,"amount":"1500"},{"id":2,"amount":10.5},{"amount":3},"x"],""" +
                """"metrics":{"absenceRatePct":null,"sessions":"8"},"payment":{}}""",
        )
        assertEquals(listOf(1L, 2L), student.invoices!!.map { it.id })
        assertEquals(listOf(null, null), student.invoices!!.map { it.amount })
        assertNull(student.metrics!!.absenceRatePct)
        assertNull(student.metrics!!.sessions)
        assertNull(student.dues!!.dueBdt)
    }

    @Test
    fun anAnswerWithoutTheStudentOrAboutAnotherStudentIsRefused() {
        val bodies = listOf(
            "not json",
            "[]",
            "{}",
            """{"student":{"id":7}}""",
            """{"student":{"id":"7","fullName":"Sample One"}}""",
            """{"student":{"id":8,"fullName":"Sample Two"}}""",
        )
        bodies.forEach { assertEquals(it, server, answer(200, it)) }
    }

    @Test
    fun aMissingStudentIsNotFound() {
        assertEquals(StudentDetailResult.NotFound, answer(404, """{"error":"Student not found"}"""))
    }

    @Test
    fun anUnrecognised404IsAServerProblem() {
        assertEquals(server, answer(404, "<html>Not Found</html>"))
    }

    @Test
    fun aNonPositiveIdIsNotRequested() {
        assertEquals(StudentDetailResult.NotFound, load(0))
        assertTrue(transport.sent.isEmpty())
    }

    @Test
    fun refusalsAreDistinct() {
        assertEquals(StudentDetailResult.NoWorkspace, answer(404, """{"error":"x","needsSetup":true}"""))
        assertEquals(StudentDetailResult.AppNotAllowed, answer(403, """{"code":"CLIENT_NOT_ALLOWED"}"""))
        assertEquals(StudentDetailResult.Forbidden, answer(403, """{"code":"FORBIDDEN"}"""))
        assertEquals(server, answer(500, ""))
    }

    @Test
    fun noNetworkIsReported() {
        transport.offline()
        assertEquals(StudentDetailResult.Unreachable(UnreachableCause.NETWORK), load())
    }

    @Test
    fun aRejectedTokenIsRenewedOnce() {
        refresh = RefreshResult.Refreshed(AuthTokens("A2", "R2", null, now + 7_200_000, "openid"))
        transport.on(ApiResponse(401, ""), ApiResponse(200, MINIMAL_BODY))
        assertTrue(load() is StudentDetailResult.Loaded)
        assertEquals(listOf("A1", "A2"), transport.sent.map { it.second })
    }

    @Test
    fun aRefusedRefreshSignsOut() {
        refresh = RefreshResult.Rejected
        transport.on(ApiResponse(401, ""))
        assertEquals(StudentDetailResult.SignedOut, load())
    }
}
