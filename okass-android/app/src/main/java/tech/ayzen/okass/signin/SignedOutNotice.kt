package tech.ayzen.okass.signin

import androidx.annotation.StringRes
import tech.ayzen.okass.R
import tech.ayzen.okass.core.auth.SignedOutReason

/** The message shown on the sign-in screen when the session ended without the user asking, or null for a normal sign-in. */
@StringRes
fun signedOutNotice(reason: SignedOutReason): Int? = when (reason) {
    SignedOutReason.SESSION_EXPIRED -> R.string.signin_notice_expired
    SignedOutReason.SESSION_REVOKED -> R.string.signin_notice_revoked
    SignedOutReason.TOKEN_REJECTED -> R.string.signin_notice_rejected
    SignedOutReason.STORAGE_UNREADABLE -> R.string.signin_notice_storage
    SignedOutReason.NO_SESSION, SignedOutReason.USER_SIGNED_OUT -> null
}
