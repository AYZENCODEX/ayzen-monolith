package tech.ayzen.okass.core.auth

import java.net.URI
import java.net.URISyntaxException

/**
 * What the app needs to sign in with AYZEN: OIDC Authorization Code + PKCE as a public client.
 * Nothing here is secret. There is no client secret in the APK.
 */
data class AuthConfig(
    /** Issuer URL without a trailing slash. Discovery is read from `<issuer>/.well-known/openid-configuration`. */
    val issuerUrl: String,
    val clientId: String,
    /** Exact string registered for the client, for example `tech.ayzen.okass:/oauth2redirect`. */
    val redirectUri: String,
    val scopes: List<String>,
    /** Dev builds only: allows plain HTTP to the build machine. Always false for staging and prod. */
    val devMode: Boolean,
) {
    init {
        require(clientId.isNotBlank()) { "clientId is blank" }
        require("openid" in scopes) { "scopes must include openid" }
        require(!issuerUrl.endsWith("/")) { "issuerUrl must not end with a slash" }

        val issuer = parse(issuerUrl, "issuerUrl")
        val https = issuer.scheme == "https"
        val devHttp = devMode && issuer.scheme == "http" && issuer.host in DEV_HOSTS
        require(https || devHttp) { "issuerUrl must be https (plain http only for local dev hosts in dev builds)" }
        require(issuer.userInfo == null && issuer.rawQuery == null && issuer.rawFragment == null) {
            "issuerUrl must not contain credentials, a query or a fragment"
        }

        val redirect = parse(redirectUri, "redirectUri")
        require(!redirect.scheme.isNullOrBlank()) { "redirectUri needs a scheme" }
        require(redirect.rawFragment == null) { "redirectUri must not contain a fragment" }
    }

    /** Space-separated, as OAuth sends it. */
    val scope: String get() = scopes.joinToString(" ")

    /** True when the issuer a server reported is the one this app was configured for. */
    fun issuerMatches(reported: String?): Boolean = reported != null && reported.trimEnd('/') == issuerUrl

    companion object {
        /** Hosts that dev builds may reach over plain HTTP. Matches `network_security_config.xml` in the dev flavor. */
        val DEV_HOSTS: Set<String> = setOf("10.0.2.2", "localhost")

        private fun parse(value: String, name: String): URI = try {
            URI(value)
        } catch (_: URISyntaxException) {
            throw IllegalArgumentException("$name is not a valid URI")
        }
    }
}
