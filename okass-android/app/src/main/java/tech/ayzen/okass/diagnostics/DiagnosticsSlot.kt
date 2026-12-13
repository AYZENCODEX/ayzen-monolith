package tech.ayzen.okass.diagnostics

import androidx.compose.runtime.Composable

/** Content a build type may add to the home screen. Empty in release; see the `debug` source set for the real one. */
typealias HomeExtra = @Composable () -> Unit
