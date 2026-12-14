package tech.ayzen.okass.core.designsystem.component

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.R

/** The standard content card. It is clickable only when [onClick] is given. */
@Composable
fun OkassCard(modifier: Modifier = Modifier, onClick: (() -> Unit)? = null, content: @Composable ColumnScope.() -> Unit) {
    val spacing = OkassDesign.spacing
    val body: @Composable ColumnScope.() -> Unit = {
        Column(Modifier.padding(spacing.lg), verticalArrangement = Arrangement.spacedBy(spacing.xs), content = content)
    }
    if (onClick == null) {
        Card(modifier = modifier.fillMaxWidth(), content = body)
    } else {
        Card(onClick = onClick, modifier = modifier.fillMaxWidth(), content = body)
    }
}

/**
 * One number with its name. A null [value] means the server did not send it and shows "—", never an invented zero.
 * The caller formats the value.
 */
@Composable
fun MetricTile(
    label: String,
    value: String?,
    modifier: Modifier = Modifier,
    supporting: String? = null,
    onClick: (() -> Unit)? = null,
    /** What a screen reader says for [value] when the written form is awkward, such as a currency sign. */
    valueDescription: String? = null,
) {
    val missing = stringResource(R.string.okass_value_missing_description)
    OkassCard(modifier = modifier.semantics(mergeDescendants = true) {}, onClick = onClick) {
        Text(label, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            value ?: stringResource(R.string.okass_value_missing),
            style = MaterialTheme.typography.headlineMedium,
            // A screen reader would skip a bare dash.
            modifier = when {
                value == null -> Modifier.semantics { contentDescription = missing }
                valueDescription != null -> Modifier.semantics { contentDescription = valueDescription }
                else -> Modifier
            },
        )
        if (supporting != null) {
            Text(supporting, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
