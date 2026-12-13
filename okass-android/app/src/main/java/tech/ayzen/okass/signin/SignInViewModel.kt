package tech.ayzen.okass.signin

import android.content.Intent
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SignInGateway
import tech.ayzen.okass.core.auth.SignInOutcome
import tech.ayzen.okass.core.auth.StartResult
import tech.ayzen.okass.session.SessionHolder
import javax.inject.Inject

@HiltViewModel
class SignInViewModel @Inject constructor(private val gateway: SignInGateway, private val session: SessionHolder) : ViewModel() {
    var state: SignInUiState by mutableStateOf(SignInUiState.Idle)
        private set

    fun onSignInClicked() {
        if (state.isBusy || state is SignInUiState.SignedIn) return
        state = SignInUiState.Starting
        gateway.start { result ->
            state = when (result) {
                is StartResult.Ready -> SignInUiState.LaunchBrowser(result.intent)
                is StartResult.Failed -> SignInUiState.Failed(result.failure)
            }
        }
    }

    /** The screen has started the browser; do not launch it again if the screen is recreated. */
    fun onBrowserLaunched() {
        if (state is SignInUiState.LaunchBrowser) state = SignInUiState.WaitingForBrowser
    }

    fun onBrowserResult(resultCode: Int, data: Intent?) {
        state = SignInUiState.Exchanging
        gateway.complete(resultCode, data) { outcome ->
            when (outcome) {
                // The session is stored (encrypted) before the screen moves on.
                is SignInOutcome.Success -> session.onSignedIn(outcome.tokens) { state = SignInUiState.SignedIn }

                SignInOutcome.Cancelled -> state = SignInUiState.Idle

                is SignInOutcome.Failed -> state = SignInUiState.Failed(outcome.failure)
            }
        }
    }

    /** The session ended (sign-out, expiry, revocation): make the sign-in button usable again. */
    fun onSessionEnded() {
        if (state is SignInUiState.SignedIn) state = SignInUiState.Idle
    }

    override fun onCleared() {
        gateway.cancel()
    }
}
