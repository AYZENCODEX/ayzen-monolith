package tech.ayzen.okass.core.workspace.students

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.AuthorizedGet
import tech.ayzen.okass.core.workspace.Fetched
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResponses
import tech.ayzen.okass.core.workspace.WorkspaceResult

/**
 * Reads `GET /api/coaching/students/:id/full` (it needs the `students.view` permission). Only the student id is sent:
 * the server derives the workspace from the signed-in user and answers 404 for a student of another one. The answer is
 * personal data; nothing here logs or stores it.
 */
class HttpStudentDetailRepository(session: SessionManager, transport: ApiTransport) : StudentDetailRepository {
    private val api = AuthorizedGet(session, transport)

    override fun detail(studentId: Long): StudentDetailResult {
        if (studentId <= 0) return StudentDetailResult.NotFound
        val response = when (val fetched = api.fetch(pathFor(studentId))) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return failure(fetched.result)
        }
        return when {
            response.status == OK -> fromBody(response.body, studentId)

            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(response.body) -> StudentDetailResult.NoWorkspace

            // Only the server's own JSON error means "no such student"; any other 404 is a wrong address or an old server.
            response.status == NOT_FOUND && StudentDetailParser.isNotFound(response.body) -> StudentDetailResult.NotFound

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(response.body) == CLIENT_NOT_ALLOWED ->
                StudentDetailResult.AppNotAllowed

            response.status == FORBIDDEN -> StudentDetailResult.Forbidden

            else -> StudentDetailResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun fromBody(body: String, studentId: Long): StudentDetailResult {
        val detail = StudentDetailParser.parse(body)
            ?.let(StudentDetailMapper::toDetail)
            // Never show one student's record under another's id.
            ?.takeIf { it.profile.id == studentId }
            ?: return StudentDetailResult.Unreachable(UnreachableCause.SERVER)
        return StudentDetailResult.Loaded(detail)
    }

    private fun failure(result: WorkspaceResult): StudentDetailResult = when (result) {
        WorkspaceResult.SignedOut -> StudentDetailResult.SignedOut
        is WorkspaceResult.Unreachable -> StudentDetailResult.Unreachable(result.cause)
        else -> StudentDetailResult.Unreachable(UnreachableCause.SERVER)
    }

    internal companion object {
        private const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        private const val OK = 200
        private const val FORBIDDEN = 403
        private const val NOT_FOUND = 404

        /** `days` is left to the server's default of 120. */
        fun pathFor(studentId: Long): String = "${HttpStudentRepository.STUDENTS_PATH}/$studentId/full"
    }
}
