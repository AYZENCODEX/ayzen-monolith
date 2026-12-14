package tech.ayzen.okass.students

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect

/** The detail of one student for a confirmed owner. */
@Composable
fun StudentDetailRoute(viewModel: StudentDetailViewModel, studentId: Long, onBack: () -> Unit) {
    LaunchedEffect(studentId) { viewModel.open(studentId) }
    StudentDetailScreen(state = viewModel.state, onBack = onBack, onRetry = viewModel::retry)
}
