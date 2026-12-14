package tech.ayzen.okass.students

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import tech.ayzen.okass.R
import tech.ayzen.okass.core.designsystem.OkassComponentTokens
import tech.ayzen.okass.core.designsystem.OkassDesign
import tech.ayzen.okass.core.designsystem.component.ListRow
import tech.ayzen.okass.core.designsystem.state.ErrorState
import tech.ayzen.okass.core.designsystem.state.LoadingState
import tech.ayzen.okass.core.workspace.students.StudentDetail
import tech.ayzen.okass.core.workspace.students.StudentEnrollment
import tech.ayzen.okass.dashboard.DashboardFormat
import java.time.LocalDate
import java.time.format.DateTimeParseException
import tech.ayzen.okass.core.designsystem.R as DesignR

/**
 * One student: profile, batches, attendance, tests and money. Only what the server sent is shown, and a missing value is
 * a dash. Guardians are Part 6C.
 */
@Composable
fun StudentDetailScreen(state: StudentDetailUiState, onBack: () -> Unit, onRetry: () -> Unit, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxSize()) {
        TextButton(
            onClick = onBack,
            modifier = Modifier.padding(horizontal = OkassDesign.spacing.sm).heightIn(min = OkassComponentTokens.minTouchTarget),
        ) {
            Text(stringResource(R.string.student_detail_back))
        }
        Box(Modifier.weight(1f).fillMaxWidth()) {
            when (state) {
                StudentDetailUiState.Loading ->
                    LoadingState(Modifier.fillMaxSize(), message = stringResource(R.string.student_detail_loading))

                is StudentDetailUiState.Loaded -> Profile(state.student)

                is StudentDetailUiState.Unavailable -> Unavailable(state.problem, onRetry)
            }
        }
    }
}

@Composable
private fun Unavailable(problem: StudentDetailProblem, onRetry: () -> Unit) {
    val words = when (problem) {
        StudentDetailProblem.NETWORK -> R.string.workspace_offline_title to R.string.workspace_offline_body

        StudentDetailProblem.SERVER -> R.string.workspace_server_title to R.string.workspace_server_body

        StudentDetailProblem.NOT_FOUND -> R.string.student_detail_not_found_title to R.string.student_detail_not_found_body

        StudentDetailProblem.NOT_ALLOWED -> R.string.students_unavailable_title to R.string.student_detail_not_allowed_body

        // The session state is already moving the app to sign-in.
        StudentDetailProblem.SIGNED_OUT -> return
    }
    ErrorState(
        stringResource(words.first),
        stringResource(words.second),
        Modifier.fillMaxSize(),
        if (problem.canRetry) onRetry else null,
    )
}

@Composable
private fun Profile(student: StudentDetail) {
    val spacing = OkassDesign.spacing
    val profile = student.profile
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = spacing.xl),
        verticalArrangement = Arrangement.spacedBy(spacing.xs),
    ) {
        val name = profile.nickname?.let { stringResource(R.string.students_name_with_nickname, profile.fullName, it) }
            ?: profile.fullName
        Text(
            name,
            style = MaterialTheme.typography.headlineSmall,
            modifier = Modifier.padding(horizontal = spacing.screenPadding).semantics { heading() },
        )
        SectionTitle(stringResource(R.string.student_detail_section_profile))
        Field(stringResource(R.string.student_detail_school), profile.schoolCollege)
        Field(stringResource(R.string.student_detail_curriculum), profile.curriculum)
        Field(stringResource(R.string.student_detail_father), profile.fatherName)
        Field(stringResource(R.string.student_detail_mother), profile.motherName)
        Field(stringResource(R.string.student_detail_address), profile.address)
        Field(stringResource(R.string.student_detail_residential_address), profile.residentialAddress)
        SectionTitle(stringResource(R.string.student_detail_section_batches))
        Batches(student.enrollments)
        AttendanceSection(student.metrics, student.attendance)
        TestsSection(student.metrics, student.tests)
        MoneySection(student.dues, student.invoices, student.payments)
    }
}

@Composable
internal fun SectionTitle(text: String) {
    val spacing = OkassDesign.spacing
    HorizontalDivider(Modifier.padding(top = spacing.md))
    Text(
        text,
        style = MaterialTheme.typography.titleMedium,
        modifier = Modifier.padding(horizontal = spacing.screenPadding, vertical = spacing.sm).semantics { heading() },
    )
}

/** [spoken] replaces [value] for a screen reader (an amount is "48,500 taka"); a null value is always "Not available". */
@Composable
internal fun Field(label: String, value: String?, spoken: String? = null) {
    val spacing = OkassDesign.spacing
    val missing = stringResource(DesignR.string.okass_value_missing_description)
    Column(
        Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}.padding(horizontal = spacing.screenPadding, vertical = spacing.xs),
    ) {
        Text(label, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            value ?: stringResource(DesignR.string.okass_value_missing),
            style = MaterialTheme.typography.bodyLarge,
            // A screen reader would skip a bare dash.
            modifier = when {
                value == null -> Modifier.semantics { contentDescription = missing }
                spoken != null -> Modifier.semantics { contentDescription = spoken }
                else -> Modifier
            },
        )
    }
}

/** A null list was not sent by the server, which is not the same as a student with no batch. */
@Composable
private fun Batches(enrollments: List<StudentEnrollment>?) {
    when {
        enrollments == null -> Field(stringResource(R.string.student_detail_section_batches), null)

        enrollments.isEmpty() -> Text(
            stringResource(R.string.student_detail_no_batches),
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.padding(horizontal = OkassDesign.spacing.screenPadding),
        )

        else -> enrollments.forEach { Enrollment(it) }
    }
}

@Composable
private fun Enrollment(enrollment: StudentEnrollment) {
    val status = when (enrollment.status) {
        "active" -> stringResource(R.string.student_detail_status_active)
        "dropped" -> stringResource(R.string.student_detail_status_dropped)
        else -> enrollment.status
    }
    val joined = enrollment.joinedOn?.let { stringResource(R.string.student_detail_joined, joinedDate(it)) }
    ListRow(
        title = enrollment.batchName ?: stringResource(DesignR.string.okass_value_missing),
        supporting = listOfNotNull(status, joined).joinToString(" · ").ifEmpty { null },
    )
}

/** "2 Jan 2026". Anything that is not a plain date is shown as the server sent it. */
private fun joinedDate(value: String): String = try {
    val day = LocalDate.parse(value)
    "${DashboardFormat.shortDate(day)} ${day.year}"
} catch (_: DateTimeParseException) {
    value
}
