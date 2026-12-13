package tech.ayzen.okass.navigation

import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import tech.ayzen.okass.R
import tech.ayzen.okass.home.HomeScreen
import tech.ayzen.okass.signin.SignInRoute
import tech.ayzen.okass.signin.SignInViewModel

/** Routes exist only for screens that are implemented. */
private const val SIGN_IN_ROUTE = "signin"
private const val HOME_ROUTE = "home"

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OkassApp(signInViewModel: SignInViewModel) {
    val navController = rememberNavController()
    Scaffold(
        modifier = Modifier.fillMaxSize(),
        topBar = { TopAppBar(title = { Text(stringResource(R.string.brand_name)) }) },
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = SIGN_IN_ROUTE,
            modifier = Modifier.padding(padding),
        ) {
            composable(SIGN_IN_ROUTE) {
                SignInRoute(
                    viewModel = signInViewModel,
                    onSignedIn = {
                        navController.navigate(HOME_ROUTE) { popUpTo(SIGN_IN_ROUTE) { inclusive = true } }
                    },
                )
            }
            composable(HOME_ROUTE) { HomeScreen() }
        }
    }
}
