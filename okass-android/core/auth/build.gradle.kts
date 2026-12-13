plugins {
    alias(libs.plugins.android.library)
}

android {
    namespace = "tech.ayzen.okass.core.auth"
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        minSdk = 26
        // AppAuth's manifest needs a value for this placeholder. The app module sets the real one per flavor.
        manifestPlaceholders["appAuthRedirectScheme"] = "tech.ayzen.okass"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Only Intent and our own types are exposed, so consumers do not compile against AppAuth.
    implementation(libs.appauth)

    testImplementation(libs.junit)
}
