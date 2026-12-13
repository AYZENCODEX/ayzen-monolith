package tech.ayzen.okass.core.auth

import android.content.Context
import android.net.Uri
import android.os.Looper
import net.openid.appauth.AuthorizationException
import net.openid.appauth.AuthorizationService
import net.openid.appauth.AuthorizationServiceConfiguration
import net.openid.appauth.GrantTypeValues
import net.openid.appauth.TokenRequest
import net.openid.appauth.TokenResponse
import java.io.IOException
import java.net.HttpURLConnection
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * The two server calls a signed-in session needs after sign-in: the refresh-token grant (through AppAuth, as a public
 * client: no secret is sent) and token revocation (RFC 7009). Both are blocking and must run off the main thread.
 * Nothing here logs a token or an error body.
 */
class AppAuthTokenService(private val context: Context, private val config: AuthConfig) :
    TokenRefresher,
    TokenRevoker {
    private val connectionBuilder = connectionBuilderFor(config)
    private val appAuthConfiguration = appAuthConfigurationFor(config)

    @Volatile
    private var cachedConfiguration: AuthorizationServiceConfiguration? = null

    override fun refresh(refreshToken: String): RefreshResult {
        checkNotMainThread()
        val serviceConfiguration = discover() ?: return RefreshResult.Unavailable
        val request = TokenRequest.Builder(serviceConfiguration, config.clientId)
            .setGrantType(GrantTypeValues.REFRESH_TOKEN)
            .setRefreshToken(refreshToken)
            .build()

        val service = AuthorizationService(context, appAuthConfiguration)
        try {
            val done = CountDownLatch(1)
            val response = AtomicReference<TokenResponse?>(null)
            val failure = AtomicReference<AuthorizationException?>(null)
            service.performTokenRequest(request) { tokenResponse, exception ->
                response.set(tokenResponse)
                failure.set(exception)
                done.countDown()
            }
            if (!done.await(REQUEST_TIMEOUT_SECONDS, TimeUnit.SECONDS)) return RefreshResult.Unavailable

            val tokenResponse = response.get() ?: return RefreshFailureClassifier.classify(failure.get())
            val accessToken = tokenResponse.accessToken ?: return RefreshResult.Unavailable
            return RefreshResult.Refreshed(
                AuthTokens(
                    accessToken = accessToken,
                    refreshToken = tokenResponse.refreshToken,
                    idToken = null,
                    accessTokenExpiresAtMillis = tokenResponse.accessTokenExpirationTime,
                    scope = tokenResponse.scope,
                ),
            )
        } finally {
            service.dispose()
        }
    }

    override fun revoke(token: String, isRefreshToken: Boolean): Boolean {
        checkNotMainThread()
        val serviceConfiguration = discover() ?: return false
        val advertised = serviceConfiguration.discoveryDoc?.docJson?.optString(REVOCATION_ENDPOINT_KEY)
        val endpoint = RevocationRequest.endpoint(config.issuerUrl, advertised) ?: return false
        val body = RevocationRequest.body(token, isRefreshToken, config.clientId).toByteArray(Charsets.UTF_8)

        val connection = try {
            connectionBuilder.openConnection(Uri.parse(endpoint.toString()))
        } catch (_: IOException) {
            return false
        }
        return try {
            connection.requestMethod = "POST"
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
            connection.setFixedLengthStreamingMode(body.size)
            connection.outputStream.use { it.write(body) }
            connection.responseCode == HttpURLConnection.HTTP_OK
        } catch (_: IOException) {
            false
        } finally {
            connection.disconnect()
        }
    }

    /** The server's endpoints, read once per process. Staging and prod refuse a server that names a different issuer. */
    private fun discover(): AuthorizationServiceConfiguration? {
        cachedConfiguration?.let { return it }
        val done = CountDownLatch(1)
        val found = AtomicReference<AuthorizationServiceConfiguration?>(null)
        AuthorizationServiceConfiguration.fetchFromIssuer(
            Uri.parse(config.issuerUrl),
            AuthorizationServiceConfiguration.RetrieveConfigurationCallback { serviceConfiguration, _ ->
                found.set(serviceConfiguration)
                done.countDown()
            },
            connectionBuilder,
        )
        if (!done.await(REQUEST_TIMEOUT_SECONDS, TimeUnit.SECONDS)) return null
        val serviceConfiguration = found.get() ?: return null
        if (!config.devMode && !config.issuerMatches(serviceConfiguration.discoveryDoc?.issuer)) return null
        cachedConfiguration = serviceConfiguration
        return serviceConfiguration
    }

    /** AppAuth reports back on the main thread, so waiting for it there would never finish. */
    private fun checkNotMainThread() {
        check(Looper.myLooper() != Looper.getMainLooper()) { "Token requests block and must not run on the main thread" }
    }

    private companion object {
        const val REQUEST_TIMEOUT_SECONDS = 30L
        const val REVOCATION_ENDPOINT_KEY = "revocation_endpoint"
    }
}
