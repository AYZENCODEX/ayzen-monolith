package tech.ayzen.okass.core.auth

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

class AesGcmSecretBoxTest {
    private val aad = "okass-test".toByteArray()

    private fun newKey(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    private val key = newKey()
    private val box = AesGcmSecretBox({ key }, aad)

    private fun assertRejected(block: () -> Unit) {
        try {
            block()
            fail("expected SecretBoxException")
        } catch (_: SecretBoxException) {
            // expected
        }
    }

    @Test
    fun roundTripsData() {
        val plain = "refresh-token-value".toByteArray()
        assertArrayEquals(plain, box.decrypt(box.encrypt(plain)))
        assertArrayEquals(ByteArray(0), box.decrypt(box.encrypt(ByteArray(0))))
    }

    @Test
    fun theBlobDoesNotContainThePlaintext() {
        val plain = "REFRESH-SECRET-0123456789".toByteArray()
        val blob = box.encrypt(plain)
        assertFalse(String(blob, Charsets.ISO_8859_1).contains("REFRESH-SECRET"))
    }

    @Test
    fun everyEncryptionUsesAFreshIv() {
        val plain = "same".toByteArray()
        assertFalse(box.encrypt(plain).contentEquals(box.encrypt(plain)))
    }

    @Test
    fun aChangedByteIsDetected() {
        val blob = box.encrypt("secret".toByteArray())
        for (index in listOf(0, 1, 2, blob.size / 2, blob.size - 1)) {
            val tampered = blob.copyOf().also { it[index] = (it[index].toInt() xor 0x01).toByte() }
            assertRejected { box.decrypt(tampered) }
        }
    }

    @Test
    fun aDifferentKeyCannotDecrypt() {
        val blob = box.encrypt("secret".toByteArray())
        val other = AesGcmSecretBox({ newKey() }, aad)
        assertRejected { other.decrypt(blob) }
    }

    @Test
    fun aBlobFromAnotherPurposeCannotDecrypt() {
        val blob = box.encrypt("secret".toByteArray())
        val other = AesGcmSecretBox({ key }, "another-purpose".toByteArray())
        assertRejected { other.decrypt(blob) }
    }

    @Test
    fun truncatedOrEmptyBlobsAreRejected() {
        val blob = box.encrypt("secret".toByteArray())
        assertRejected { box.decrypt(ByteArray(0)) }
        assertRejected { box.decrypt(blob.copyOf(10)) }
        assertRejected { box.decrypt(blob.copyOf(blob.size - 1)) }
    }

    @Test
    fun aMissingKeyBecomesASecretBoxException() {
        val broken = AesGcmSecretBox({ throw IllegalStateException("keystore gone") }, aad)
        assertRejected { broken.encrypt("x".toByteArray()) }
        assertRejected { broken.decrypt(box.encrypt("x".toByteArray())) }
    }

    @Test
    fun theBlobStartsWithTheVersionAndIvLength() {
        val blob = box.encrypt("x".toByteArray())
        assertEquals(1, blob[0].toInt())
        assertEquals(12, blob[1].toInt())
        assertTrue(blob.size > 2 + 12 + 16)
    }
}
