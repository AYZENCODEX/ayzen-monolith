package tech.ayzen.okass.core.auth

import net.openid.appauth.AuthorizationException
import net.openid.appauth.AuthorizationException.AuthorizationRequestErrors
import net.openid.appauth.AuthorizationException.GeneralErrors
import net.openid.appauth.AuthorizationException.TokenRequestErrors
import org.junit.Assert.assertEquals
import org.junit.Test

class RefreshFailureClassifierTest {
    private fun classify(exception: AuthorizationException?) = RefreshFailureClassifier.classify(exception)

    @Test
    fun invalidGrantEndsTheSession() {
        assertEquals(RefreshResult.Rejected, classify(TokenRequestErrors.INVALID_GRANT))
        assertEquals(RefreshResult.Rejected, classify(TokenRequestErrors.byString("invalid_grant")))
    }

    @Test
    fun otherTokenErrorsDoNotEndTheSession() {
        assertEquals(RefreshResult.Unavailable, classify(TokenRequestErrors.INVALID_CLIENT))
        assertEquals(RefreshResult.Unavailable, classify(TokenRequestErrors.UNAUTHORIZED_CLIENT))
        assertEquals(RefreshResult.Unavailable, classify(TokenRequestErrors.UNSUPPORTED_GRANT_TYPE))
        assertEquals(RefreshResult.Unavailable, classify(TokenRequestErrors.INVALID_REQUEST))
        assertEquals(RefreshResult.Unavailable, classify(TokenRequestErrors.INVALID_SCOPE))
        assertEquals(RefreshResult.Unavailable, classify(TokenRequestErrors.OTHER))
    }

    @Test
    fun networkServerAndParsingProblemsDoNotEndTheSession() {
        assertEquals(RefreshResult.Unavailable, classify(GeneralErrors.NETWORK_ERROR))
        assertEquals(RefreshResult.Unavailable, classify(GeneralErrors.SERVER_ERROR))
        assertEquals(RefreshResult.Unavailable, classify(GeneralErrors.JSON_DESERIALIZATION_ERROR))
        assertEquals(RefreshResult.Unavailable, classify(GeneralErrors.TOKEN_RESPONSE_CONSTRUCTION_ERROR))
    }

    @Test
    fun anAuthorizationErrorIsNotATokenGrantError() {
        assertEquals(RefreshResult.Unavailable, classify(AuthorizationRequestErrors.ACCESS_DENIED))
    }

    @Test
    fun noExceptionAtAllIsNotJudged() {
        assertEquals(RefreshResult.Unavailable, classify(null))
    }
}
