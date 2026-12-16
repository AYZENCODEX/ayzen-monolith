package tech.ayzen.okass.core.workspace

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.auth.TokenResult
import java.io.IOException

internal sealed interface Fetched {
    class Answer(val response: ApiResponse) : Fetched

    class Failed(val result: WorkspaceResult) : Fetched
}

/** Sends a GET with the session's token. A 401 gets one renewed token and one retry, never more. */
internal class AuthorizedGet(private val session: SessionManager, private val transport: ApiTransport) {
    fun fetch(path: String): Fetched {
        var token = when (val first = session.accessToken()) {
            is TokenResult.Token -> first.accessToken
            else -> return failed(first)
        }
        return try {
            var response = transport.get(path, token)
            if (response.status == UNAUTHORIZED) {
                token = when (val renewed = session.onAccessTokenRejected(token)) {
                    is TokenResult.Token -> renewed.accessToken
                    else -> return failed(renewed)
                }
                response = transport.get(path, token)
                if (response.status == UNAUTHORIZED) {
                    // A freshly renewed token that is refused ends the session inside the manager.
                    val after = session.onAccessTokenRejected(token)
                    if (after is TokenResult.SignedOut) return failed(after)
                }
            }
            Fetched.Answer(response)
        } catch (_: IOException) {
            Fetched.Failed(WorkspaceResult.Unreachable(UnreachableCause.NETWORK))
        }
    }

    private fun failed(result: TokenResult): Fetched {
        val state = if (result is TokenResult.SignedOut) {
            WorkspaceResult.SignedOut
        } else {
            WorkspaceResult.Unreachable(UnreachableCause.NETWORK)
        }
        return Fetched.Failed(state)
    }

    private companion object {
        const val UNAUTHORIZED = 401
    }
}
