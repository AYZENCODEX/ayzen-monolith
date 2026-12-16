package tech.ayzen.okass.core.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class AuthConfigTest {
    private fun config(
        issuer: String = "https://api.ayzen.tech",
        redirect: String = "tech.ayzen.okass:/oauth2redirect",
        scopes: List<String> = listOf("openid", "profile", "email"),
        devMode: Boolean = false,
        clientId: String = "okass-android",
    ) = AuthConfig(issuer, clientId, redirect, scopes, devMode)

    @Test
    fun acceptsHttpsIssuerAndJoinsScopesWithSpaces() {
        assertEquals("openid profile email", config().scope)
    }

    @Test
    fun rejectsPlainHttpOutsideDevMode() {
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "http://10.0.2.2:3000") }
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "http://localhost:3000") }
    }

    @Test
    fun devModeAllowsPlainHttpOnlyToLocalDevHosts() {
        config(issuer = "http://10.0.2.2:3000", devMode = true)
        config(issuer = "http://localhost:3000", devMode = true)
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "http://example.com", devMode = true) }
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "http://10.0.2.20:3000", devMode = true) }
    }

    @Test
    fun rejectsMalformedIssuers() {
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "https://api.ayzen.tech/") }
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "https://user:pw@api.ayzen.tech") }
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "https://api.ayzen.tech?x=1") }
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "api.ayzen.tech") }
        assertThrows(IllegalArgumentException::class.java) { config(issuer = "https://bad host") }
    }

    @Test
    fun requiresOpenidScopeAndClientId() {
        assertThrows(IllegalArgumentException::class.java) { config(scopes = listOf("profile")) }
        assertThrows(IllegalArgumentException::class.java) { config(clientId = " ") }
    }

    @Test
    fun rejectsRedirectWithoutSchemeOrWithFragment() {
        assertThrows(IllegalArgumentException::class.java) { config(redirect = "oauth2redirect") }
        assertThrows(IllegalArgumentException::class.java) { config(redirect = "tech.ayzen.okass:/cb#frag") }
    }

    @Test
    fun issuerMatchIgnoresOnlyATrailingSlash() {
        val config = config()
        assertTrue(config.issuerMatches("https://api.ayzen.tech"))
        assertTrue(config.issuerMatches("https://api.ayzen.tech/"))
        assertFalse(config.issuerMatches("https://other.ayzen.tech"))
        assertFalse(config.issuerMatches("http://api.ayzen.tech"))
        assertFalse(config.issuerMatches(null))
    }
}
