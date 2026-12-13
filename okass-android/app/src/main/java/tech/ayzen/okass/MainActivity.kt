package tech.ayzen.okass

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import dagger.hilt.android.AndroidEntryPoint
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.navigation.OkassApp
import tech.ayzen.okass.signin.SignInViewModel

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    private val signInViewModel: SignInViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            OkassTheme {
                OkassApp(signInViewModel)
            }
        }
    }
}
