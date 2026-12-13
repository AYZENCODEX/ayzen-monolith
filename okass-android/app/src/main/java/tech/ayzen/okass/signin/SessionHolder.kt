package tech.ayzen.okass.signin

import tech.ayzen.okass.core.auth.AuthTokens
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Where tokens from a completed sign-in wait. Memory only: nothing is written to disk, so a process restart
 * means signing in again. Part 3B replaces this with encrypted storage, restore and refresh.
 */
@Singleton
class SessionHolder @Inject constructor() {
    @Volatile
    var tokens: AuthTokens? = null
        private set

    fun onSignedIn(tokens: AuthTokens) {
        this.tokens = tokens
    }

    fun clear() {
        tokens = null
    }
}
