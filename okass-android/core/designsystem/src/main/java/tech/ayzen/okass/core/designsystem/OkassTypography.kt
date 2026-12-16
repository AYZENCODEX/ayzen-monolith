package tech.ayzen.okass.core.designsystem

import androidx.compose.material3.Typography
import androidx.compose.ui.text.font.FontWeight

/** Material 3 scale with heavier titles so cards and sections read at a glance. The system font is used: no font download. */
internal val OkassTypography: Typography = Typography().let { base ->
    base.copy(
        headlineSmall = base.headlineSmall.copy(fontWeight = FontWeight.SemiBold),
        titleLarge = base.titleLarge.copy(fontWeight = FontWeight.SemiBold),
        titleMedium = base.titleMedium.copy(fontWeight = FontWeight.SemiBold),
        labelLarge = base.labelLarge.copy(fontWeight = FontWeight.Medium),
    )
}
