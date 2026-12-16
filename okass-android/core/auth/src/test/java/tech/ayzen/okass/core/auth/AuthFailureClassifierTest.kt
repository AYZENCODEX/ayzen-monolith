package tech.ayzen.okass.core.auth

import net.openid.appauth.AuthorizationException
import net.openid.appauth.AuthorizationException.AuthorizationRequestErrors
import net.openid.appauth.AuthorizationException.GeneralErrors
import net.openid.appauth.AuthorizationException.TokenRequestErrors
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthFailureClassifierTest {
    private fun classify(exception: AuthorizationException?) = AuthFailureClassifier.classify(exception)

    @Test
    fun userAndProgramCancelAreCancellationsNotFailures() {
        assertTrue(AuthFailureClassifier.isUserCancel(GeneralErrors.USER_CANCELED_AUTH_FLOW))
        assertTrue(AuthFailureClassifier.isUserCancel(GeneralErrors.PROGRAM_CANCELED_AUTH_FLOW))
        assertFalse(AuthFailureClassifier.isUserCancel(GeneralErrors.NETWORK_ERROR))
        assertFalse(AuthFailureClassifier.isUserCancel(AuthorizationRequestErrors.ACCESS_DENIED))
    }

    @Test
    fun networkProblemsAreNetwork() {
        assertEquals(SignInFailure.NETWORK, classify(GeneralErrors.NETWORK_ERROR))
    }

    @Test
    fun serverAndDiscoveryProblemsArePlainProviderConfiguration() {
        assertEquals(SignInFailure.PROVIDER_CONFIGURATION, classify(GeneralErrors.SERVER_ERROR))
        assertEquals(SignInFailure.PROVIDER_CONFIGURATION, classify(GeneralErrors.INVALID_DISCOVERY_DOCUMENT))
        assertEquals(SignInFailure.PROVIDER_CONFIGURATION, classify(AuthorizationRequestErrors.UNAUTHORIZED_CLIENT))
        assertEquals(SignInFailure.PROVIDER_CONFIGURATION, classify(AuthorizationRequestErrors.INVALID_REQUEST))
        assertEquals(SignInFailure.PROVIDER_CONFIGURATION, classify(TokenRequestErrors.INVALID_CLIENT))
    }

    @Test
    fun deniedAccessIsAccessDenied() {
        assertEquals(SignInFailure.ACCESS_DENIED, classify(AuthorizationRequestErrors.ACCESS_DENIED))
    }

    @Test
    fun badIdTokensAndResponsesAreInvalidResponse() {
        assertEquals(SignInFailure.INVALID_RESPONSE, classify(GeneralErrors.ID_TOKEN_VALIDATION_ERROR))
        assertEquals(SignInFailure.INVALID_RESPONSE, classify(GeneralErrors.ID_TOKEN_PARSING_ERROR))
        assertEquals(SignInFailure.INVALID_RESPONSE, classify(GeneralErrors.JSON_DESERIALIZATION_ERROR))
        assertEquals(SignInFailure.INVALID_RESPONSE, classify(TokenRequestErrors.INVALID_GRANT))
    }

    @Test
    fun missingExceptionIsUnknown() {
        assertEquals(SignInFailure.UNKNOWN, classify(null))
    }
}
