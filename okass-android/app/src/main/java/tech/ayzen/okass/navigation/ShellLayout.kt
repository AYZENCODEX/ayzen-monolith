package tech.ayzen.okass.navigation

/** How the owner shell shows its destinations. */
enum class NavLayout { BOTTOM_BAR, RAIL, DRAWER }

private const val RAIL_MIN_WIDTH_DP = 600f
private const val DRAWER_MIN_WIDTH_DP = 840f

/** The Material window width classes: compact, medium and expanded. */
fun navLayoutFor(widthDp: Float): NavLayout = when {
    widthDp >= DRAWER_MIN_WIDTH_DP -> NavLayout.DRAWER
    widthDp >= RAIL_MIN_WIDTH_DP -> NavLayout.RAIL
    else -> NavLayout.BOTTOM_BAR
}

/** Top-level destinations of the owner shell. Add one only together with its real screen. The first is the root. */
enum class TopDestination(val route: String) {
    HOME("home"),
    STUDENTS("students"),
    BATCHES("batches"),
    GUARDIANS("guardians"),
    ACCOUNT("account"),
    ;

    companion object {
        fun fromRoute(route: String?): TopDestination? = entries.firstOrNull { it.route == route }
    }
}
