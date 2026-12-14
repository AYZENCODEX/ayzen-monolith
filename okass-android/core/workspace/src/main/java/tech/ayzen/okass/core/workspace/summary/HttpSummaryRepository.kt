package tech.ayzen.okass.core.workspace.summary

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.AuthorizedGet
import tech.ayzen.okass.core.workspace.Fetched
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResponses
import tech.ayzen.okass.core.workspace.WorkspaceResult

/**
 * Reads `GET /api/coaching/console/summary` (it needs the `console.view` permission). No workspace id is sent: the server
 * derives it from the signed-in user, and every number is an aggregate of that one workspace. The role check here only
 * decides what to show; the server still authorizes the request.
 */
class HttpSummaryRepository(session: SessionManager, transport: ApiTransport) : SummaryRepository {
    private val api = AuthorizedGet(session, transport)

    override fun load(days: Int): SummaryResult {
        val bounded = days.coerceIn(SummaryRepository.MIN_DAYS, SummaryRepository.MAX_DAYS)
        val response = when (val fetched = api.fetch("$SUMMARY_PATH?days=$bounded")) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return failure(fetched.result)
        }
        return when {
            response.status == OK -> fromBody(response.body)

            // A 404 without needsSetup is a wrong address or an old server, not a missing workspace.
            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(response.body) -> SummaryResult.NoWorkspace

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(response.body) == CLIENT_NOT_ALLOWED ->
                SummaryResult.AppNotAllowed

            response.status == FORBIDDEN -> SummaryResult.Forbidden

            else -> SummaryResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun fromBody(body: String): SummaryResult {
        val dto = ConsoleSummaryParser.parse(body) ?: return SummaryResult.Unreachable(UnreachableCause.SERVER)
        val summary = ConsoleSummaryMapper.toDomain(dto) ?: return SummaryResult.Unreachable(UnreachableCause.SERVER)
        return if (summary.role == OWNER_ROLE) SummaryResult.Loaded(summary) else SummaryResult.NotOwner
    }

    private fun failure(result: WorkspaceResult): SummaryResult = when (result) {
        WorkspaceResult.SignedOut -> SummaryResult.SignedOut
        is WorkspaceResult.Unreachable -> SummaryResult.Unreachable(result.cause)
        else -> SummaryResult.Unreachable(UnreachableCause.SERVER)
    }

    private companion object {
        const val SUMMARY_PATH = "/api/coaching/console/summary"
        const val OWNER_ROLE = "owner"
        const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        const val OK = 200
        const val FORBIDDEN = 403
        const val NOT_FOUND = 404
    }
}
