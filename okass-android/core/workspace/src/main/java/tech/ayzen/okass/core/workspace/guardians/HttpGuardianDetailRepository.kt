package tech.ayzen.okass.core.workspace.guardians

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.AuthorizedGet
import tech.ayzen.okass.core.workspace.Fetched
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResponses
import tech.ayzen.okass.core.workspace.WorkspaceResult

/**
 * Reads one guardian by link id. The address holds only that number; the phone never travels in a path. The answer is
 * personal data: it is masked, bounded, never cached and never logged.
 */
class HttpGuardianDetailRepository(session: SessionManager, transport: ApiTransport) : GuardianDetailRepository {
    private val api = AuthorizedGet(session, transport)

    override fun detail(linkId: Long): GuardianDetailResult {
        if (linkId <= 0) return GuardianDetailResult.NotFound
        val response = when (val fetched = api.fetch(pathFor(linkId))) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return failure(fetched.result)
        }
        return when {
            response.status == OK ->
                GuardianDetailParser.parse(response.body, linkId)?.let { GuardianDetailResult.Loaded(it) }
                    ?: GuardianDetailResult.Unreachable(UnreachableCause.SERVER)

            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(response.body) -> GuardianDetailResult.NoWorkspace

            // Only the server's own "Guardian not found" means no such guardian; any other 404 is a wrong address.
            response.status == NOT_FOUND && response.body.contains(NOT_FOUND_TEXT) -> GuardianDetailResult.NotFound

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(response.body) == CLIENT_NOT_ALLOWED ->
                GuardianDetailResult.AppNotAllowed

            response.status == FORBIDDEN -> GuardianDetailResult.Forbidden

            else -> GuardianDetailResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun failure(result: WorkspaceResult): GuardianDetailResult = when (result) {
        WorkspaceResult.SignedOut -> GuardianDetailResult.SignedOut
        is WorkspaceResult.Unreachable -> GuardianDetailResult.Unreachable(result.cause)
        else -> GuardianDetailResult.Unreachable(UnreachableCause.SERVER)
    }

    internal companion object {
        private const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        private const val NOT_FOUND_TEXT = "Guardian not found"
        private const val OK = 200
        private const val FORBIDDEN = 403
        private const val NOT_FOUND = 404

        fun pathFor(linkId: Long): String = "/api/coaching/guardians/link/$linkId"
    }
}
