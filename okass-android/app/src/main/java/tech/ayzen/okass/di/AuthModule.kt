package tech.ayzen.okass.di

import android.content.Context
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import tech.ayzen.okass.BuildConfig
import tech.ayzen.okass.core.auth.AppAuthSignInGateway
import tech.ayzen.okass.core.auth.AuthConfig
import tech.ayzen.okass.core.auth.SignInGateway
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AuthModule {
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
}
