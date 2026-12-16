package tech.ayzen.okass.dashboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.workspace.summary.DayPoint
import java.time.LocalDate

private fun day(n: Int) = LocalDate.of(2026, 12, n)

class TrendMathTest {
    @Test
    fun barsScaleToTheHighestValueAndAGapStaysAGap() {
        assertEquals(listOf(0.5f, null, 1f, 0f), TrendMath.barFractions(listOf(50L, null, 100L, 0L)))
    }

    @Test
    fun aFixedMaximumScalesPercentagesAgainstOneHundred() {
        assertEquals(listOf(0.25f, 1f), TrendMath.barFractions(listOf(25L, 100L), fixedMax = 100L))
    }

    @Test
    fun aValueAboveTheFixedMaximumIsCappedNotOverflowed() {
        assertEquals(listOf(1f), TrendMath.barFractions(listOf(250L), fixedMax = 100L))
    }

    @Test
    fun nothingToScaleGivesNoBarsAndAllZerosGiveFlatBars() {
        assertEquals(listOf(null, null), TrendMath.barFractions(listOf(null, null)))
        assertEquals(emptyList<Float?>(), TrendMath.barFractions(emptyList()))
        assertEquals(listOf(0f, 0f), TrendMath.barFractions(listOf(0L, 0L)))
    }

    @Test
    fun theHighestDayIsFoundAndTheEarliestWinsATie() {
        val points = listOf(
            DayPoint(day(1), 100, null),
            DayPoint(day(2), null, null),
            DayPoint(day(3), 900, null),
            DayPoint(day(4), 900, null),
        )
        assertEquals(Peak(day(3), 900), TrendMath.peak(points) { it.collected })
    }

    @Test
    fun noFiguresMeansNoPeak() {
        assertNull(TrendMath.peak(emptyList()) { it.collected })
        assertNull(TrendMath.peak(listOf(DayPoint(day(1), null, null))) { it.collected })
    }

    @Test
    fun collectionsNeedAPositiveAmountButAttendanceNeedsOnlyAFigure() {
        val none = listOf(DayPoint(day(1), 0, null), DayPoint(day(2), null, null))
        assertFalse(TrendMath.hasCollections(none))
        assertFalse(TrendMath.hasAttendance(none))
        assertTrue(TrendMath.hasCollections(listOf(DayPoint(day(1), 1, null))))
        // 0% is a real attendance figure: a class was held and nobody came.
        assertTrue(TrendMath.hasAttendance(listOf(DayPoint(day(1), null, 0))))
        assertFalse(TrendMath.hasCollections(emptyList()))
    }
}
