package tech.ayzen.okass

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import dagger.hilt.android.AndroidEntryPoint
import tech.ayzen.okass.batches.BatchListViewModel
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.dashboard.SummaryViewModel
import tech.ayzen.okass.guardians.GuardianDetailViewModel
import tech.ayzen.okass.guardians.GuardianListViewModel
import tech.ayzen.okass.navigation.OkassApp
import tech.ayzen.okass.session.SessionViewModel
import tech.ayzen.okass.signin.SignInViewModel
import tech.ayzen.okass.students.StudentDetailViewModel
import tech.ayzen.okass.students.StudentListViewModel
import tech.ayzen.okass.workspace.WorkspaceViewModel

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val signInViewModel: SignInViewModel by viewModels()
    private val sessionViewModel: SessionViewModel by viewModels()
    private val workspaceViewModel: WorkspaceViewModel by viewModels()
    private val summaryViewModel: SummaryViewModel by viewModels()
    private val studentListViewModel: StudentListViewModel by viewModels()
    private val studentDetailViewModel: StudentDetailViewModel by viewModels()
    private val batchListViewModel: BatchListViewModel by viewModels()
    private val guardianListViewModel: GuardianListViewModel by viewModels()
    private val guardianDetailViewModel: GuardianDetailViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            OkassTheme {
                OkassApp(
                    signInViewModel,
                    sessionViewModel,
                    workspaceViewModel,
                    summaryViewModel,
                    studentListViewModel,
                    studentDetailViewModel,
                    batchListViewModel,
                    guardianListViewModel,
                    guardianDetailViewModel,
                )
            }
        }
    }
}
