buildscript {
    dependencies {
        // AGP has built-in Kotlin; this pins the Kotlin version it compiles with.
        classpath(libs.kotlin.gradle.plugin)
    }
}

plugins {
    alias(libs.plugins.android.application) apply false
    alias(libs.plugins.android.library) apply false
    alias(libs.plugins.kotlin.compose) apply false
    alias(libs.plugins.ksp) apply false
    alias(libs.plugins.hilt) apply false
    alias(libs.plugins.spotless)
}

// Formatting: `spotlessCheck` reports, `spotlessApply` fixes. Rules live in .editorconfig.
spotless {
    kotlin {
        target("**/*.kt")
        targetExclude("**/build/**")
        ktlint(libs.versions.ktlint.get())
    }
    kotlinGradle {
        target("**/*.gradle.kts")
        targetExclude("**/build/**")
        ktlint(libs.versions.ktlint.get())
    }
}

// Everything a change must pass, apart from the emulator test.
tasks.register("qualityCheck") {
    group = "verification"
    description = "Format check, Android lint and unit tests for all modules."
    dependsOn(
        "spotlessCheck",
        ":app:lint",
        ":app:test",
        ":core:auth:lint",
        ":core:auth:test",
        ":core:designsystem:lint",
        ":core:designsystem:test",
        ":core:workspace:lint",
        ":core:workspace:test",
    )
}
