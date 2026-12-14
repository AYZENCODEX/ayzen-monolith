package tech.ayzen.okass.core.workspace.students

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.AuthorizedGet
import tech.ayzen.okass.core.workspace.Fetched
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResponses
import tech.ayzen.okass.core.workspace.WorkspaceResult
import java.net.URLEncoder

/**
 * Reads `GET /api/coaching/students` (it needs the `students.view` permission). No workspace id is sent: the server
 * derives it from the signed-in user. The caller only reaches this after the server confirmed the owner role; the server
 * still authorizes every request. The search text can be a name or a phone number, so it is sent only in the query of this
 * one request and is never logged or stored here.
 */
class HttpStudentRepository(session: SessionManager, transport: ApiTransport) : StudentRepository {
    private val api = AuthorizedGet(session, transport)

    override fun list(query: StudentQuery): StudentListResult {
        val offset = query.offset.coerceAtLeast(0)
        val response = when (val fetched = api.fetch(pathFor(query, offset))) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return failure(fetched.result)
        }
        return when {
            response.status == OK -> fromBody(response.body, offset)

            // A 404 without needsSetup is a wrong address or an old server, not a missing workspace.
            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(response.body) -> StudentListResult.NoWorkspace

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(response.body) == CLIENT_NOT_ALLOWED ->
                StudentListResult.AppNotAllowed

            response.status == FORBIDDEN -> StudentListResult.Forbidden

            else -> StudentListResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun fromBody(body: String, offset: Int): StudentListResult {
        val dto = StudentListParser.parse(body) ?: return StudentListResult.Unreachable(UnreachableCause.SERVER)
        val page = StudentListMapper.toPage(dto, offset) ?: return StudentListResult.Unreachable(UnreachableCause.SERVER)
        return StudentListResult.Loaded(page)
    }

    private fun failure(result: WorkspaceResult): StudentListResult = when (result) {
        WorkspaceResult.SignedOut -> StudentListResult.SignedOut
        is WorkspaceResult.Unreachable -> StudentListResult.Unreachable(result.cause)
        else -> StudentListResult.Unreachable(UnreachableCause.SERVER)
    }

    internal companion object {
        const val STUDENTS_PATH = "/api/coaching/students"
        private const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        private const val OK = 200
        private const val FORBIDDEN = 403
        private const val NOT_FOUND = 404

        /** At most 80 characters, never ending in half of a surrogate pair (which would be sent as a broken character). */
        private fun boundedSearch(text: String): String {
            val cut = text.trim().take(StudentQuery.MAX_SEARCH_LENGTH)
            return if (cut.isNotEmpty() && cut.last().isHighSurrogate()) cut.dropLast(1) else cut
        }

        /** Every value is bounded here, so no caller can ask for more than the server's own page limit. */
        fun pathFor(query: StudentQuery, offset: Int = query.offset.coerceAtLeast(0)): String {
            val limit = query.limit.coerceIn(1, StudentQuery.MAX_LIMIT)
            val enrolled = if (query.scope == StudentScope.ALL) "any" else "active"
            val parts = ArrayList<String>()
            parts.add("enrolled=$enrolled")
            parts.add("limit=$limit")
            parts.add("offset=$offset")
            val search = boundedSearch(query.search)
            if (search.isNotEmpty()) parts.add("search=" + URLEncoder.encode(search, "UTF-8"))
            query.batchId?.takeIf { it > 0 }?.let { parts.add("batchId=$it") }
            return "$STUDENTS_PATH?" + parts.joinToString("&")
        }
    }
}
