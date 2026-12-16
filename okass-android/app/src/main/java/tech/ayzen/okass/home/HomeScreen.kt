package tech.ayzen.okass.home

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import tech.ayzen.okass.BuildConfig
import tech.ayzen.okass.R
import tech.ayzen.okass.core.workspace.SubscriptionStatus
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResult
import tech.ayzen.okass.core.workspace.WorkspaceStatus
import tech.ayzen.okass.diagnostics.HomeExtra
import tech.ayzen.okass.workspace.WorkspaceUiState

/** One screen per workspace state. Owner content exists only in the [WorkspaceResult.Owner] branch. */
@Composable
fun HomeScreen(
    state: WorkspaceUiState,
    onReload: () -> Unit,
    onSignOut: (() -> Unit)?,
    modifier: Modifier = Modifier,
    extra: HomeExtra = {},
) {
    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .wrapContentWidth()
            .widthIn(max = 600.dp)
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        when (state) {
            WorkspaceUiState.Loading -> {
                CircularProgressIndicator()
                Body(R.string.workspace_loading)
            }

            is WorkspaceUiState.Loaded -> {
                Workspace(state.result)
                if (state.result != WorkspaceResult.SignedOut) {
                    Button(onClick = onReload) { Text(stringResource(R.string.workspace_reload)) }
                }
            }
        }
        // Owners sign out from the Account tab; everyone else needs the button here.
        if (onSignOut != null) SessionFooter(onSignOut, extra)
    }
}

/** Sign out, any build-type extra and the non-production environment label. */
@Composable
internal fun SessionFooter(onSignOut: () -> Unit, extra: HomeExtra) {
    OutlinedButton(onClick = onSignOut) {
        Text(stringResource(R.string.home_sign_out))
    }
    extra()
    if (BuildConfig.ENVIRONMENT != "prod") {
        Text(
            stringResource(R.string.home_environment, BuildConfig.ENVIRONMENT),
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun Workspace(result: WorkspaceResult) {
    when (result) {
        is WorkspaceResult.Owner -> {
            Title(result.workspace.name)
            Body(R.string.home_body)
            OwnerNotices(result)
        }

        WorkspaceResult.NotOwner -> Message(R.string.workspace_not_owner_title, R.string.workspace_not_owner_body)

        WorkspaceResult.NoWorkspace -> Message(R.string.workspace_none_title, R.string.workspace_none_body)

        WorkspaceResult.AppNotAllowed -> Message(R.string.workspace_app_blocked_title, R.string.workspace_app_blocked_body)

        is WorkspaceResult.Unreachable -> when (result.cause) {
            UnreachableCause.NETWORK -> Message(R.string.workspace_offline_title, R.string.workspace_offline_body)
            UnreachableCause.SERVER -> Message(R.string.workspace_server_title, R.string.workspace_server_body)
        }

        // The session state is already moving the app to sign-in.
        WorkspaceResult.SignedOut -> Unit
    }
}

/** What the owner must know before acting: a paused workspace and a lapsed or unreadable subscription. */
@Composable
internal fun OwnerNotices(owner: WorkspaceResult.Owner) {
    if (owner.workspace.status == WorkspaceStatus.PAUSED) {
        Warning(R.string.workspace_paused_title, R.string.workspace_paused_body)
    }
    when (owner.subscription) {
        SubscriptionStatus.EXPIRED -> Warning(R.string.subscription_expired_title, R.string.subscription_expired_body)
        SubscriptionStatus.UNKNOWN -> Warning(R.string.subscription_unknown_title, R.string.subscription_unknown_body)
        SubscriptionStatus.CURRENT -> Unit
    }
}

@Composable
private fun Title(text: String) {
    Text(text, style = MaterialTheme.typography.headlineSmall, textAlign = TextAlign.Center)
}

@Composable
private fun Body(@StringRes text: Int) {
    Text(
        stringResource(text),
        style = MaterialTheme.typography.bodyLarge,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        textAlign = TextAlign.Center,
    )
}

@Composable
private fun Message(@StringRes title: Int, @StringRes body: Int) {
    Title(stringResource(title))
    Body(body)
}

@Composable
private fun Warning(@StringRes title: Int, @StringRes body: Int) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.errorContainer,
            contentColor = MaterialTheme.colorScheme.onErrorContainer,
        ),
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(stringResource(title), style = MaterialTheme.typography.titleMedium)
            Text(stringResource(body), style = MaterialTheme.typography.bodyMedium)
        }
    }
}
