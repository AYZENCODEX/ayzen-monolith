package tech.ayzen.okass.signin

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import tech.ayzen.okass.R
import tech.ayzen.okass.core.auth.SignedOutReason

class SignedOutNoticeTest {
    @Test
    fun aNormalSignInOrAnOwnSignOutShowsNoNotice() {
        assertNull(signedOutNotice(SignedOutReason.NO_SESSION))
        assertNull(signedOutNotice(SignedOutReason.USER_SIGNED_OUT))
    }

    @Test
    fun everyInvoluntaryEndShowsItsOwnNotice() {
        assertEquals(R.string.signin_notice_expired, signedOutNotice(SignedOutReason.SESSION_EXPIRED))
        assertEquals(R.string.signin_notice_revoked, signedOutNotice(SignedOutReason.SESSION_REVOKED))
        assertEquals(R.string.signin_notice_rejected, signedOutNotice(SignedOutReason.TOKEN_REJECTED))
        assertEquals(R.string.signin_notice_storage, signedOutNotice(SignedOutReason.STORAGE_UNREADABLE))
    }
}
