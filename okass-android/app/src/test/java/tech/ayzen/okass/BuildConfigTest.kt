package tech.ayzen.okass

import org.junit.Assert.assertTrue
import org.junit.Test

// Runs once per variant, so every environment's URL is checked.
class BuildConfigTest {
    @Test
    fun onlyDevMayUsePlainHttp() {
        val url = BuildConfig.API_BASE_URL
        assertTrue(url, url.startsWith("https://") || BuildConfig.ENVIRONMENT == "dev")
        assertTrue(url, !url.endsWith("/"))
    }
}
