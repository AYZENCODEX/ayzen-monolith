# OKASS Owner Android — build guide

The app lives in `okass-android/`. It builds on its own and does not touch the monolith's pnpm build.

## What you need

| Tool | Version |
|---|---|
| JDK | 17 or newer (CI uses 21) |
| Android SDK platform | `platforms;android-37.1` |
| Android SDK build tools | `build-tools;36.0.0` |
| `platform-tools` (adb) | to install on a phone or emulator |

Gradle 9.8.2 is downloaded by the wrapper. Android Studio is optional; if you use it, pick a version that supports Android Gradle Plugin 9.5.

## Set up once

Install the SDK packages (Android Studio's SDK Manager, or the command line tools):

```bash
sdkmanager "platforms;android-37.1" "build-tools;36.0.0" "platform-tools"
```

Tell Gradle where the SDK is: set `ANDROID_HOME`, or create `okass-android/local.properties` (ignored by Git):

```properties
sdk.dir=/path/to/Android/Sdk
```

## Commands

Run these inside `okass-android/`. On Windows use `gradlew.bat`.

| Task | Command |
|---|---|
| Everything a change must pass | `./gradlew qualityCheck` |
| Fix formatting | `./gradlew spotlessApply` |
| Check formatting only | `./gradlew spotlessCheck` |
| Android lint | `./gradlew lint` |
| Unit tests | `./gradlew test` |
| Build debug APKs (all environments) | `./gradlew assembleDebug` |
| Install the dev build on a connected device | `./gradlew installDevDebug` |
| Launch test on a connected device or emulator | `./gradlew connectedDevDebugAndroidTest` |

Dev APK: `app/build/outputs/apk/dev/debug/app-dev-debug.apk`. Lint reports: `app/build/reports/` and `core/designsystem/build/reports/`.

## Environments

| Flavor | Application ID | API base URL | Override property |
|---|---|---|---|
| `dev` | `tech.ayzen.okass.dev` | `http://10.0.2.2:3000` | `okass.devApiBaseUrl` |
| `staging` | `tech.ayzen.okass.staging` | `https://staging.invalid` (no server yet) | `okass.stagingApiBaseUrl` |
| `prod` | `tech.ayzen.okass` | `https://api.ayzen.tech` (unconfirmed) | `okass.prodApiBaseUrl` |

```bash
./gradlew installDevDebug -Pokass.devApiBaseUrl=http://10.0.2.2:5000
```

- `10.0.2.2` is your computer as seen from the emulator. Plain HTTP is allowed in `dev` builds for `10.0.2.2` and `localhost` only. On a real phone over USB, run `adb reverse tcp:3000 tcp:3000` and use `http://localhost:3000`.
- staging and prod accept `https` URLs only.
- Never put secrets in these properties or anywhere else in the app: an APK can be unpacked.

## Sign-in settings

Each build has an OIDC issuer URL and a redirect URI. Neither is a secret. Setup on the server is in `docs/OKASS_ANDROID_OIDC_SETUP.md`.

| Flavor | Issuer URL (default) | Override property | Redirect URI |
|---|---|---|---|
| `dev` | `http://localhost:3000` | `okass.devIssuerUrl` | `tech.ayzen.okass.dev:/oauth2redirect` |
| `staging` | `https://staging.invalid` (no server yet) | `okass.stagingIssuerUrl` | `tech.ayzen.okass.staging:/oauth2redirect` |
| `prod` | `https://api.ayzen.tech` (unconfirmed) | `okass.prodIssuerUrl` | `tech.ayzen.okass:/oauth2redirect` |

The client id is `okass-android`. For dev builds run `adb reverse tcp:3000 tcp:3000` so the app and the phone browser reach the server as `localhost`.

## CI

`.github/workflows/okass-android.yml` runs `qualityCheck` and `assembleDebug`, uploads the dev debug APK (artifact `okass-dev-debug-apk`, kept 14 days), then installs and tests the dev build on an API 35 emulator.

Debug APKs are signed with a key generated on the machine that built them. To replace a build from another machine, uninstall the old one first.

## Release builds

No release signing is configured. Signing keys and `keystore.properties` must never be committed (see Part 14D of the roadmap).
