package tech.ayzen.okass.students

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.ApiResponse
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.guardians.HttpGuardianDetailRepository
import tech.ayzen.okass.core.workspace.students.HttpStudentDetailRepository
import tech.ayzen.okass.guardians.GuardianDetailProblem
import tech.ayzen.okass.guardians.GuardianDetailUiState
import tech.ayzen.okass.guardians.GuardianDetailViewModel
import tech.ayzen.okass.guardians.canRetry
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceExecutors

/**
 * Part 6D-3. The app asks for ids; the server decides whose they are. This server owns ONE workspace (student 7 and
 * guardian link 51, sample people) and answers what `coaching-ops.ts` answers for an id of another workspace: 404 with its
 * JSON error. The test checks that the app then shows "not found" and nothing of the record it showed before, and that it
 * never lets one record stand under another id.
 */
private const val OWN_STUDENT = """
{"student":{"id":7,"fullName":"Sample One"},"batches":[],"payments":[],"progress":[],"guardians":[],
 "metrics":{},"payment":{"dueBdt":0,"paidBdt":0,"state":"paid"},"invoices":[],"tests":[],"attendance":null}
"""

private const val OTHER_STUDENT = """
{"student":{"id":99,"fullName":"Other Workspace Student"},"batches":[],"payments":[],"progress":[],"guardians":[],
 "metrics":{},"payment":{"dueBdt":0,"paidBdt":0,"state":"paid"},"invoices":[],"tests":[],"attendance":null}
"""

private fun guardianPage(linkId: Int, name: String) = """
{"guardian":{"phone":"01712345678","name":"$name","relation":"father","whatsappOptIn":false,
  "links":[{"id":$linkId,"studentId":7,"name":"$name","relation":"father"}]},
 "students":[{"studentId":7,"fullName":"Sample One","nickname":null,"schoolCollege":null,"relation":"father",
   "batches":[],"dueBdt":0,"absenceRatePct":0,"testPct":null}],
 "payments":[],"totals":{"students":1,"dueBdt":0,"dueStudents":1,"avgAbsencePct":null,"avgTestPct":null,"atRisk":0}}
"""

private const val CLIENT_REFUSED = """{"error":"This client may not use the coaching API","code":"CLIENT_NOT_ALLOWED"}"""
private const val GUARDIAN_MISSING = """{"error":"Guardian not found"}"""

private class OneWorkspaceServer : ApiTransport {
    val paths = ArrayList<String>()
    var misleading = false
    var clientNotAllowed = false

    override fun get(path: String, accessToken: String): ApiResponse {
        paths.add(path)
        if (clientNotAllowed) return ApiResponse(403, CLIENT_REFUSED)
        return when {
            path == "/api/coaching/students/7/full" -> ApiResponse(200, OWN_STUDENT)

            path.matches(Regex("/api/coaching/students/\\d+/full")) ->
                if (misleading) ApiResponse(200, OWN_STUDENT) else ApiResponse(404, """{"error":"Student not found"}""")

            path == "/api/coaching/guardians/link/51" -> ApiResponse(200, guardianPage(51, "Sample Guardian"))

            path.matches(Regex("/api/coaching/guardians/link/\\d+")) ->
                if (misleading) ApiResponse(200, guardianPage(51, "Sample Guardian")) else ApiResponse(404, GUARDIAN_MISSING)

            else -> ApiResponse(404, "<html>Cannot GET</html>")
        }
    }
}

class CrossWorkspacePipelineTest {
    private val server = OneWorkspaceServer()
    private val manager = testManager(InMemorySessionStore())
    private val holder = testHolder(manager).apply {
        onSignedIn(AuthTokens("A1", "R1", null, 5_000_000L, "openid")) {}
    }
    private val executors = WorkspaceExecutors(directExecutor, directExecutor)
    private val students = StudentDetailViewModel(HttpStudentDetailRepository(manager, server), holder, executors)
    private val guardians = GuardianDetailViewModel(HttpGuardianDetailRepository(manager, server), holder, executors)

    @Test
    fun aStudentOfAnotherWorkspaceIsNotFoundAndTheEarlierRecordIsGone() {
        students.open(7)
        assertTrue(students.state is StudentDetailUiState.Loaded)
        students.open(99)
        assertEquals(StudentDetailUiState.Unavailable(StudentDetailProblem.NOT_FOUND), students.state)
        assertFalse(students.state.toString().contains("Sample One"))
    }

    @Test
    fun aGuardianOfAnotherWorkspaceIsNotFoundAndTheEarlierRecordIsGone() {
        guardians.open(51)
        assertTrue(guardians.state is GuardianDetailUiState.Loaded)
        guardians.open(77)
        assertEquals(GuardianDetailUiState.Unavailable(GuardianDetailProblem.NOT_FOUND), guardians.state)
        assertFalse(guardians.state.toString().contains("Sample Guardian"))
    }

    @Test
    fun aServerThatAnswersWithTheWrongRecordIsNeverShownUnderTheAskedId() {
        server.misleading = true
        students.open(99)
        assertEquals(StudentDetailUiState.Unavailable(StudentDetailProblem.SERVER), students.state)
        guardians.open(77)
        assertEquals(GuardianDetailUiState.Unavailable(GuardianDetailProblem.SERVER), guardians.state)
    }

    @Test
    fun aClientThatIsNotAllowedGetsNothingAndNoRetry() {
        server.clientNotAllowed = true
        students.open(7)
        guardians.open(51)
        assertEquals(StudentDetailUiState.Unavailable(StudentDetailProblem.NOT_ALLOWED), students.state)
        assertEquals(GuardianDetailUiState.Unavailable(GuardianDetailProblem.NOT_ALLOWED), guardians.state)
        assertFalse(StudentDetailProblem.NOT_ALLOWED.canRetry)
        assertFalse(GuardianDetailProblem.NOT_ALLOWED.canRetry)
        assertEquals(2, server.paths.size)
    }

    @Test
    fun onlyIdsAreSentNeverAPhoneNumberOrAWorkspace() {
        students.open(7)
        students.open(99)
        guardians.open(51)
        guardians.open(77)
        assertEquals(
            listOf(
                "/api/coaching/students/7/full",
                "/api/coaching/students/99/full",
                "/api/coaching/guardians/link/51",
                "/api/coaching/guardians/link/77",
            ),
            server.paths,
        )
        assertTrue(server.paths.none { it.contains("phone", true) || it.contains("workspace", true) || it.contains("?") })
    }
}
