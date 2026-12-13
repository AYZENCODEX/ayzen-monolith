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
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(project(":core:designsystem"))
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.navigation.compose)

    implementation(libs.hilt.android)
    ksp(libs.hilt.compiler)

    testImplementation(libs.junit)

    androidTestImplementation(platform(libs.compose.bom))
    androidTestImplementation(libs.compose.ui.test.junit4)
    androidTestImplementation(libs.androidx.test.junit)
    androidTestImplementation(libs.androidx.test.runner)
    debugImplementation(libs.compose.ui.test.manifest)
}
