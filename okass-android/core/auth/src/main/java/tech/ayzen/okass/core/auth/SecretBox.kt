package tech.ayzen.okass.core.auth

import java.nio.ByteBuffer
import javax.crypto.Cipher
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Encryption could not be done or undone: wrong or lost key, damaged data, or an unknown format. Never carries secret data. */
class SecretBoxException(message: String, cause: Throwable? = null) : Exception(message, cause)

/** Authenticated encryption for small secrets at rest. */
interface SecretBox {
    fun encrypt(plaintext: ByteArray): ByteArray

    /** Throws [SecretBoxException] when [blob] was not made by this box, was changed, or the key is gone. */
    fun decrypt(blob: ByteArray): ByteArray
}

/**
 * AES-256-GCM with a random 96-bit IV per message. The key comes from [keyProvider] (the Android Keystore in the app,
 * so the key never leaves secure hardware or the system keystore process). [associatedData] is authenticated but not
 * stored: it ties a blob to its purpose, so a blob from another feature does not decrypt here.
 *
 * Blob layout: `[version=1][ivLength][iv][ciphertext+tag]`.
 */
class AesGcmSecretBox(private val keyProvider: () -> SecretKey, private val associatedData: ByteArray) : SecretBox {
    override fun encrypt(plaintext: ByteArray): ByteArray = try {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, keyProvider())
        cipher.updateAAD(associatedData)
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plaintext)
        ByteBuffer.allocate(HEADER_BYTES + iv.size + ciphertext.size)
            .put(VERSION)
            .put(iv.size.toByte())
            .put(iv)
            .put(ciphertext)
            .array()
    } catch (e: Exception) {
        throw SecretBoxException("encryption failed", e)
    }

    override fun decrypt(blob: ByteArray): ByteArray {
        if (blob.size < HEADER_BYTES + IV_BYTES + TAG_BYTES || blob[0] != VERSION || (blob[1].toInt() and 0xff) != IV_BYTES) {
            throw SecretBoxException("unknown blob format")
        }
        return try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, keyProvider(), GCMParameterSpec(TAG_BYTES * 8, blob, HEADER_BYTES, IV_BYTES))
            cipher.updateAAD(associatedData)
            cipher.doFinal(blob, HEADER_BYTES + IV_BYTES, blob.size - HEADER_BYTES - IV_BYTES)
        } catch (e: Exception) {
            throw SecretBoxException("decryption failed", e)
        }
    }

    private companion object {
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val VERSION: Byte = 1
        const val HEADER_BYTES = 2
        const val IV_BYTES = 12
        const val TAG_BYTES = 16
    }
}
