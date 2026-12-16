plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
    alias(libs.plugins.hilt)
}

// Override with -Pokass.<name>=... or in ~/.gradle/gradle.properties. URLs are not secrets.
fun apiBaseUrl(property: String, default: String, httpsOnly: Boolean): String {
    val url = providers.gradleProperty(property).getOrElse(default).trimEnd('/')
    require(url.startsWith("https://") || (!httpsOnly && url.startsWith("http://"))) {
        "$property must be an ${if (httpsOnly) "https" else "http(s)"} URL"
    }
    return "\"$url\""
}

android {
    namespace = "tech.ayzen.okass"
    compileSdk {
        // Compose 1.13 requires API 37.1.
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        // PROVISIONAL until the owner confirms it.
        applicationId = "tech.ayzen.okass"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        // Public client registered on the AYZEN server. Not a secret: there is no client secret in this app.
        buildConfigField("String", "OIDC_CLIENT_ID", "\"okass-android\"")
    }

    buildFeatures {
        buildConfig = true
        compose = true
    }

    flavorDimensions += "environment"
    productFlavors {
        create("dev") {
            dimension = "environment"
            applicationIdSuffix = ".dev"
            versionNameSuffix = "-dev"
            // 10.0.2.2 is the build machine as seen from the Android emulator.
            buildConfigField(
                "String",
                "API_BASE_URL",
                apiBaseUrl("okass.devApiBaseUrl", "http://10.0.2.2:3000", httpsOnly = false),
            )
            buildConfigField("String", "ENVIRONMENT", "\"dev\"")
            // Run `adb reverse tcp:3000 tcp:3000` so the phone browser and the app reach the server as localhost.
            buildConfigField(
                "String",
                "OIDC_ISSUER_URL",
                apiBaseUrl("okass.devIssuerUrl", "http://localhost:3000", httpsOnly = false),
            )
            // The redirect scheme is the application ID, so each build only receives its own sign-in result.
            // PROVISIONAL until the owner registers this exact redirect URI for client `okass-android`.
            manifestPlaceholders["appAuthRedirectScheme"] = "tech.ayzen.okass.dev"
            buildConfigField("String", "OIDC_REDIRECT_URI", "\"tech.ayzen.okass.dev:/oauth2redirect\"")
        }
        create("staging") {
            dimension = "environment"
            applicationIdSuffix = ".staging"
            versionNameSuffix = "-staging"
            // No staging server exists yet; .invalid never resolves.
            buildConfigField(
                "String",
                "API_BASE_URL",
                apiBaseUrl("okass.stagingApiBaseUrl", "https://staging.invalid", httpsOnly = true),
            )
            buildConfigField("String", "ENVIRONMENT", "\"staging\"")
            buildConfigField(
                "String",
                "OIDC_ISSUER_URL",
                apiBaseUrl("okass.stagingIssuerUrl", "https://staging.invalid", httpsOnly = true),
            )
            // The redirect scheme is the application ID, so each build only receives its own sign-in result.
            // PROVISIONAL until the owner registers this exact redirect URI for client `okass-android`.
            manifestPlaceholders["appAuthRedirectScheme"] = "tech.ayzen.okass.staging"
            buildConfigField("String", "OIDC_REDIRECT_URI", "\"tech.ayzen.okass.staging:/oauth2redirect\"")
        }
        create("prod") {
            dimension = "environment"
            // PROVISIONAL: the server code's default API host, not yet confirmed by the owner.
            buildConfigField(
                "String",
                "API_BASE_URL",
                apiBaseUrl("okass.prodApiBaseUrl", "https://api.ayzen.tech", httpsOnly = true),
            )
            buildConfigField("String", "ENVIRONMENT", "\"prod\"")
            // PROVISIONAL: the owner confirms the production issuer (AYZEN_OIDC_ISSUER on the server).
            buildConfigField(
                "String",
                "OIDC_ISSUER_URL",
                apiBaseUrl("okass.prodIssuerUrl", "https://api.ayzen.tech", httpsOnly = true),
            )
            // The redirect scheme is the application ID, so each build only receives its own sign-in result.
            // PROVISIONAL until the owner registers this exact redirect URI for client `okass-android`.
            manifestPlaceholders["appAuthRedirectScheme"] = "tech.ayzen.okass"
            buildConfigField("String", "OIDC_REDIRECT_URI", "\"tech.ayzen.okass:/oauth2redirect\"")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":core:auth"))
    implementation(project(":core:designsystem"))
    implementation(project(":core:workspace"))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.navigation.compose)
    implementation(libs.androidx.lifecycle.viewmodel)

    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)

    testImplementation(libs.junit)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.junit)
    androidTestImplementation(libs.androidx.test.runner)
    debugImplementation(libs.compose.ui.test.manifest)
}
