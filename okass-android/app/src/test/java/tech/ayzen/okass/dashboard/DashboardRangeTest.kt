package tech.ayzen.okass.dashboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.workspace.summary.SummaryRepository

class DashboardRangeTest {
    @Test
    fun everyOptionIsInsideWhatTheServerAccepts() {
        for (option in DashboardRange.entries) {
            assertTrue("$option", option.days in SummaryRepository.MIN_DAYS..SummaryRepository.MAX_DAYS)
        }
    }

    @Test
    fun theDefaultIsTheServerDefaultAndOptionsGrow() {
        assertEquals(SummaryRepository.DEFAULT_DAYS, DashboardRange.DEFAULT.days)
        val days = DashboardRange.entries.map { it.days }
        assertEquals(days.sorted().distinct(), days)
    }
}
