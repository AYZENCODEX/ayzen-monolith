package tech.ayzen.okass.core.auth

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

class FileSessionStoreTest {
    private val dir: File = Files.createTempDirectory("okass-store").toFile().also { it.deleteOnExit() }
    private val file = File(dir, "session.bin")
    private val key: SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
    private val box = AesGcmSecretBox({ key }, "okass-test".toByteArray())
    private val store = FileSessionStore(file, box)

    private fun tokens(access: String = "ACCESS-SECRET", refresh: String? = "REFRESH-SECRET") =
        AuthTokens(access, refresh, "ID-SECRET", 42L, "openid")

    private fun found(): AuthTokens = (store.load() as StoredSession.Found).tokens

    @Test
    fun nothingStoredIsNone() {
        assertEquals(StoredSession.None, store.load())
    }

    @Test
    fun savedTokensComeBack() {
        store.save(tokens())
        val back = found()
        assertEquals("ACCESS-SECRET", back.accessToken)
        assertEquals("REFRESH-SECRET", back.refreshToken)
        assertEquals(42L, back.accessTokenExpiresAtMillis)
    }

    @Test
    fun theFileOnDiskHoldsNoReadableToken() {
        store.save(tokens())
        val raw = String(file.readBytes(), Charsets.ISO_8859_1)
        assertFalse(raw.contains("ACCESS-SECRET"))
        assertFalse(raw.contains("REFRESH-SECRET"))
        assertFalse(raw.contains("ID-SECRET"))
        assertFalse(raw.contains("openid"))
    }

    @Test
    fun savingReplacesTheWholeSession() {
        store.save(tokens())
        store.save(tokens(access = "A2", refresh = null))
        assertEquals("A2", found().accessToken)
        assertEquals(null, found().refreshToken)
    }

    @Test
    fun noTemporaryFileIsLeftBehind() {
        store.save(tokens())
        store.save(tokens(access = "A2"))
        assertEquals(listOf("session.bin"), dir.list()!!.toList())
    }

    @Test
    fun clearRemovesTheSession() {
        store.save(tokens())
        store.clear()
        assertEquals(StoredSession.None, store.load())
        assertFalse(file.exists())
        store.clear()
    }

    @Test
    fun aDamagedFileIsUnreadableNotACrash() {
        store.save(tokens())
        val bytes = file.readBytes()
        bytes[bytes.size - 1] = (bytes[bytes.size - 1].toInt() xor 0x01).toByte()
        file.writeBytes(bytes)
        assertEquals(StoredSession.Unreadable, store.load())
    }

    @Test
    fun aFileThatIsNotOurFormatIsUnreadable() {
        file.writeText("not a session")
        assertEquals(StoredSession.Unreadable, store.load())
        file.writeBytes(ByteArray(0))
        assertEquals(StoredSession.Unreadable, store.load())
    }

    @Test
    fun aLostKeyMakesTheFileUnreadable() {
        store.save(tokens())
        val newKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()
        val afterKeyLoss = FileSessionStore(file, AesGcmSecretBox({ newKey }, "okass-test".toByteArray()))
        assertEquals(StoredSession.Unreadable, afterKeyLoss.load())
    }

    @Test
    fun savingIntoAMissingDirectoryCreatesIt() {
        val nested = FileSessionStore(File(dir, "a/b/session.bin"), box)
        nested.save(tokens())
        assertTrue((nested.load() as StoredSession.Found).tokens.accessToken == "ACCESS-SECRET")
    }
}
