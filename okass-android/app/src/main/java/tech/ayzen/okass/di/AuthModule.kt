package tech.ayzen.okass.di

import android.content.Context
import android.os.Handler
import android.os.Looper
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import tech.ayzen.okass.BuildConfig
import tech.ayzen.okass.core.auth.AesGcmSecretBox
import tech.ayzen.okass.core.auth.AndroidKeystoreKey
import tech.ayzen.okass.core.auth.AppAuthSignInGateway
import tech.ayzen.okass.core.auth.AppAuthTokenService
import tech.ayzen.okass.core.auth.AuthClock
import tech.ayzen.okass.core.auth.AuthConfig
import tech.ayzen.okass.core.auth.FileSessionStore
import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.auth.SessionStore
import tech.ayzen.okass.core.auth.SignInGateway
import tech.ayzen.okass.session.SessionExecutors
import java.io.File
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AuthModule {
    /** Not backed up (`allowBackup=false`), and the key never leaves the Android Keystore. */
    private const val SESSION_FILE_NAME = "okass-session.v1"
    private const val SESSION_KEY_ALIAS = "tech.ayzen.okass.session.v1"
    private const val SESSION_PURPOSE = "tech.ayzen.okass.session.v1"

    @Provides
    @Singleton
    fun provideAuthConfig(): AuthConfig = AuthConfig(
        issuerUrl = BuildConfig.OIDC_ISSUER_URL,
        clientId = BuildConfig.OIDC_CLIENT_ID,
        redirectUri = BuildConfig.OIDC_REDIRECT_URI,
        scopes = listOf("openid", "profile", "email"),
        devMode = BuildConfig.ENVIRONMENT == "dev",
    )

    @Provides
    @Singleton
    fun provideSignInGateway(@ApplicationContext context: Context, config: AuthConfig): SignInGateway =
        AppAuthSignInGateway(context, config)

    @Provides
    @Singleton
    fun provideAuthClock(): AuthClock = AuthClock.System

    @Provides
    @Singleton
    fun provideSessionStore(@ApplicationContext context: Context): SessionStore = FileSessionStore(
        file = File(context.filesDir, SESSION_FILE_NAME),
        box = AesGcmSecretBox(AndroidKeystoreKey(SESSION_KEY_ALIAS)::get, SESSION_PURPOSE.toByteArray(Charsets.UTF_8)),
    )

    @Provides
    @Singleton
    fun provideTokenService(@ApplicationContext context: Context, config: AuthConfig): AppAuthTokenService =
        AppAuthTokenService(context, config)

    @Provides
    @Singleton
    fun provideSessionManager(store: SessionStore, tokenService: AppAuthTokenService, clock: AuthClock): SessionManager =
        SessionManager(store, refresher = tokenService, revoker = tokenService, clock = clock)

    @Provides
    @Singleton
    fun provideSessionExecutors(): SessionExecutors {
        val mainHandler = Handler(Looper.getMainLooper())
        return SessionExecutors(
            io = Executors.newSingleThreadExecutor { runnable -> Thread(runnable, "okass-session").apply { isDaemon = true } },
            main = Executor { mainHandler.post(it) },
        )
    }
}
