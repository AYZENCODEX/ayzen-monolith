package tech.ayzen.okass.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import tech.ayzen.okass.batches.BatchListRoute
import tech.ayzen.okass.batches.BatchListViewModel
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.dashboard.DashboardRoute
import tech.ayzen.okass.dashboard.SummaryViewModel
import tech.ayzen.okass.diagnostics.diagnosticsDestination
import tech.ayzen.okass.diagnostics.diagnosticsLink
import tech.ayzen.okass.guardians.GuardianDetailRoute
import tech.ayzen.okass.guardians.GuardianDetailViewModel
import tech.ayzen.okass.guardians.GuardianListRoute
import tech.ayzen.okass.guardians.GuardianListViewModel
import tech.ayzen.okass.home.AccountScreen
import tech.ayzen.okass.home.HomeScreen
import tech.ayzen.okass.home.ownerOrNull
import tech.ayzen.okass.home.ownerWorkspaceOrNull
import tech.ayzen.okass.session.SessionViewModel
import tech.ayzen.okass.signin.SignInRoute
import tech.ayzen.okass.signin.SignInViewModel
import tech.ayzen.okass.signin.signedOutNotice
import tech.ayzen.okass.students.StudentDetailRoute
import tech.ayzen.okass.students.StudentDetailViewModel
import tech.ayzen.okass.students.StudentListRoute
import tech.ayzen.okass.students.StudentListViewModel
import tech.ayzen.okass.workspace.WorkspaceViewModel

/** Routes exist only for screens that are implemented. Tab routes are listed in [TopDestination]. */
private const val SIGN_IN_ROUTE = "signin"
private const val GUARDIAN_ID_ARG = "linkId"
private const val GUARDIAN_DETAIL_ROUTE = "guardians/{$GUARDIAN_ID_ARG}"
private const val STUDENT_ID_ARG = "studentId"
private const val STUDENT_DETAIL_ROUTE = "students/{$STUDENT_ID_ARG}"

@Composable
fun OkassApp(
    signInViewModel: SignInViewModel,
    sessionViewModel: SessionViewModel,
    workspaceViewModel: WorkspaceViewModel,
    summaryViewModel: SummaryViewModel,
    studentListViewModel: StudentListViewModel,
    studentDetailViewModel: StudentDetailViewModel,
    batchListViewModel: BatchListViewModel,
    guardianListViewModel: GuardianListViewModel,
    guardianDetailViewModel: GuardianDetailViewModel,
) {
    val session = sessionViewModel.state
    if (session == SessionState.NotRestored) {
        // Reading the saved session takes a moment; do not flash the sign-in screen at someone who is signed in.
        OkassShell(selected = null, onSelect = {}) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        }
    } else {
        AppNavigation(
            session,
            signInViewModel,
            workspaceViewModel,
            sessionViewModel,
            summaryViewModel,
            studentListViewModel,
            studentDetailViewModel,
            batchListViewModel,
            guardianListViewModel,
            guardianDetailViewModel,
        )
    }
}

/** The session decides the screen: signing in, signing out, expiry and revocation all arrive here as a state change. */
@Composable
private fun AppNavigation(
    session: SessionState,
    signInViewModel: SignInViewModel,
    workspaceViewModel: WorkspaceViewModel,
    sessionViewModel: SessionViewModel,
    summaryViewModel: SummaryViewModel,
    studentListViewModel: StudentListViewModel,
    studentDetailViewModel: StudentDetailViewModel,
    batchListViewModel: BatchListViewModel,
    guardianListViewModel: GuardianListViewModel,
    guardianDetailViewModel: GuardianDetailViewModel,
) {
    val navController = rememberNavController()
    val signedIn = session == SessionState.SignedIn
    val home = TopDestination.HOME.route
    val startRoute = remember { if (signedIn) home else SIGN_IN_ROUTE }
    LaunchedEffect(signedIn) {
        // Loaded here, not by one screen: after process death any tab can be the first one restored.
        if (signedIn) workspaceViewModel.start()
        val current = navController.currentDestination?.route
        if (signedIn && current == SIGN_IN_ROUTE) {
            navController.navigate(home) { popUpTo(SIGN_IN_ROUTE) { inclusive = true } }
        } else if (!signedIn && current != null && current != SIGN_IN_ROUTE) {
            // Any signed-in screen, including the debug diagnostics, leaves the back stack when the session ends.
            signInViewModel.onSessionEnded()
            navController.navigate(SIGN_IN_ROUTE) { popUpTo(0) { inclusive = true } }
            // The next account must not get this one's saved tab state.
            TopDestination.entries.forEach { navController.clearBackStack(it.route) }
        }
    }
    val entry by navController.currentBackStackEntryAsState()
    val isOwner = signedIn && workspaceViewModel.state.ownerWorkspaceOrNull() != null
    // The overview, the student list and the guardian list are asked for only after the server has said "owner", never for any other role.
    LaunchedEffect(isOwner) {
        if (isOwner) {
            summaryViewModel.start()
            studentListViewModel.start()
            batchListViewModel.start()
            guardianListViewModel.start()
        }
    }
    // Navigation appears only on a tab, and only once the server has answered "owner".
    val selected = TopDestination.fromRoute(entry?.destination?.route).takeIf { isOwner }

    // Status for everyone the server has not confirmed as owner, with a way to sign out.
    val status: @Composable () -> Unit = {
        HomeScreen(
            state = workspaceViewModel.state,
            onReload = workspaceViewModel::reload,
            onSignOut = sessionViewModel::signOut,
            extra = diagnosticsLink(navController),
        )
    }

    OkassShell(selected = selected, onSelect = navController::selectTab) {
        NavHost(navController = navController, startDestination = startRoute) {
            composable(SIGN_IN_ROUTE) {
                val notice = (session as? SessionState.SignedOut)?.let { signedOutNotice(it.reason) }
                SignInRoute(viewModel = signInViewModel, notice = notice)
            }
            composable(TopDestination.HOME.route) {
                // Read here, so this destination follows the workspace state.
                val owner = workspaceViewModel.state.ownerOrNull()
                if (signedIn && owner != null) {
                    DashboardRoute(viewModel = summaryViewModel, owner = owner)
                } else {
                    status()
                }
            }
            composable(TopDestination.STUDENTS.route) {
                if (signedIn && workspaceViewModel.state.ownerWorkspaceOrNull() != null) {
                    StudentListRoute(
                        viewModel = studentListViewModel,
                        onOpenStudent = { id -> navController.navigate("students/$id") { launchSingleTop = true } },
                    )
                } else {
                    status()
                }
            }
            composable(TopDestination.BATCHES.route) {
                if (signedIn && workspaceViewModel.state.ownerWorkspaceOrNull() != null) {
                    BatchListRoute(viewModel = batchListViewModel)
                } else {
                    status()
                }
            }
            composable(TopDestination.GUARDIANS.route) {
                if (signedIn && workspaceViewModel.state.ownerWorkspaceOrNull() != null) {
                    GuardianListRoute(
                        viewModel = guardianListViewModel,
                        onOpenGuardian = { id -> navController.navigate("guardians/$id") { launchSingleTop = true } },
                    )
                } else {
                    status()
                }
            }
            composable(GUARDIAN_DETAIL_ROUTE) { detail ->
                // Disposed after the exit transition, so a recreated activity or a newly opened guardian keeps its page.
                DisposableEffect(Unit) {
                    onDispose {
                        if (navController.currentDestination?.route != GUARDIAN_DETAIL_ROUTE) guardianDetailViewModel.close()
                    }
                }
                if (signedIn && workspaceViewModel.state.ownerWorkspaceOrNull() != null) {
                    GuardianDetailRoute(
                        viewModel = guardianDetailViewModel,
                        linkId = detail.arguments?.getString(GUARDIAN_ID_ARG)?.toLongOrNull() ?: 0L,
                        onBack = { navController.popBackStack() },
                        onOpenStudent = { id -> navController.navigate("students/$id") { launchSingleTop = true } },
                    )
                } else {
                    status()
                }
            }
            composable(STUDENT_DETAIL_ROUTE) { detail ->
                // Disposed after the exit transition. A recreated activity or a newly opened student is still on this route.
                DisposableEffect(Unit) {
                    onDispose {
                        if (navController.currentDestination?.route != STUDENT_DETAIL_ROUTE) studentDetailViewModel.close()
                    }
                }
                if (signedIn && workspaceViewModel.state.ownerWorkspaceOrNull() != null) {
                    StudentDetailRoute(
                        viewModel = studentDetailViewModel,
                        studentId = detail.arguments?.getString(STUDENT_ID_ARG)?.toLongOrNull() ?: 0L,
                        onBack = { navController.popBackStack() },
                    )
                } else {
                    status()
                }
            }
            composable(TopDestination.ACCOUNT.route) {
                val workspace = workspaceViewModel.state.ownerWorkspaceOrNull()
                if (signedIn && workspace != null) {
                    AccountScreen(
                        workspaceName = workspace.name,
                        onSignOut = sessionViewModel::signOut,
                        extra = diagnosticsLink(navController),
                    )
                } else {
                    status()
                }
            }
            // Registered in debug builds only; release has an empty stand-in.
            diagnosticsDestination(
                session = sessionViewModel::diagnostics,
                workspace = { workspaceViewModel.state },
                onBack = { navController.popBackStack() },
            )
        }
    }
}
