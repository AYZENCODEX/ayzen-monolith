package tech.ayzen.okass.core.designsystem

import androidx.compose.material3.ColorScheme
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.pow

private fun channel(value: Float): Double {
    val v = value.toDouble()
    return if (v <= 0.03928) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
}

private fun luminance(c: Color) = 0.2126 * channel(c.red) + 0.7152 * channel(c.green) + 0.0722 * channel(c.blue)

/** WCAG contrast ratio, 1 to 21. */
private fun contrast(a: Color, b: Color): Double {
    val (hi, lo) = listOf(luminance(a), luminance(b)).sortedDescending()
    return (hi + 0.05) / (lo + 0.05)
}

class OkassThemeTest {
    @Test
    fun darkAndLightSchemesUseDifferentBackgrounds() {
        assertNotEquals(
            okassColorScheme(darkTheme = true).background,
            okassColorScheme(darkTheme = false).background,
        )
    }

    private fun textPairs(s: ColorScheme) = mapOf(
        "primary" to (s.primary to s.onPrimary),
        "primaryContainer" to (s.primaryContainer to s.onPrimaryContainer),
        "secondary" to (s.secondary to s.onSecondary),
        "secondaryContainer" to (s.secondaryContainer to s.onSecondaryContainer),
        "tertiary" to (s.tertiary to s.onTertiary),
        "tertiaryContainer" to (s.tertiaryContainer to s.onTertiaryContainer),
        "background" to (s.background to s.onBackground),
        "surface" to (s.surface to s.onSurface),
        "surfaceVariant" to (s.surfaceVariant to s.onSurfaceVariant),
        "error" to (s.error to s.onError),
        "errorContainer" to (s.errorContainer to s.onErrorContainer),
    )

    @Test
    fun textColoursMeetTheAccessibilityMinimumInBothThemes() {
        for (dark in listOf(false, true)) {
            for ((name, pair) in textPairs(okassColorScheme(dark))) {
                val ratio = contrast(pair.first, pair.second)
                assertTrue("$name (dark=$dark) is $ratio:1, needs 4.5:1", ratio >= 4.5)
            }
        }
    }

    /** The components draw these colours as text on these surfaces: cards, dialogs and plain screens. */
    @Test
    fun textOnTheSurfacesComponentsUseMeetsTheMinimumInBothThemes() {
        for (dark in listOf(false, true)) {
            val s = okassColorScheme(dark)
            val surfaces = mapOf(
                "background" to s.background,
                "surface" to s.surface,
                "card (surfaceContainerHighest)" to s.surfaceContainerHighest,
                "dialog (surfaceContainerHigh)" to s.surfaceContainerHigh,
            )
            val text = mapOf(
                "onSurface" to s.onSurface,
                "onSurfaceVariant" to s.onSurfaceVariant,
                "primary (text buttons)" to s.primary,
                "error (error titles)" to s.error,
            )
            for ((surfaceName, surface) in surfaces) {
                for ((textName, color) in text) {
                    val ratio = contrast(color, surface)
                    assertTrue("$textName on $surfaceName (dark=$dark) is $ratio:1, needs 4.5:1", ratio >= 4.5)
                }
            }
        }
    }

    @Test
    fun borderColoursAreVisibleAgainstTheBackground() {
        for (dark in listOf(false, true)) {
            val s = okassColorScheme(dark)
            val ratio = contrast(s.outline, s.background)
            assertTrue("outline (dark=$dark) is $ratio:1, needs 3:1", ratio >= 3.0)
        }
    }

    @Test
    fun spacingGrowsAndTheTouchTargetIsAtLeast48dp() {
        val s = OkassSpacing()
        val steps = listOf(s.xs, s.sm, s.md, s.lg, s.xl, s.xxl).map { it.value }
        assertEquals(steps.sorted(), steps)
        assertEquals(steps.distinct(), steps)
        assertTrue(OkassComponentTokens.minTouchTarget.value >= 48f)
        assertTrue(OkassComponentTokens.stateMaxWidth.value >= 320f)
    }

    @Test
    fun titlesAreHeavierThanBodyText() {
        assertEquals(FontWeight.SemiBold, OkassTypography.titleLarge.fontWeight)
        assertEquals(FontWeight.SemiBold, OkassTypography.titleMedium.fontWeight)
        assertEquals(FontWeight.SemiBold, OkassTypography.headlineSmall.fontWeight)
        assertNotEquals(OkassTypography.titleLarge.fontWeight, OkassTypography.bodyLarge.fontWeight)
    }
}
