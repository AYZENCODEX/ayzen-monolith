package tech.ayzen.okass.students

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassComponentTokens
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.workspace.students.AttendanceDay
import tech.ayzen.okass.core.workspace.students.StudentAttendance
import tech.ayzen.okass.core.workspace.students.StudentDues
import tech.ayzen.okass.core.workspace.students.StudentInvoice
import tech.ayzen.okass.core.workspace.students.StudentMetrics
import tech.ayzen.okass.core.workspace.students.StudentPayment
import tech.ayzen.okass.core.workspace.students.StudentTestResult
import tech.ayzen.okass.dashboard.DashboardFormat
import tech.ayzen.okass.core.designsystem.R as DesignR

/*
 * Part 6B-4: what the student detail shows beyond the profile. Everything is read-only and comes from
 * `GET /coaching/students/:id/full`. A null section (the server did not send it) and an empty one (it sent none) are
 * written differently, and a missing figure is a dash that a screen reader says as "Not available". No figure is
 * computed here: the percentages and the amount due are the server's own.
 */

/** One line of an [Entry]: what is written, and what a screen reader says. */
private class Line(val text: String, val spoken: String)

/**
 * "label: value". A null [value] is a dash, spoken as "Not available". [spoken] replaces the value for a screen reader
 * (an amount is "48,500 taka").
 */
@Composable
private fun line(label: String, value: String?, spoken: String? = null): Line {
    val missing = stringResource(DesignR.string.okass_value_missing_description)
    return Line("$label: ${value ?: dash()}", "$label: ${spoken ?: value ?: missing}")
}

@Composable
internal fun AttendanceSection(metrics: StudentMetrics?, attendance: StudentAttendance?) {
    SectionTitle(stringResource(R.string.student_detail_section_attendance))
    if (metrics == null) {
        Field(stringResource(R.string.student_detail_attendance_summary), null)
    } else {
        Field(stringResource(R.string.student_detail_sessions), DashboardFormat.count(metrics.sessions))
        Field(stringResource(R.string.student_detail_present), DashboardFormat.count(metrics.present))
        Field(stringResource(R.string.student_detail_absent), DashboardFormat.count(metrics.absent))
        Field(stringResource(R.string.student_detail_absence_rate), StudentDetailFormat.percent(metrics.absenceRatePct))
    }
    if (attendance == null) {
        Field(stringResource(R.string.student_detail_attendance_days), null)
    } else {
        val from = StudentDetailFormat.day(attendance.from)
        val to = StudentDetailFormat.day(attendance.to)
        if (from != null && to != null) Note(stringResource(R.string.student_detail_attendance_window, from, to))
        if (attendance.days.isEmpty()) {
            Note(stringResource(R.string.student_detail_attendance_none))
        } else {
            AttendanceDays(attendance.days)
        }
    }
}

/** The list can cover 120 days, so it starts with the latest few and "Show all" is the reader's choice. */
@Composable
private fun AttendanceDays(days: List<AttendanceDay>) {
    var showAll by rememberSaveable { mutableStateOf(false) }
    val shown = StudentDetailFormat.recentDays(days, showAll)
    shown.forEach { AttendanceEntry(it) }
    if (days.size > StudentDetailFormat.RECENT_DAYS) {
        if (!showAll) Note(stringResource(R.string.student_detail_attendance_showing, shown.size, days.size))
        TextButton(
            onClick = { showAll = !showAll },
            modifier = Modifier.padding(horizontal = OkassDesign.spacing.sm).heightIn(min = OkassComponentTokens.minTouchTarget),
        ) {
            Text(
                if (showAll) {
                    stringResource(R.string.student_detail_show_recent_days)
                } else {
                    stringResource(R.string.student_detail_show_all_days, days.size)
                },
            )
        }
    }
}

@Composable
private fun AttendanceEntry(day: AttendanceDay) {
    val date = StudentDetailFormat.day(day.date)
    val status = when (day.status) {
        "present" -> stringResource(R.string.student_detail_present)
        "absent" -> stringResource(R.string.student_detail_absent)
        "late" -> stringResource(R.string.student_detail_late)
        else -> null
    }
    val counts = stringResource(
        R.string.student_detail_day_counts,
        DashboardFormat.count(day.present) ?: dash(),
        DashboardFormat.count(day.absent) ?: dash(),
        DashboardFormat.count(day.late) ?: dash(),
    )
    Entry(title = listOfNotNull(date, status).joinToString(" · "), lines = listOf(Line(counts, counts)))
}

@Composable
internal fun TestsSection(metrics: StudentMetrics?, tests: List<StudentTestResult>?) {
    SectionTitle(stringResource(R.string.student_detail_section_tests))
    Field(stringResource(R.string.student_detail_test_performance), StudentDetailFormat.percent(metrics?.testPerformancePct))
    when {
        tests == null -> Field(stringResource(R.string.student_detail_tests_list), null)

        tests.isEmpty() -> Note(stringResource(R.string.student_detail_no_tests))

        else -> tests.forEach { test ->
            Entry(
                title = test.title,
                lines = listOf(
                    line(stringResource(R.string.student_detail_date), StudentDetailFormat.day(test.testDate)),
                    line(stringResource(R.string.student_detail_marks), StudentDetailFormat.marks(test.marks, test.maxMarks)),
                ),
            )
        }
    }
}

@Composable
internal fun MoneySection(dues: StudentDues?, invoices: List<StudentInvoice>?, payments: List<StudentPayment>?) {
    SectionTitle(stringResource(R.string.student_detail_section_money))
    Field(
        stringResource(R.string.student_detail_amount_due),
        DashboardFormat.taka(dues?.dueBdt),
        spoken = DashboardFormat.takaSpoken(dues?.dueBdt),
    )
    Field(stringResource(R.string.student_detail_dues_state), duesState(dues?.state))
    // The server works the amount out from the newest 50 invoices only; the students list uses all of them.
    Note(stringResource(R.string.student_detail_due_note))

    SubTitle(stringResource(R.string.student_detail_invoices))
    when {
        invoices == null -> Field(stringResource(R.string.student_detail_invoices), null)
        invoices.isEmpty() -> Note(stringResource(R.string.student_detail_no_invoices))
        else -> invoices.forEach { InvoiceEntry(it) }
    }

    SubTitle(stringResource(R.string.student_detail_payments))
    when {
        payments == null -> Field(stringResource(R.string.student_detail_payments), null)
        payments.isEmpty() -> Note(stringResource(R.string.student_detail_no_payments))
        else -> payments.forEach { PaymentEntry(it) }
    }
}

@Composable
private fun InvoiceEntry(invoice: StudentInvoice) {
    // A paid date is expected on a paid invoice and only then (or when the server sent one); on the others it would be noise.
    val showPaidOn = invoice.paidAt != null || invoice.status == "paid"
    Entry(
        title = invoice.period,
        lines = listOfNotNull(
            line(
                stringResource(R.string.student_detail_invoice_amount),
                DashboardFormat.taka(invoice.amount),
                DashboardFormat.takaSpoken(invoice.amount),
            ),
            line(stringResource(R.string.student_detail_invoice_status), invoiceStatus(invoice.status)),
            line(stringResource(R.string.student_detail_invoice_due_on), StudentDetailFormat.day(invoice.dueOn)),
            if (showPaidOn) {
                line(stringResource(R.string.student_detail_invoice_paid_on), StudentDetailFormat.day(invoice.paidAt))
            } else {
                null
            },
        ),
    )
}

@Composable
private fun PaymentEntry(payment: StudentPayment) {
    val showVerifiedOn = payment.verifiedAt != null || payment.status == "verified"
    Entry(
        title = paymentMethod(payment.method),
        lines = listOfNotNull(
            line(
                stringResource(R.string.student_detail_invoice_amount),
                DashboardFormat.taka(payment.amount),
                DashboardFormat.takaSpoken(payment.amount),
            ),
            line(stringResource(R.string.student_detail_invoice_status), paymentStatus(payment.status)),
            line(stringResource(R.string.student_detail_payment_for), payment.period),
            line(stringResource(R.string.student_detail_payment_added), StudentDetailFormat.day(payment.createdAt)),
            if (showVerifiedOn) {
                line(stringResource(R.string.student_detail_payment_verified_on), StudentDetailFormat.day(payment.verifiedAt))
            } else {
                null
            },
        ),
    )
}

/** The server's own words are shown for a value this app does not know, never hidden. */
@Composable
private fun duesState(value: String?): String? = when (value) {
    "due" -> stringResource(R.string.student_detail_dues_due)
    "none" -> stringResource(R.string.student_detail_dues_none)
    "paid" -> stringResource(R.string.student_detail_dues_paid)
    else -> value
}

@Composable
private fun invoiceStatus(value: String?): String? = when (value) {
    "pending" -> stringResource(R.string.student_detail_invoice_pending)
    "claimed" -> stringResource(R.string.student_detail_invoice_claimed)
    "paid" -> stringResource(R.string.student_detail_invoice_paid)
    "rejected" -> stringResource(R.string.student_detail_invoice_rejected)
    "void" -> stringResource(R.string.student_detail_invoice_void)
    else -> value
}

@Composable
private fun paymentStatus(value: String?): String? = when (value) {
    "claimed" -> stringResource(R.string.student_detail_payment_claimed)
    "verified" -> stringResource(R.string.student_detail_payment_verified)
    "rejected" -> stringResource(R.string.student_detail_payment_rejected)
    else -> value
}

@Composable
private fun paymentMethod(value: String?): String? = when (value) {
    "cash" -> stringResource(R.string.student_detail_method_cash)
    "gateway" -> stringResource(R.string.student_detail_method_gateway)
    else -> value
}

@Composable
private fun dash(): String = stringResource(DesignR.string.okass_value_missing)

/** One record: a title and some lines, read as one item. A null title is a dash, spoken as "Not available". */
@Composable
private fun Entry(title: String?, lines: List<Line>) {
    val spacing = OkassDesign.spacing
    val missing = stringResource(DesignR.string.okass_value_missing_description)
    val spoken = (listOf(title ?: missing) + lines.map { it.spoken }).joinToString(". ")
    Column(
        Modifier
            .fillMaxWidth()
            .semantics(mergeDescendants = true) { contentDescription = spoken }
            .padding(horizontal = spacing.screenPadding, vertical = spacing.sm),
        verticalArrangement = Arrangement.spacedBy(spacing.xs),
    ) {
        Text(title ?: dash(), style = MaterialTheme.typography.bodyLarge)
        lines.forEach {
            Text(it.text, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

@Composable
private fun SubTitle(text: String) {
    val spacing = OkassDesign.spacing
    Text(
        text,
        style = MaterialTheme.typography.titleSmall,
        modifier = Modifier.padding(horizontal = spacing.screenPadding, vertical = spacing.sm).semantics { heading() },
    )
}

@Composable
private fun Note(text: String) {
    Text(
        text,
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        modifier = Modifier.padding(horizontal = OkassDesign.spacing.screenPadding, vertical = OkassDesign.spacing.xs),
    )
}
