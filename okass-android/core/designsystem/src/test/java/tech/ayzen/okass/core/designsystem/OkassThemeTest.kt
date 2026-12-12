package tech.ayzen.okass.core.designsystem

import org.junit.Assert.assertNotEquals
import org.junit.Test

class OkassThemeTest {
    @Test
    fun darkAndLightSchemesUseDifferentBackgrounds() {
        assertNotEquals(
            okassColorScheme(darkTheme = true).background,
            okassColorScheme(darkTheme = false).background,
        )
    }
}
