package tech.ayzen.okass.core.auth

import net.openid.appauth.AuthorizationException
import net.openid.appauth.AuthorizationException.GeneralErrors

/** Maps AppAuth's exceptions to [SignInFailure]. Kept free of Android calls so it runs in plain unit tests. */
internal object AuthFailureClassifier {
    fun isUserCancel(exception: AuthorizationException): Boolean = exception.type == AuthorizationException.TYPE_GENERAL_ERROR &&
        (exception.code == GeneralErrors.USER_CANCELED_AUTH_FLOW.code || exception.code == GeneralErrors.PROGRAM_CANCELED_AUTH_FLOW.code)

    fun classify(exception: AuthorizationException?): SignInFailure {
        if (exception == null) return SignInFailure.UNKNOWN
        return when (exception.type) {
            AuthorizationException.TYPE_GENERAL_ERROR -> classifyGeneral(exception.code)
            AuthorizationException.TYPE_OAUTH_AUTHORIZATION_ERROR -> classifyAuthorizationError(exception.error)
            AuthorizationException.TYPE_OAUTH_TOKEN_ERROR -> classifyTokenError(exception.error)
            else -> SignInFailure.UNKNOWN
        }
    }

    private fun classifyGeneral(code: Int): SignInFailure = when (code) {
        GeneralErrors.NETWORK_ERROR.code -> SignInFailure.NETWORK

        GeneralErrors.SERVER_ERROR.code,
        GeneralErrors.INVALID_DISCOVERY_DOCUMENT.code,
        -> SignInFailure.PROVIDER_CONFIGURATION

        GeneralErrors.JSON_DESERIALIZATION_ERROR.code,
        GeneralErrors.TOKEN_RESPONSE_CONSTRUCTION_ERROR.code,
        GeneralErrors.ID_TOKEN_PARSING_ERROR.code,
        GeneralErrors.ID_TOKEN_VALIDATION_ERROR.code,
        -> SignInFailure.INVALID_RESPONSE

        else -> SignInFailure.UNKNOWN
    }

    private fun classifyAuthorizationError(error: String?): SignInFailure = when (error) {
        "access_denied" -> SignInFailure.ACCESS_DENIED

        "unauthorized_client", "invalid_request", "invalid_scope", "unsupported_response_type", "server_error",
        "temporarily_unavailable",
        -> SignInFailure.PROVIDER_CONFIGURATION

        else -> SignInFailure.UNKNOWN
    }

    private fun classifyTokenError(error: String?): SignInFailure = when (error) {
        "invalid_client", "unauthorized_client", "unsupported_grant_type", "invalid_request", "invalid_scope" ->
            SignInFailure.PROVIDER_CONFIGURATION

        "invalid_grant" -> SignInFailure.INVALID_RESPONSE

        else -> SignInFailure.UNKNOWN
    }
}
