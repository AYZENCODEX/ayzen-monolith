package tech.ayzen.okass.signin

import android.content.Intent
import tech.ayzen.okass.core.auth.SignInFailure

/** What the sign-in screen shows. Never holds a token. */
sealed interface SignInUiState {
    data object Idle : SignInUiState

    /** Reading the server's discovery document. */
    data object Starting : SignInUiState

    /** The browser intent is ready; the screen launches it once and reports back. */
    class LaunchBrowser(val intent: Intent) : SignInUiState

    data object WaitingForBrowser : SignInUiState

    /** Exchanging the authorization code for tokens. */
    data object Exchanging : SignInUiState

    data object SignedIn : SignInUiState

    data class Failed(val failure: SignInFailure) : SignInUiState
}

/** True while a sign-in is running, so the button must not start a second one. */
val SignInUiState.isBusy: Boolean
    get() = this is SignInUiState.Starting ||
        this is SignInUiState.LaunchBrowser ||
        this is SignInUiState.WaitingForBrowser ||
        this is SignInUiState.Exchanging
