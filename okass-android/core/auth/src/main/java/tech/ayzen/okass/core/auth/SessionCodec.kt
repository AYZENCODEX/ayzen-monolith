package tech.ayzen.okass.core.auth

import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.IOException

/** The stored bytes are not a session this version understands. */
internal class SessionFormatException(message: String) : Exception(message)

/**
 * The plaintext inside the encrypted session file. Only what a restart needs is kept: the access token, the refresh
 * token, the access token's expiry and the granted scope. The ID token is not stored, so it cannot leak from disk.
 */
internal object SessionCodec {
    private const val FORMAT_VERSION = 1
    private const val MAX_FIELD_BYTES = 64 * 1024

    fun encode(tokens: AuthTokens): ByteArray {
        val bytes = ByteArrayOutputStream()
        DataOutputStream(bytes).use { out ->
            out.writeInt(FORMAT_VERSION)
            writeString(out, tokens.accessToken)
            writeString(out, tokens.refreshToken)
            val expiresAt = tokens.accessTokenExpiresAtMillis
            out.writeBoolean(expiresAt != null)
            if (expiresAt != null) out.writeLong(expiresAt)
            writeString(out, tokens.scope)
        }
        return bytes.toByteArray()
    }

    fun decode(data: ByteArray): AuthTokens {
        try {
            val input = DataInputStream(ByteArrayInputStream(data))
            if (input.readInt() != FORMAT_VERSION) throw SessionFormatException("unknown session version")
            val accessToken = readString(input)
            val refreshToken = readString(input)
            val expiresAt = if (input.readBoolean()) input.readLong() else null
            val scope = readString(input)
            if (input.available() != 0) throw SessionFormatException("trailing bytes")
            if (accessToken.isNullOrEmpty()) throw SessionFormatException("no access token")
            return AuthTokens(
                accessToken = accessToken,
                refreshToken = refreshToken,
                idToken = null,
                accessTokenExpiresAtMillis = expiresAt,
                scope = scope,
            )
        } catch (e: IOException) {
            throw SessionFormatException("truncated session")
        }
    }

    private fun writeString(out: DataOutputStream, value: String?) {
        out.writeBoolean(value != null)
        if (value == null) return
        val bytes = value.toByteArray(Charsets.UTF_8)
        require(bytes.size <= MAX_FIELD_BYTES) { "field too large" }
        out.writeInt(bytes.size)
        out.write(bytes)
    }

    private fun readString(input: DataInputStream): String? {
        if (!input.readBoolean()) return null
        val length = input.readInt()
        if (length < 0 || length > MAX_FIELD_BYTES) throw SessionFormatException("bad field length")
        val bytes = ByteArray(length)
        input.readFully(bytes)
        return String(bytes, Charsets.UTF_8)
    }
}
