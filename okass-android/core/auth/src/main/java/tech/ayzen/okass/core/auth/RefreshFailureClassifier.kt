package tech.ayzen.okass.core.auth

import net.openid.appauth.AuthorizationException

/**
 * Decides what a failed refresh means for the session. Only the server saying `invalid_grant` ends it: that is the
 * answer for an expired, revoked or already-used refresh token. Everything else (no network, a timeout, a 5xx, an HTML
 * error page from a proxy, a client misconfiguration) says nothing about the session, so it is kept and retried later.
 * Kept free of Android calls so it runs in plain unit tests.
 */
internal object RefreshFailureClassifier {
    fun classify(exception: AuthorizationException?): RefreshResult {
        val rejected = exception != null &&
            exception.type == AuthorizationException.TYPE_OAUTH_TOKEN_ERROR &&
            exception.error == INVALID_GRANT
        return if (rejected) RefreshResult.Rejected else RefreshResult.Unavailable
    }

    private const val INVALID_GRANT = "invalid_grant"
}
