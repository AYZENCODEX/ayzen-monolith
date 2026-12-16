package tech.ayzen.okass

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthConfig

// Runs once per variant, so every environment's URL is checked.
class BuildConfigTest {
    @Test
    fun onlyDevMayUsePlainHttp() {
        val url = BuildConfig.API_BASE_URL
        assertTrue(url, url.startsWith("https://") || BuildConfig.ENVIRONMENT == "dev")
        assertTrue(url, !url.endsWith("/"))
    }

    @Test
    fun redirectSchemeIsTheApplicationId() {
        assertEquals("${BuildConfig.APPLICATION_ID}:/oauth2redirect", BuildConfig.OIDC_REDIRECT_URI)
    }

    @Test
    fun signInConfigIsValidInEveryEnvironment() {
        assertEquals("okass-android", BuildConfig.OIDC_CLIENT_ID)
        // The constructor rejects a bad issuer, a missing openid scope and a malformed redirect URI.
        AuthConfig(
            issuerUrl = BuildConfig.OIDC_ISSUER_URL,
            clientId = BuildConfig.OIDC_CLIENT_ID,
            redirectUri = BuildConfig.OIDC_REDIRECT_URI,
            scopes = listOf("openid", "profile", "email"),
            devMode = BuildConfig.ENVIRONMENT == "dev",
        )
    }
}
