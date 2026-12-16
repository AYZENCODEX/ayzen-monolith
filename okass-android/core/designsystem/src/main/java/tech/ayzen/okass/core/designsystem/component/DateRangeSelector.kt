package tech.ayzen.okass.core.designsystem.component

import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDateRangePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import tech.ayzen.okass.core.designsystem.OkassComponentTokens
import tech.ayzen.okass.core.designsystem.R
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/** A button showing the chosen range; tapping it opens a calendar. [onRangeChange] runs only on Apply. */
@Composable
fun DateRangeSelector(range: DateRange?, onRangeChange: (DateRange) -> Unit, modifier: Modifier = Modifier) {
    var open by rememberSaveable { mutableStateOf(false) }
    val formatter = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
    val text = if (range == null) {
        stringResource(R.string.okass_select_dates)
    } else {
        stringResource(R.string.okass_date_range, formatter.format(range.start), formatter.format(range.end))
    }
    val description = if (range == null) {
        stringResource(R.string.okass_select_dates_description)
    } else {
        stringResource(R.string.okass_date_range_description, text)
    }
    OutlinedButton(
        onClick = { open = true },
        modifier = modifier.heightIn(min = OkassComponentTokens.minTouchTarget).semantics { contentDescription = description },
    ) {
        Text(text)
    }
    if (open) {
        DateRangeDialog(
            initial = range,
            onApply = {
                open = false
                onRangeChange(it)
            },
            onDismiss = { open = false },
        )
    }
}

/** Apply stays disabled until both ends are picked. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun DateRangeDialog(initial: DateRange?, onApply: (DateRange) -> Unit, onDismiss: () -> Unit) {
    val state = rememberDateRangePickerState(
        initialSelectedStartDateMillis = initial?.start?.toPickerMillis(),
        initialSelectedEndDateMillis = initial?.end?.toPickerMillis(),
    )
    val start = state.selectedStartDateMillis
    val end = state.selectedEndDateMillis
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(
                onClick = {
                    if (start != null && end != null) onApply(DateRange(pickerMillisToDate(start), pickerMillisToDate(end)))
                },
                enabled = start != null && end != null,
            ) { Text(stringResource(R.string.okass_apply)) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.okass_cancel)) } },
    ) {
        // The weight keeps the buttons on screen when the calendar is taller than the dialog.
        DateRangePicker(state = state, modifier = Modifier.weight(1f))
    }
}
