package tech.ayzen.okass.signin

import android.content.Intent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.core.auth.SignInFailure
import tech.ayzen.okass.core.auth.SignInGateway
import tech.ayzen.okass.core.auth.SignInOutcome
import tech.ayzen.okass.core.auth.SignedOutReason
import tech.ayzen.okass.core.auth.StartResult
import tech.ayzen.okass.core.auth.StoredSession
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager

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
    private val store = InMemorySessionStore()
    private val session = testHolder(testManager(store))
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
        assertEquals(SessionState.NotRestored, session.state)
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
    fun successStoresTheSessionAndStateCarriesNoToken() {
        val tokens = tokens()
        viewModel.onBrowserResult(resultCode = -1, data = null)
        assertEquals(SignInUiState.Exchanging, viewModel.state)
        assertTrue(viewModel.state.isBusy)

        gateway.pendingComplete!!(SignInOutcome.Success(tokens))

        assertEquals(SignInUiState.SignedIn, viewModel.state)
        assertEquals(SessionState.SignedIn, session.state)
        assertEquals("ACCESS-SECRET", (store.stored as StoredSession.Found).tokens.accessToken)
        assertFalse(viewModel.state.toString().contains("ACCESS-SECRET"))
    }

    @Test
    fun cancelReturnsToIdleWithoutASession() {
        viewModel.onBrowserResult(resultCode = 0, data = null)
        gateway.pendingComplete!!(SignInOutcome.Cancelled)
        assertEquals(SignInUiState.Idle, viewModel.state)
        assertEquals(SessionState.NotRestored, session.state)
    }

    @Test
    fun failedExchangeShowsTheReasonWithoutASession() {
        viewModel.onBrowserResult(resultCode = -1, data = null)
        gateway.pendingComplete!!(SignInOutcome.Failed(SignInFailure.ACCESS_DENIED))
        assertEquals(SignInUiState.Failed(SignInFailure.ACCESS_DENIED), viewModel.state)
        assertEquals(StoredSession.None, store.stored)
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
    fun endingTheSessionMakesSignInUsableAgain() {
        viewModel.onBrowserResult(resultCode = -1, data = null)
        gateway.pendingComplete!!(SignInOutcome.Success(tokens()))
        assertEquals(SignInUiState.SignedIn, viewModel.state)

        session.signOut()
        viewModel.onSessionEnded()

        assertEquals(SessionState.SignedOut(SignedOutReason.USER_SIGNED_OUT), session.state)
        assertEquals(SignInUiState.Idle, viewModel.state)
        viewModel.onSignInClicked()
        assertEquals(1, gateway.startCalls)
    }

    @Test
    fun endingTheSessionDoesNotInterruptASignInInProgress() {
        viewModel.onSignInClicked()
        viewModel.onSessionEnded()
        assertEquals(SignInUiState.Starting, viewModel.state)
    }
}
