package tech.ayzen.okass.core.designsystem.state

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import tech.ayzen.okass.core.designsystem.OkassComponentTokens
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.R

/**
 * Base states every data screen must show. They carry no business text of their own: callers pass the words, and the
 * defaults are generic. None of them accepts a raw exception or server message, so internals are not shown by accident.
 */

/** Work is in progress and nothing can be shown yet. */
@Composable
fun LoadingState(modifier: Modifier = Modifier, message: String = stringResource(R.string.okass_loading)) {
    val spacing = OkassDesign.spacing
    CenteredColumn(modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
        CircularProgressIndicator(
            modifier = Modifier.size(OkassComponentTokens.progressSize),
            strokeWidth = OkassComponentTokens.progressStroke,
        )
        Spacer(Modifier.size(spacing.md))
        Text(message, style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/**
 * Something failed. [onRetry] is null when trying again would not help (for example "owners only"). While [retrying]
 * the button is disabled, so a second tap cannot start a second request.
 */
@Composable
fun ErrorState(title: String, message: String, modifier: Modifier = Modifier, onRetry: (() -> Unit)? = null, retrying: Boolean = false) {
    val spacing = OkassDesign.spacing
    CenteredColumn(modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
        Text(title, style = MaterialTheme.typography.titleLarge, color = MaterialTheme.colorScheme.error, textAlign = TextAlign.Center)
        Spacer(Modifier.size(spacing.sm))
        Text(
            message,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        if (onRetry != null) {
            Spacer(Modifier.size(spacing.lg))
            RetryButton(onRetry, retrying)
        }
    }
}

/** The request worked and there is nothing to list. Not an error: no red, no retry. */
@Composable
fun EmptyState(title: String, message: String, modifier: Modifier = Modifier, action: (@Composable () -> Unit)? = null) {
    val spacing = OkassDesign.spacing
    CenteredColumn(modifier) {
        Text(title, style = MaterialTheme.typography.titleLarge, textAlign = TextAlign.Center)
        Spacer(Modifier.size(spacing.sm))
        Text(
            message,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        if (action != null) {
            Spacer(Modifier.size(spacing.lg))
            action()
        }
    }
}

/** A retry button that cannot be tapped twice: while [busy] it is disabled and says so. */
@Composable
fun RetryButton(onClick: () -> Unit, busy: Boolean = false, modifier: Modifier = Modifier) {
    Button(
        onClick = onClick,
        enabled = !busy,
        modifier = modifier.heightIn(min = OkassComponentTokens.minTouchTarget),
    ) {
        Text(stringResource(if (busy) R.string.okass_retrying else R.string.okass_retry))
    }
}

/**
 * Shown above content when the device has no connection. It does not replace the content, and it only offers a retry
 * when the caller can actually retry.
 */
@Composable
fun OfflineBanner(
    modifier: Modifier = Modifier,
    message: String = stringResource(R.string.okass_offline),
    onRetry: (() -> Unit)? = null,
    retrying: Boolean = false,
) {
    val spacing = OkassDesign.spacing
    Surface(
        modifier = modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.tertiaryContainer,
        contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
    ) {
        Row(
            modifier = Modifier.padding(horizontal = spacing.lg, vertical = spacing.sm),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(spacing.sm),
        ) {
            Text(message, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
            if (onRetry != null) {
                TextButton(
                    onClick = onRetry,
                    enabled = !retrying,
                    modifier = Modifier.heightIn(min = OkassComponentTokens.minTouchTarget),
                ) {
                    Text(stringResource(if (retrying) R.string.okass_retrying else R.string.okass_retry))
                }
            }
        }
    }
}

@Composable
private fun CenteredColumn(modifier: Modifier, content: @Composable () -> Unit) {
    val spacing = OkassDesign.spacing
    Column(
        modifier = modifier.fillMaxWidth().padding(spacing.xl),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Column(
            modifier = Modifier.widthIn(max = OkassComponentTokens.stateMaxWidth),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) { content() }
    }
}
