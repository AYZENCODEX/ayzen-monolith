package tech.ayzen.okass.signin

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.R
import tech.ayzen.okass.core.auth.SignInFailure

/** Wires the ViewModel to the browser launch. Everything visible is in [SignInScreen]. */
@Composable
fun SignInRoute(viewModel: SignInViewModel, @StringRes notice: Int?, modifier: Modifier = Modifier) {
    val state = viewModel.state
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        viewModel.onBrowserResult(result.resultCode, result.data)
    }
    LaunchedEffect(state) {
        when (state) {
            is SignInUiState.LaunchBrowser -> {
                launcher.launch(state.intent)
                viewModel.onBrowserLaunched()
            }

            else -> Unit
        }
    }
    SignInScreen(state = state, onSignIn = viewModel::onSignInClicked, notice = notice, modifier = modifier)
}

@Composable
fun SignInScreen(state: SignInUiState, onSignIn: () -> Unit, @StringRes notice: Int?, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text(stringResource(R.string.signin_title), style = MaterialTheme.typography.headlineSmall)
        Text(
            stringResource(R.string.signin_body),
            style = MaterialTheme.typography.bodyLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        if (notice != null) {
            Text(
                stringResource(notice),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.error,
                textAlign = TextAlign.Center,
            )
        }
        Button(onClick = onSignIn, enabled = !state.isBusy && state !is SignInUiState.SignedIn) {
            Text(stringResource(R.string.signin_button))
        }
        progressText(state)?.let { message ->
            CircularProgressIndicator()
            Text(message, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center)
        }
        if (state is SignInUiState.Failed) {
            Text(
                stringResource(failureMessage(state.failure)),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.error,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun progressText(state: SignInUiState): String? = when (state) {
    SignInUiState.Starting, is SignInUiState.LaunchBrowser -> stringResource(R.string.signin_progress_starting)
    SignInUiState.WaitingForBrowser -> stringResource(R.string.signin_progress_browser)
    SignInUiState.Exchanging -> stringResource(R.string.signin_progress_finishing)
    else -> null
}

private fun failureMessage(failure: SignInFailure): Int = when (failure) {
    SignInFailure.NETWORK -> R.string.signin_error_network
    SignInFailure.PROVIDER_CONFIGURATION -> R.string.signin_error_configuration
    SignInFailure.ACCESS_DENIED -> R.string.signin_error_denied
    SignInFailure.INVALID_RESPONSE -> R.string.signin_error_invalid_response
    SignInFailure.NO_BROWSER -> R.string.signin_error_no_browser
    SignInFailure.UNKNOWN -> R.string.signin_error_unknown
}
