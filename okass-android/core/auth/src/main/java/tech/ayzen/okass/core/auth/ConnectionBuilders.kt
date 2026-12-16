package tech.ayzen.okass.core.auth

import android.net.Uri
import net.openid.appauth.AppAuthConfiguration
import net.openid.appauth.connectivity.ConnectionBuilder
import net.openid.appauth.connectivity.DefaultConnectionBuilder
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

/** HTTPS only, except that dev builds may use plain HTTP to the local dev hosts. Shared by sign-in, refresh and revocation. */
internal fun connectionBuilderFor(config: AuthConfig): ConnectionBuilder =
    if (config.devMode) DevConnectionBuilder else DefaultConnectionBuilder.INSTANCE

internal fun appAuthConfigurationFor(config: AuthConfig): AppAuthConfiguration = AppAuthConfiguration.Builder()
    .setConnectionBuilder(connectionBuilderFor(config))
    .setSkipIssuerHttpsCheck(config.devMode)
    .build()

/** Dev builds only: allows plain HTTP, but only to the local dev hosts. */
internal object DevConnectionBuilder : ConnectionBuilder {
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
