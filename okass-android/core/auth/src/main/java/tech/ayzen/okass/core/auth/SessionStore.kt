package tech.ayzen.okass.core.auth

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption

/** What the device holds from an earlier sign-in. */
sealed interface StoredSession {
    data object None : StoredSession

    class Found(val tokens: AuthTokens) : StoredSession

    /** Something is stored but cannot be used (lost key, damaged file, unknown format). The caller removes it. */
    data object Unreadable : StoredSession
}

/** A session could not be written or removed. Carries no token data. */
class SessionStoreException(message: String, cause: Throwable? = null) : Exception(message, cause)

/** Where the signed-in session survives a restart. All calls are blocking disk I/O: never call them on the main thread. */
interface SessionStore {
    fun load(): StoredSession

    /** Replaces any stored session as a whole. Throws [SessionStoreException] when the new session was not stored. */
    fun save(tokens: AuthTokens)

    /** Removes the stored session. Throws [SessionStoreException] only if it could not be made unusable. */
    fun clear()
}

/**
 * One encrypted file in the app's private storage. The plaintext never touches disk: [SessionCodec] bytes are encrypted
 * by [box], written to a temporary file, synced, and moved over the real file in one atomic step, so a crash leaves
 * either the old session or the new one, never half of one.
 */
class FileSessionStore(private val file: File, private val box: SecretBox) : SessionStore {
    private val tempFile = File(file.path + TEMP_SUFFIX)

    override fun load(): StoredSession {
        if (!file.exists()) return StoredSession.None
        return try {
            StoredSession.Found(SessionCodec.decode(box.decrypt(file.readBytes())))
        } catch (_: SecretBoxException) {
            StoredSession.Unreadable
        } catch (_: SessionFormatException) {
            StoredSession.Unreadable
        } catch (_: IOException) {
            StoredSession.Unreadable
        }
    }

    override fun save(tokens: AuthTokens) {
        val blob = try {
            box.encrypt(SessionCodec.encode(tokens))
        } catch (e: SecretBoxException) {
            throw SessionStoreException("could not encrypt the session", e)
        }
        try {
            file.absoluteFile.parentFile?.mkdirs()
            FileOutputStream(tempFile).use { out ->
                out.write(blob)
                out.fd.sync()
            }
            Files.move(tempFile.toPath(), file.toPath(), StandardCopyOption.ATOMIC_MOVE)
        } catch (e: IOException) {
            tempFile.delete()
            throw SessionStoreException("could not write the session", e)
        }
    }

    override fun clear() {
        tempFile.delete()
        if (!file.exists() || file.delete()) return
        // Could not delete: an empty file is never a valid session, so load() reports it Unreadable.
        try {
            file.writeBytes(ByteArray(0))
        } catch (e: IOException) {
            throw SessionStoreException("could not remove the session", e)
        }
    }

    private companion object {
        const val TEMP_SUFFIX = ".tmp"
    }
}
