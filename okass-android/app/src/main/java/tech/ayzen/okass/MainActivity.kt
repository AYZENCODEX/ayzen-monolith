package tech.ayzen.okass

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import dagger.hilt.android.AndroidEntryPoint
import tech.ayzen.okass.core.designsystem.OkassTheme
import tech.ayzen.okass.navigation.OkassApp

@AndroidEntryPoint
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            OkassTheme {
                OkassApp()
            }
        }
    }
}
