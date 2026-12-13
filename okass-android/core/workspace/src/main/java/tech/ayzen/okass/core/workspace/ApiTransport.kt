package tech.ayzen.okass.core.workspace

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI

class ApiResponse(val status: Int, val body: String)

/** One authenticated GET. Phase 5's API client is expected to replace this. */
fun interface ApiTransport {
    /** Throws [IOException] when no HTTP answer arrives. */
    fun get(path: String, accessToken: String): ApiResponse
}

/**
 * Plain HTTP client for [baseUrl]. The build allows only https base URLs outside dev, and the dev network security
 * config limits cleartext to the local hosts. Redirects are not followed, so the token only goes to [baseUrl].
 * Nothing here logs.
 */
class HttpApiTransport(private val baseUrl: String) : ApiTransport {
    override fun get(path: String, accessToken: String): ApiResponse {
        val connection = URI(baseUrl.trimEnd('/') + path).toURL().openConnection() as HttpURLConnection
        try {
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.connectTimeout = CONNECT_TIMEOUT_MILLIS
            connection.readTimeout = READ_TIMEOUT_MILLIS
            connection.setRequestProperty("Authorization", "Bearer $accessToken")
            connection.setRequestProperty("Accept", "application/json")
            val status = connection.responseCode
            val stream = if (status >= HttpURLConnection.HTTP_BAD_REQUEST) connection.errorStream else connection.inputStream
            val body = stream?.use { it.readBytes().toString(Charsets.UTF_8) }.orEmpty()
            return ApiResponse(status, body)
        } finally {
            connection.disconnect()
        }
    }

    private companion object {
        const val CONNECT_TIMEOUT_MILLIS = 15_000
        const val READ_TIMEOUT_MILLIS = 15_000
    }
}
