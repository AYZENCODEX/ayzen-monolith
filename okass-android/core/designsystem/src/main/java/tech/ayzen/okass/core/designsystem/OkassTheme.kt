package tech.ayzen.okass.core.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color

// Brand colours of the OKASS web console (artifacts/ayzen/src/styles/okas.css).
private val Ink = Color(0xFF0C1B16)
private val Forest = Color(0xFF14513F)
private val Emerald = Color(0xFF2E8B6B)

// Emerald is 4.2:1 against white, below the 4.5:1 text minimum, so light-theme secondary uses this deeper shade.
private val EmeraldDeep = Color(0xFF277D5F)
private val Mint = Color(0xFFE3F0E9)
private val Sand = Color(0xFFB98A56)
private val Cream = Color(0xFFF7F5EF)

private val LightColors = lightColorScheme(
    primary = Forest,
    onPrimary = Color.White,
    primaryContainer = Mint,
    onPrimaryContainer = Ink,
    secondary = EmeraldDeep,
    onSecondary = Color.White,
    secondaryContainer = Mint,
    onSecondaryContainer = Ink,
    tertiary = Sand,
    onTertiary = Ink,
    // Used by the offline banner. Set explicitly: the Material default is a purple that is not in the brand.
    tertiaryContainer = Color(0xFFF4E8D8),
    onTertiaryContainer = Ink,
    background = Cream,
    onBackground = Ink,
    surface = Color.White,
    onSurface = Ink,
    surfaceVariant = Color(0xFFF3F1EA),
    onSurfaceVariant = Color(0xFF46554F),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color(0xFFFBFAF6),
    surfaceContainer = Color(0xFFFBFAF6),
    surfaceContainerHigh = Color(0xFFF3F1EA),
    surfaceContainerHighest = Color(0xFFF3F1EA),
    outline = Color(0xFF7B877F),
    outlineVariant = Color(0xFFE2DFD4),
    error = Color(0xFFB4483C),
    onError = Color.White,
    errorContainer = Color(0xFFF8E9E6),
    onErrorContainer = Ink,
)

// The web console has no dark palette; this one is derived from the brand colours.
private val DarkColors = darkColorScheme(
    primary = Color(0xFF7FCBAA),
    onPrimary = Ink,
    primaryContainer = Forest,
    onPrimaryContainer = Mint,
    secondary = Color(0xFF7FCBAA),
    onSecondary = Ink,
    secondaryContainer = Forest,
    onSecondaryContainer = Mint,
    tertiary = Color(0xFFD9B184),
    onTertiary = Ink,
    tertiaryContainer = Color(0xFF4A3A26),
    onTertiaryContainer = Color(0xFFF4E8D8),
    background = Ink,
    onBackground = Cream,
    surface = Color(0xFF12231D),
    onSurface = Cream,
    surfaceVariant = Color(0xFF22322C),
    onSurfaceVariant = Color(0xFFC3CDC7),
    surfaceContainerLowest = Ink,
    surfaceContainerLow = Color(0xFF12231D),
    surfaceContainer = Color(0xFF162923),
    surfaceContainerHigh = Color(0xFF1C302A),
    surfaceContainerHighest = Color(0xFF22322C),
    outline = Color(0xFF8A968F),
    outlineVariant = Color(0xFF2F423A),
    error = Color(0xFFF2A59B),
    onError = Ink,
    errorContainer = Color(0xFF6E2A22),
    onErrorContainer = Color(0xFFF8E9E6),
)

internal fun okassColorScheme(darkTheme: Boolean): ColorScheme = if (darkTheme) DarkColors else LightColors

@Composable
fun OkassTheme(darkTheme: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    CompositionLocalProvider(LocalOkassSpacing provides OkassSpacing()) {
        MaterialTheme(
            colorScheme = okassColorScheme(darkTheme),
            typography = OkassTypography,
            shapes = OkassShapes,
            content = content,
        )
    }
}
