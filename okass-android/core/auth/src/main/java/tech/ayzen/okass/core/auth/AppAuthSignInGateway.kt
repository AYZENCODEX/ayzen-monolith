package tech.ayzen.okass.core.auth

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import net.openid.appauth.AppAuthConfiguration
import net.openid.appauth.AuthorizationException
import net.openid.appauth.AuthorizationRequest
import net.openid.appauth.AuthorizationResponse
import net.openid.appauth.AuthorizationService
import net.openid.appauth.AuthorizationServiceConfiguration
import net.openid.appauth.ResponseTypeValues
import net.openid.appauth.TokenResponse
import net.openid.appauth.connectivity.ConnectionBuilder
import net.openid.appauth.connectivity.DefaultConnectionBuilder
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/**
 * Authorization Code + PKCE (S256) in the system browser, through AppAuth for Android.
 *
 * AppAuth makes the `state`, `nonce` and PKCE verifier itself, checks `state` on the way back, and checks the
 * ID token's issuer, audience, expiry and nonce against the discovery document. Nothing is stored: the tokens
 * go to the caller and are never logged here.
 */
class AppAuthSignInGateway(private val context: Context, private val config: AuthConfig) : SignInGateway {
    private val connectionBuilder: ConnectionBuilder = if (config.devMode) DevConnectionBuilder else DefaultConnectionBuilder.INSTANCE
    private val appAuthConfiguration: AppAuthConfiguration = AppAuthConfiguration.Builder()
        .setConnectionBuilder(connectionBuilder)
        .setSkipIssuerHttpsCheck(config.devMode)
        .build()

    private var service: AuthorizationService? = null

    override fun start(callback: (StartResult) -> Unit) {
        releaseService()
        AuthorizationServiceConfiguration.fetchFromIssuer(
            Uri.parse(config.issuerUrl),
            AuthorizationServiceConfiguration.RetrieveConfigurationCallback { serviceConfiguration, exception ->
                if (serviceConfiguration == null) {
                    callback(StartResult.Failed(AuthFailureClassifier.classify(exception)))
                    return@RetrieveConfigurationCallback
                }
                // In dev the server may report `localhost` while the emulator reaches it as 10.0.2.2, so only staging and prod insist.
                if (!config.devMode && !config.issuerMatches(serviceConfiguration.discoveryDoc?.issuer)) {
                    callback(StartResult.Failed(SignInFailure.PROVIDER_CONFIGURATION))
                    return@RetrieveConfigurationCallback
                }
                val request = AuthorizationRequest.Builder(
                    serviceConfiguration,
                    config.clientId,
                    ResponseTypeValues.CODE,
                    Uri.parse(config.redirectUri),
                ).setScope(config.scope).build()
                try {
                    callback(StartResult.Ready(newService().getAuthorizationRequestIntent(request)))
                } catch (_: ActivityNotFoundException) {
                    releaseService()
                    callback(StartResult.Failed(SignInFailure.NO_BROWSER))
                }
            },
            connectionBuilder,
        )
    }

    override fun complete(resultCode: Int, data: Intent?, callback: (SignInOutcome) -> Unit) {
        if (data == null) {
            releaseService()
            val cancelled = resultCode == Activity.RESULT_CANCELED
            callback(if (cancelled) SignInOutcome.Cancelled else SignInOutcome.Failed(SignInFailure.INVALID_RESPONSE))
            return
        }
        val exception = AuthorizationException.fromIntent(data)
        val response = try {
            AuthorizationResponse.fromIntent(data)
        } catch (_: IllegalArgumentException) {
            null
        }
        when {
            response != null -> exchange(response, callback)

            exception != null -> {
                releaseService()
                callback(
                    if (AuthFailureClassifier.isUserCancel(exception)) {
                        SignInOutcome.Cancelled
                    } else {
                        SignInOutcome.Failed(AuthFailureClassifier.classify(exception))
                    },
                )
            }

            else -> {
                releaseService()
                callback(SignInOutcome.Failed(SignInFailure.INVALID_RESPONSE))
            }
        }
    }

    override fun cancel() = releaseService()

    private fun exchange(response: AuthorizationResponse, callback: (SignInOutcome) -> Unit) {
        // After the app process was recreated during the browser step there is no service yet; make one.
        val activeService = service ?: newService()
        activeService.performTokenRequest(response.createTokenExchangeRequest()) { tokenResponse, exception ->
            releaseService()
            callback(toOutcome(tokenResponse, exception))
        }
    }

    private fun toOutcome(tokenResponse: TokenResponse?, exception: AuthorizationException?): SignInOutcome {
        if (tokenResponse == null) return SignInOutcome.Failed(AuthFailureClassifier.classify(exception))
        val accessToken = tokenResponse.accessToken ?: return SignInOutcome.Failed(SignInFailure.INVALID_RESPONSE)
        return SignInOutcome.Success(
            AuthTokens(
                accessToken = accessToken,
                refreshToken = tokenResponse.refreshToken,
                idToken = tokenResponse.idToken,
                accessTokenExpiresAtMillis = tokenResponse.accessTokenExpirationTime,
                scope = tokenResponse.scope,
            ),
        )
    }

    private fun newService(): AuthorizationService = AuthorizationService(context, appAuthConfiguration).also { service = it }

    private fun releaseService() {
        service?.dispose()
        service = null
    }

    /** Dev builds only: allows plain HTTP, but only to the local dev hosts. */
    private object DevConnectionBuilder : ConnectionBuilder {
        override fun openConnection(uri: Uri): HttpURLConnection {
            val plainHttp = uri.scheme == "http"
            if (uri.scheme != "https" && !(plainHttp && uri.host in AuthConfig.DEV_HOSTS)) {
                throw IOException("Plain HTTP is allowed only for the local dev hosts")
            }
            return (URI(uri.toString()).toURL().openConnection() as HttpURLConnection).apply {
                connectTimeout = CONNECT_TIMEOUT_MILLIS
                readTimeout = READ_TIMEOUT_MILLIS
                instanceFollowRedirects = false
            }
        }

        private const val CONNECT_TIMEOUT_MILLIS = 15_000
        private const val READ_TIMEOUT_MILLIS = 10_000
    }
}
