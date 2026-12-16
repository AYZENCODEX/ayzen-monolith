package tech.ayzen.okass.core.auth

import java.net.URI
import java.net.URISyntaxException
import java.net.URLEncoder

/** The pieces of an RFC 7009 token revocation request that can be checked without Android. */
internal object RevocationRequest {
    /**
     * The endpoint to send a token to, or null. A token is only ever sent to the issuer's own scheme, host and port, so
     * a wrong or tampered discovery document cannot redirect it to another server.
     */
    fun endpoint(issuerUrl: String, advertised: String?): URI? {
        if (advertised.isNullOrBlank()) return null
        val issuer = parse(issuerUrl) ?: return null
        val target = parse(advertised) ?: return null
        return if (sameOrigin(issuer, target)) target else null
    }

    /** The form body: the token goes in the body, never in the URL, and no client secret exists. */
    fun body(token: String, isRefreshToken: Boolean, clientId: String): String {
        val hint = if (isRefreshToken) "refresh_token" else "access_token"
        return "token=${encode(token)}&token_type_hint=$hint&client_id=${encode(clientId)}"
    }

    private fun sameOrigin(a: URI, b: URI): Boolean = a.scheme != null &&
        a.scheme.equals(b.scheme, ignoreCase = true) &&
        a.host != null &&
        a.host.equals(b.host, ignoreCase = true) &&
        effectivePort(a) == effectivePort(b)

    private fun effectivePort(uri: URI): Int = when {
        uri.port != -1 -> uri.port
        uri.scheme.equals("https", ignoreCase = true) -> 443
        uri.scheme.equals("http", ignoreCase = true) -> 80
        else -> -1
    }

    private fun parse(value: String): URI? = try {
        URI(value)
    } catch (_: URISyntaxException) {
        null
    }

    private fun encode(value: String): String = URLEncoder.encode(value, "UTF-8")
}
