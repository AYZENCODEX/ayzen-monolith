package tech.ayzen.okass.core.workspace.guardians

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.AuthorizedGet
import tech.ayzen.okass.core.workspace.Fetched
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResponses
import tech.ayzen.okass.core.workspace.WorkspaceResult

/**
 * Reads `GET /api/coaching/guardians` (it needs the `guardian.view` permission). Nothing is sent but the bearer token:
 * the server derives the workspace from the signed-in user. The answer is personal data. It is read into masked,
 * bounded models, never cached and never logged.
 */
class HttpGuardianDirectoryRepository(session: SessionManager, transport: ApiTransport) : GuardianDirectoryRepository {
    private val api = AuthorizedGet(session, transport)

    override fun directory(): GuardianDirectoryResult {
        val response = when (val fetched = api.fetch(GUARDIANS_PATH)) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return failure(fetched.result)
        }
        return when {
            response.status == OK -> fromBody(response.body)

            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(response.body) -> GuardianDirectoryResult.NoWorkspace

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(response.body) == CLIENT_NOT_ALLOWED ->
                GuardianDirectoryResult.AppNotAllowed

            response.status == FORBIDDEN -> GuardianDirectoryResult.Forbidden

            else -> GuardianDirectoryResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun fromBody(body: String): GuardianDirectoryResult {
        val directory = GuardianDirectoryParser.parse(body)?.let(GuardianDirectoryMapper::toDirectory)
            ?: return GuardianDirectoryResult.Unreachable(UnreachableCause.SERVER)
        return GuardianDirectoryResult.Loaded(directory)
    }

    private fun failure(result: WorkspaceResult): GuardianDirectoryResult = when (result) {
        WorkspaceResult.SignedOut -> GuardianDirectoryResult.SignedOut
        is WorkspaceResult.Unreachable -> GuardianDirectoryResult.Unreachable(result.cause)
        else -> GuardianDirectoryResult.Unreachable(UnreachableCause.SERVER)
    }

    internal companion object {
        private const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        private const val OK = 200
        private const val FORBIDDEN = 403
        private const val NOT_FOUND = 404

        /** No query: the server has no paging, search or filter on this route. */
        const val GUARDIANS_PATH = "/api/coaching/guardians"
    }
}
