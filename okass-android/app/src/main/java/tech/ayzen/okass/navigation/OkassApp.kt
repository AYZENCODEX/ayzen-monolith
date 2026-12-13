package tech.ayzen.okass.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import tech.ayzen.okass.R
import tech.ayzen.okass.core.auth.SessionState
import tech.ayzen.okass.diagnostics.diagnosticsDestination
import tech.ayzen.okass.diagnostics.diagnosticsLink
import tech.ayzen.okass.home.HomeScreen
import tech.ayzen.okass.session.SessionViewModel
import tech.ayzen.okass.signin.SignInRoute
import tech.ayzen.okass.signin.SignInViewModel
import tech.ayzen.okass.signin.signedOutNotice
import tech.ayzen.okass.workspace.WorkspaceViewModel

/** Routes exist only for screens that are implemented. */
private const val SIGN_IN_ROUTE = "signin"
private const val HOME_ROUTE = "home"

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OkassApp(signInViewModel: SignInViewModel, sessionViewModel: SessionViewModel, workspaceViewModel: WorkspaceViewModel) {
    val session = sessionViewModel.state
    Scaffold(
        modifier = Modifier.fillMaxSize(),
        topBar = { TopAppBar(title = { Text(stringResource(R.string.brand_name)) }) },
    ) { padding ->
        if (session == SessionState.NotRestored) {
            // Reading the saved session takes a moment; do not flash the sign-in screen at someone who is signed in.
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
        } else {
            AppNavigation(session, signInViewModel, workspaceViewModel, sessionViewModel, Modifier.padding(padding))
        }
    }
}

/** The session decides the screen: signing in, signing out, expiry and revocation all arrive here as a state change. */
@Composable
private fun AppNavigation(
    session: SessionState,
    signInViewModel: SignInViewModel,
    workspaceViewModel: WorkspaceViewModel,
    sessionViewModel: SessionViewModel,
    modifier: Modifier,
) {
    val navController = rememberNavController()
    val signedIn = session == SessionState.SignedIn
    val startRoute = remember { if (signedIn) HOME_ROUTE else SIGN_IN_ROUTE }
    LaunchedEffect(signedIn) {
        val current = navController.currentDestination?.route
        if (signedIn && current == SIGN_IN_ROUTE) {
            navController.navigate(HOME_ROUTE) { popUpTo(SIGN_IN_ROUTE) { inclusive = true } }
        } else if (!signedIn && current != null && current != SIGN_IN_ROUTE) {
            // Any signed-in screen, including the debug diagnostics, leaves the back stack when the session ends.
            signInViewModel.onSessionEnded()
            navController.navigate(SIGN_IN_ROUTE) { popUpTo(0) { inclusive = true } }
        }
    }
    NavHost(navController = navController, startDestination = startRoute, modifier = modifier) {
        composable(SIGN_IN_ROUTE) {
            val notice = (session as? SessionState.SignedOut)?.let { signedOutNotice(it.reason) }
            SignInRoute(viewModel = signInViewModel, notice = notice)
        }
        composable(HOME_ROUTE) {
            LaunchedEffect(signedIn) { if (signedIn) workspaceViewModel.start() }
            HomeScreen(
                state = workspaceViewModel.state,
                onReload = workspaceViewModel::reload,
                onSignOut = sessionViewModel::signOut,
                extra = diagnosticsLink(navController),
            )
        }
        // Registered in debug builds only; release has an empty stand-in.
        diagnosticsDestination(
            session = sessionViewModel::diagnostics,
            workspace = { workspaceViewModel.state },
            onBack = { navController.popBackStack() },
        )
    }
}
