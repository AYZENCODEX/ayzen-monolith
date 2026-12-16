package tech.ayzen.okass.core.designsystem

import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertTrue

// Compose's test library has no "at least" check for the touch area, which can be larger than what is drawn.

fun SemanticsNodeInteraction.assertTouchHeightIsAtLeast(min: Dp): SemanticsNodeInteraction = assertTouch("height", min) {
    it.touchBoundsInRoot.height
}

fun SemanticsNodeInteraction.assertTouchWidthIsAtLeast(min: Dp): SemanticsNodeInteraction = assertTouch("width", min) {
    it.touchBoundsInRoot.width
}

private fun SemanticsNodeInteraction.assertTouch(side: String, min: Dp, pixels: (SemanticsNode) -> Float): SemanticsNodeInteraction {
    val node = fetchSemanticsNode()
    val actual = with(node.layoutInfo.density) { pixels(node).toDp() }
    // Half a dp of slack for pixel rounding.
    assertTrue("touch $side is $actual, expected at least $min", actual >= min - 0.5.dp)
    return this
}
