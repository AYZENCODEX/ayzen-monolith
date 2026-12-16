package tech.ayzen.okass.core.workspace

import tech.ayzen.okass.core.auth.SessionManager

/**
 * Resolves the workspace from the server. No workspace id is ever sent: the server derives it from the signed-in user.
 * The role check here only decides what to show; the server still authorizes every request.
 */
class HttpWorkspaceRepository(session: SessionManager, transport: ApiTransport) : WorkspaceRepository {
    private val api = AuthorizedGet(session, transport)

    override fun load(): WorkspaceResult {
        val response = when (val fetched = api.fetch(ME_PATH)) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return fetched.result
        }
        return when {
            response.status == OK -> fromMe(response.body)

            // A 404 without needsSetup is a wrong address or an old server, not a missing workspace.
            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(response.body) -> WorkspaceResult.NoWorkspace

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(response.body) == CLIENT_NOT_ALLOWED ->
                WorkspaceResult.AppNotAllowed

            else -> WorkspaceResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun fromMe(body: String): WorkspaceResult {
        val me = WorkspaceResponses.me(body) ?: return WorkspaceResult.Unreachable(UnreachableCause.SERVER)
        if (me.role != OWNER_ROLE) return WorkspaceResult.NotOwner
        // Owner only on the server, so it is asked only after the role check.
        val subscription = when (val fetched = api.fetch(SUBSCRIPTION_PATH)) {
            is Fetched.Answer -> subscriptionStatus(fetched.response)

            is Fetched.Failed -> {
                if (fetched.result == WorkspaceResult.SignedOut) return WorkspaceResult.SignedOut
                SubscriptionStatus.UNKNOWN
            }
        }
        return WorkspaceResult.Owner(me.workspace, subscription)
    }

    private fun subscriptionStatus(response: ApiResponse): SubscriptionStatus {
        if (response.status != OK) return SubscriptionStatus.UNKNOWN
        return when (WorkspaceResponses.lapsed(response.body)) {
            true -> SubscriptionStatus.EXPIRED
            false -> SubscriptionStatus.CURRENT
            null -> SubscriptionStatus.UNKNOWN
        }
    }

    private companion object {
        const val ME_PATH = "/api/coaching/me"
        const val SUBSCRIPTION_PATH = "/api/coaching/subscription"
        const val OWNER_ROLE = "owner"
        const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        const val OK = 200
        const val FORBIDDEN = 403
        const val NOT_FOUND = 404
    }
}
