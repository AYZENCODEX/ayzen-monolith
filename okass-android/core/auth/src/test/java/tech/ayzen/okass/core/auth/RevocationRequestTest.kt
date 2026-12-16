package tech.ayzen.okass.core.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class RevocationRequestTest {
    private val issuer = "https://api.ayzen.tech"

    @Test
    fun theAdvertisedEndpointOfTheIssuerIsUsed() {
        assertEquals(
            "https://api.ayzen.tech/oidc/revoke",
            RevocationRequest.endpoint(issuer, "https://api.ayzen.tech/oidc/revoke").toString(),
        )
    }

    @Test
    fun hostAndSchemeCompareWithoutCaseAndDefaultPortsAreEqual() {
        assertEquals(
            "https://API.ayzen.tech:443/oidc/revoke",
            RevocationRequest.endpoint(issuer, "https://API.ayzen.tech:443/oidc/revoke").toString(),
        )
    }

    @Test
    fun anotherHostIsRefusedSoTokensCannotBeRedirected() {
        assertNull(RevocationRequest.endpoint(issuer, "https://evil.example/oidc/revoke"))
        assertNull(RevocationRequest.endpoint(issuer, "https://api.ayzen.tech.evil.example/oidc/revoke"))
        assertNull(RevocationRequest.endpoint(issuer, "https://evil.example@api.ayzen.tech.evil.example/oidc/revoke"))
    }

    @Test
    fun aDowngradeToPlainHttpOrAnotherPortIsRefused() {
        assertNull(RevocationRequest.endpoint(issuer, "http://api.ayzen.tech/oidc/revoke"))
        assertNull(RevocationRequest.endpoint(issuer, "https://api.ayzen.tech:8443/oidc/revoke"))
    }

    @Test
    fun missingBlankOrMalformedEndpointsGiveNothing() {
        assertNull(RevocationRequest.endpoint(issuer, null))
        assertNull(RevocationRequest.endpoint(issuer, ""))
        assertNull(RevocationRequest.endpoint(issuer, "  "))
        assertNull(RevocationRequest.endpoint(issuer, "https://api.ayzen.tech/ bad path"))
        assertNull(RevocationRequest.endpoint(issuer, "/oidc/revoke"))
    }

    @Test
    fun theBodyNamesTheTokenTypeAndTheClientAndEscapesTheToken() {
        val refresh = RevocationRequest.body("a+b&c=d/e", isRefreshToken = true, clientId = "okass-android")
        assertEquals("token=a%2Bb%26c%3Dd%2Fe&token_type_hint=refresh_token&client_id=okass-android", refresh)
        assertTrue(RevocationRequest.body("x", isRefreshToken = false, clientId = "okass-android").contains("token_type_hint=access_token"))
    }

    @Test
    fun theBodyHasNoClientSecret() {
        assertFalse(RevocationRequest.body("x", true, "okass-android").contains("secret"))
    }
}
