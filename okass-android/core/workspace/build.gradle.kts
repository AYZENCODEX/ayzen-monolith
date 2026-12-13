plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "tech.ayzen.okass.core.workspace"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        minSdk = 26
        // :core:auth brings AppAuth's manifest, which needs this placeholder. The app module sets the real one.
        manifestPlaceholders["appAuthRedirectScheme"] = "tech.ayzen.okass"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":core:auth"))
    // Only the JSON tree parser is used, so no serialization compiler plugin is needed.
    implementation(libs.kotlinx.serialization.json)

    testImplementation(libs.junit)
}
