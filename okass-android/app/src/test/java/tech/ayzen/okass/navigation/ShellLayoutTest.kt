package tech.ayzen.okass.navigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ShellLayoutTest {
    @Test
    fun widthChoosesTheNavigation() {
        assertEquals(NavLayout.BOTTOM_BAR, navLayoutFor(320f))
        assertEquals(NavLayout.BOTTOM_BAR, navLayoutFor(599.9f))
        assertEquals(NavLayout.RAIL, navLayoutFor(600f))
        assertEquals(NavLayout.RAIL, navLayoutFor(839.9f))
        assertEquals(NavLayout.DRAWER, navLayoutFor(840f))
    }

    @Test
    fun onlyTabRoutesSelectATab() {
        assertEquals(TopDestination.HOME, TopDestination.fromRoute("home"))
        assertEquals(TopDestination.STUDENTS, TopDestination.fromRoute("students"))
        assertEquals(TopDestination.BATCHES, TopDestination.fromRoute("batches"))
        assertEquals(TopDestination.GUARDIANS, TopDestination.fromRoute("guardians"))
        assertEquals(TopDestination.ACCOUNT, TopDestination.fromRoute("account"))
        assertNull(TopDestination.fromRoute("signin"))
        assertNull(TopDestination.fromRoute("diagnostics"))
        assertNull(TopDestination.fromRoute(null))
    }
}
