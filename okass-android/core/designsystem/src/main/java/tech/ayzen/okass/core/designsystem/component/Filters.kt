package tech.ayzen.okass.core.designsystem.component

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilterChip
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.R

/**
 * A scrolling row of filters. The caller owns the selection, so the same row works for single and multiple choice.
 */
@Composable
fun <T> FilterChipRow(
    options: List<T>,
    isSelected: (T) -> Boolean,
    label: @Composable (T) -> String,
    onClick: (T) -> Unit,
    modifier: Modifier = Modifier,
) {
    Row(
        modifier = modifier.horizontalScroll(rememberScrollState()),
        horizontalArrangement = Arrangement.spacedBy(OkassDesign.spacing.sm),
    ) {
        for (option in options) {
            FilterChip(selected = isSelected(option), onClick = { onClick(option) }, label = { Text(label(option)) })
        }
    }
}

/** A single-line search box. [onSearch] runs from the keyboard's search key. */
@Composable
fun SearchField(query: String, onQueryChange: (String) -> Unit, label: String, modifier: Modifier = Modifier, onSearch: () -> Unit = {}) {
    val focus = LocalFocusManager.current
    OutlinedTextField(
        value = query,
        onValueChange = onQueryChange,
        modifier = modifier.fillMaxWidth(),
        label = { Text(label) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
        keyboardActions = KeyboardActions(
            onSearch = {
                focus.clearFocus()
                onSearch()
            },
        ),
        trailingIcon = if (query.isEmpty()) {
            null
        } else {
            {
                val clearDescription = stringResource(R.string.okass_clear_description, label)
                TextButton(
                    onClick = { onQueryChange("") },
                    modifier = Modifier.semantics { contentDescription = clearDescription },
                ) { Text(stringResource(R.string.okass_clear)) }
            }
        },
    )
}
