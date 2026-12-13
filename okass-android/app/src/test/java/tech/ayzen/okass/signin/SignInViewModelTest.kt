package tech.ayzen.okass.signin

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.SignInFailure
import tech.ayzen.okass.core.auth.SignInGateway
import tech.ayzen.okass.core.auth.SignInOutcome
import tech.ayzen.okass.core.auth.StartResult

class SignInViewModelTest {
    private class FakeGateway : SignInGateway {
        var startCalls = 0
        var completeCalls = 0
        var pendingStart: ((StartResult) -> Unit)? = null
        var pendingComplete: ((SignInOutcome) -> Unit)? = null

        override fun start(callback: (StartResult) -> Unit) {
            startCalls++
            pendingStart = callback
        }

        override fun complete(resultCode: Int, data: Intent?, callback: (SignInOutcome) -> Unit) {
            completeCalls++
            pendingComplete = callback
        }

        override fun cancel() = Unit
    }

    private val gateway = FakeGateway()
    private val session = SessionHolder()
    private val viewModel = SignInViewModel(gateway, session)

    private fun tokens() = AuthTokens(
        accessToken = "ACCESS-SECRET",
        refreshToken = "REFRESH-SECRET",
        idToken = "ID-SECRET",
        accessTokenExpiresAtMillis = 1_000L,
        scope = "openid profile email",
    )

    @Test
    fun startsIdleWithNoSession() {
        assertEquals(SignInUiState.Idle, viewModel.state)
        assertNull(session.tokens)
    }

    @Test
    fun clickStartsOnceAndIgnoresClicksWhileBusy() {
        viewModel.onSignInClicked()
        assertEquals(SignInUiState.Starting, viewModel.state)
        viewModel.onSignInClicked()
        assertEquals(1, gateway.startCalls)
    }

    @Test
    fun startFailureShowsTheReasonAndAllowsRetry() {
        viewModel.onSignInClicked()
        gateway.pendingStart!!(StartResult.Failed(SignInFailure.NETWORK))
        assertEquals(SignInUiState.Failed(SignInFailure.NETWORK), viewModel.state)
        assertFalse(viewModel.state.isBusy)

        viewModel.onSignInClicked()
        assertEquals(SignInUiState.Starting, viewModel.state)
        assertEquals(2, gateway.startCalls)
    }

    @Test
    fun successStoresTokensInMemoryAndStateCarriesNone() {
        val tokens = tokens()
        viewModel.onBrowserResult(resultCode = -1, data = null)
        assertEquals(SignInUiState.Exchanging, viewModel.state)
        assertTrue(viewModel.state.isBusy)

        gateway.pendingComplete!!(SignInOutcome.Success(tokens))

        assertEquals(SignInUiState.SignedIn, viewModel.state)
        assertSame(tokens, session.tokens)
        assertFalse(viewModel.state.toString().contains("ACCESS-SECRET"))
    }

    @Test
    fun cancelReturnsToIdleWithoutASession() {
        viewModel.onBrowserResult(resultCode = 0, data = null)
        gateway.pendingComplete!!(SignInOutcome.Cancelled)
        assertEquals(SignInUiState.Idle, viewModel.state)
        assertNull(session.tokens)
    }

    @Test
    fun failedExchangeShowsTheReasonWithoutASession() {
        viewModel.onBrowserResult(resultCode = -1, data = null)
        gateway.pendingComplete!!(SignInOutcome.Failed(SignInFailure.ACCESS_DENIED))
        assertEquals(SignInUiState.Failed(SignInFailure.ACCESS_DENIED), viewModel.state)
        assertNull(session.tokens)
    }

    @Test
    fun signedInStateIgnoresFurtherClicks() {
        viewModel.onBrowserResult(resultCode = -1, data = null)
        gateway.pendingComplete!!(SignInOutcome.Success(tokens()))
        viewModel.onSignInClicked()
        assertEquals(0, gateway.startCalls)
        assertEquals(SignInUiState.SignedIn, viewModel.state)
    }

    @Test
    fun sessionHolderClearRemovesTokens() {
        session.onSignedIn(tokens())
        assertNotNull(session.tokens)
        session.clear()
        assertNull(session.tokens)
    }
}
