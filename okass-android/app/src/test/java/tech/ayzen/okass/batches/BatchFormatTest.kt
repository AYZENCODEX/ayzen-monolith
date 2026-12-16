package tech.ayzen.okass.batches

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import tech.ayzen.okass.core.workspace.batches.BatchSummary

private fun timed(days: List<String>, start: String?, end: String?) =
    BatchSummary(1, "Sample", null, null, null, null, days, start, end, null, null, null, null, null, null)

class BatchFormatTest {
    @Test
    fun scheduleJoinsDaysAndTimes() {
        assertEquals("Sat/Mon 16:00–17:30", BatchFormat.schedule(timed(listOf("sat", "mon"), "16:00", "17:30")))
    }

    @Test
    fun scheduleShowsOnlyWhatWasSent() {
        assertEquals("Fri", BatchFormat.schedule(timed(listOf("fri"), null, null)))
        assertEquals("16:00–17:30", BatchFormat.schedule(timed(emptyList(), "16:00", "17:30")))
        // One end of a time range alone says nothing, so it is left out.
        assertEquals("Fri", BatchFormat.schedule(timed(listOf("fri"), "16:00", null)))
        assertNull(BatchFormat.schedule(timed(emptyList(), null, null)))
    }

    @Test
    fun nextClassReadsADateWithOrWithoutATime() {
        assertEquals("19 Dec", BatchFormat.nextClass("2026-12-19"))
        assertEquals("19 Dec", BatchFormat.nextClass("2026-12-19T10:00:00.000Z"))
    }

    @Test
    fun nextClassIsNullForMissingOrBadDates() {
        assertNull(BatchFormat.nextClass(null))
        assertNull(BatchFormat.nextClass(""))
        assertNull(BatchFormat.nextClass("soon"))
        assertNull(BatchFormat.nextClass("2026-13-40"))
    }
}
