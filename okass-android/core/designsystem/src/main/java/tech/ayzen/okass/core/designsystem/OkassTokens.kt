package tech.ayzen.okass.core.designsystem

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

/** One spacing scale for every screen, so gaps are chosen from a list instead of typed in as numbers. */
@Immutable
data class OkassSpacing(
    val xs: Dp = 4.dp,
    val sm: Dp = 8.dp,
    val md: Dp = 12.dp,
    val lg: Dp = 16.dp,
    val xl: Dp = 24.dp,
    val xxl: Dp = 32.dp,
    /** Space between the screen edge and content. */
    val screenPadding: Dp = 16.dp,
)

internal val LocalOkassSpacing = staticCompositionLocalOf { OkassSpacing() }

/** Sizes shared by components. */
object OkassComponentTokens {
    /** Smallest tap target Android accessibility guidance allows. */
    val minTouchTarget: Dp = 48.dp

    /** Status messages stay readable on tablets instead of stretching across the screen. */
    val stateMaxWidth: Dp = 360.dp

    val progressSize: Dp = 32.dp
    val progressStroke: Dp = 3.dp
}

object OkassDesign {
    val spacing: OkassSpacing
        @Composable
        @ReadOnlyComposable
        get() = LocalOkassSpacing.current
}
