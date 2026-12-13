package tech.ayzen.okass.core.auth

import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

/**
 * The signed-in session: restore after a restart, hand out a usable access token, renew it, and end it.
 *
 * Rules that come from the AYZEN server (`POST /oidc/token`, `grant_type=refresh_token`):
 * - Every refresh **spends** the refresh token and issues a new one. The old one must never be sent again, because
 *   presenting a spent token is treated as theft and revokes every session of this user on this client. So the new
 *   session is stored before anything else uses it, a response without a new refresh token leaves the session with no
 *   refresh token (the spent one is dropped, not kept), and only one refresh ever runs at a time.
 * - Only `invalid_grant` ([RefreshResult.Rejected]) ends a session. A network or server problem keeps it, and a
 *   cool-down stops callers from hammering the server.
 *
 * Threading: [accessToken], [onAccessTokenRejected], [restore], [onSignedIn] and [signOut] do disk or network work
 * and must not run on the main thread. They are safe to call from any number of other threads at once.
 */
class SessionManager(
    private val store: SessionStore,
    private val refresher: TokenRefresher,
    private val revoker: TokenRevoker,
    private val clock: AuthClock,
    private val retryCooldownMillis: Long = DEFAULT_RETRY_COOLDOWN_MILLIS,
) {
    /** Guards the fields below. Held only for short in-memory work and local disk writes, never across the network. */
    private val lock = Any()

    /** Held for the whole of a refresh, so concurrent callers wait for one refresh instead of each starting their own. */
    private val refreshLock = ReentrantLock()

    private var tokens: AuthTokens? = null

    /** Bumped whenever the session is replaced or ended, so a refresh that finishes late can tell it is out of date. */
    private var epoch = 0L
    private var tokensObtainedAtMillis = 0L
    private var retryNotBeforeMillis = 0L
    private val pendingNotifications = ArrayList<SessionState>()
    private val listeners = CopyOnWriteArrayList<SessionListener>()

    @Volatile
    var state: SessionState = SessionState.NotRestored
        private set

    fun addListener(listener: SessionListener) {
        listeners.add(listener)
    }

    fun removeListener(listener: SessionListener) {
        listeners.remove(listener)
    }

    /**
     * Loads the saved session, once. No network: an expired access token is renewed on first use, not here, so the app
     * starts offline too. A saved session that cannot be read is removed.
     */
    fun restore(): SessionState = locked {
        if (state != SessionState.NotRestored) return@locked state
        when (val stored = store.load()) {
            StoredSession.None -> setSignedOut(SignedOutReason.NO_SESSION)

            StoredSession.Unreadable -> {
                clearStore()
                setSignedOut(SignedOutReason.STORAGE_UNREADABLE)
            }

            is StoredSession.Found -> {
                val found = stored.tokens
                if (found.refreshToken == null && found.isAccessTokenExpired(clock.nowMillis())) {
                    endSession(SignedOutReason.SESSION_EXPIRED)
                } else {
                    tokens = found
                    tokensObtainedAtMillis = 0L
                    epoch++
                    setState(SessionState.SignedIn)
                }
            }
        }
        state
    }

    /** Starts a session from a completed sign-in. Replaces any earlier one. The ID token is not kept: nothing here needs it. */
    fun onSignedIn(signedIn: AuthTokens) {
        val kept = AuthTokens(
            accessToken = signedIn.accessToken,
            refreshToken = signedIn.refreshToken,
            idToken = null,
            accessTokenExpiresAtMillis = signedIn.accessTokenExpiresAtMillis,
            scope = signedIn.scope,
        )
        locked {
            epoch++
            tokens = kept
            tokensObtainedAtMillis = clock.nowMillis()
            retryNotBeforeMillis = 0L
            persist(kept)
            setState(SessionState.SignedIn)
        }
    }

    /** In-memory only: no disk, no network, no token values. Safe on any thread. */
    fun diagnostics(): SessionDiagnostics = synchronized(lock) {
        val now = clock.nowMillis()
        val current = tokens
        SessionDiagnostics(
            state = state,
            hasAccessToken = current != null,
            hasRefreshToken = current?.refreshToken != null,
            accessTokenExpiresInMillis = current?.accessTokenExpiresAtMillis?.minus(now),
            scope = current?.scope,
            refreshCoolingDown = now < retryNotBeforeMillis,
        )
    }

    /** A token to send with a request now, renewing it first if it has run out. */
    fun accessToken(): TokenResult = obtain(rejected = null)

    /**
     * The server answered 401 to [rejected]. Returns a different token to retry with (once), or says the session is
     * over. A token that was only just issued and is already refused ends the session instead of refreshing again, so a
     * server that refuses everything cannot cause a refresh loop.
     */
    fun onAccessTokenRejected(rejected: String): TokenResult = obtain(rejected)

    /**
     * Signs out on this device immediately, then asks the server to revoke the tokens. The local sign-out never
     * depends on the network. Blocks for the server round trip.
     */
    fun signOut(): ServerRevocation {
        val old = locked {
            val current = tokens
            endSession(SignedOutReason.USER_SIGNED_OUT)
            current
        } ?: return ServerRevocation.NOT_NEEDED
        return revokeBestEffort(old)
    }

    private sealed interface Plan {
        class Done(val result: TokenResult) : Plan

        class Refresh(val refreshToken: String, val epoch: Long) : Plan
    }

    private fun obtain(rejected: String?): TokenResult = refreshLock.withLock {
        when (val plan = locked { decide(rejected) }) {
            is Plan.Done -> plan.result

            is Plan.Refresh -> {
                val outcome = try {
                    refresher.refresh(plan.refreshToken)
                } catch (_: Exception) {
                    RefreshResult.Unavailable
                }
                var orphan: String? = null
                val result = locked { applyRefresh(plan, outcome) { orphan = it } }
                orphan?.let { revoker.revokeQuietly(it, isRefreshToken = true) }
                result
            }
        }
    }

    private fun decide(rejected: String?): Plan {
        val current = tokens ?: return Plan.Done(TokenResult.SignedOut(signedOutReason()))
        val now = clock.nowMillis()
        if (rejected != null && current.accessToken == rejected) {
            if (now - tokensObtainedAtMillis < FRESH_TOKEN_WINDOW_MILLIS) {
                endSession(SignedOutReason.TOKEN_REJECTED)
                return Plan.Done(TokenResult.SignedOut(SignedOutReason.TOKEN_REJECTED))
            }
        } else if (!current.isAccessTokenExpired(now)) {
            return Plan.Done(TokenResult.Token(current.accessToken))
        }
        val refreshToken = current.refreshToken
        if (refreshToken == null) {
            val reason = if (rejected != null) SignedOutReason.TOKEN_REJECTED else SignedOutReason.SESSION_EXPIRED
            endSession(reason)
            return Plan.Done(TokenResult.SignedOut(reason))
        }
        if (now < retryNotBeforeMillis) return Plan.Done(TokenResult.Unavailable)
        return Plan.Refresh(refreshToken, epoch)
    }

    /** Applies a finished refresh. [onOrphan] receives a refresh token the server issued that nobody can use any more. */
    private fun applyRefresh(plan: Plan.Refresh, outcome: RefreshResult, onOrphan: (String) -> Unit): TokenResult {
        if (epoch != plan.epoch) {
            // Signed out or signed in again while the request was running: this answer belongs to a session that is gone.
            if (outcome is RefreshResult.Refreshed) outcome.tokens.refreshToken?.let(onOrphan)
            val current = tokens ?: return TokenResult.SignedOut(signedOutReason())
            return if (current.isAccessTokenExpired(clock.nowMillis())) TokenResult.Unavailable else TokenResult.Token(current.accessToken)
        }
        val now = clock.nowMillis()
        return when (outcome) {
            is RefreshResult.Refreshed -> {
                val fresh = outcome.tokens
                val renewed = AuthTokens(
                    accessToken = fresh.accessToken,
                    // The spent refresh token is deliberately not carried over when the server sent no new one.
                    refreshToken = fresh.refreshToken,
                    idToken = null,
                    accessTokenExpiresAtMillis = fresh.accessTokenExpiresAtMillis ?: (now + ASSUMED_LIFETIME_MILLIS),
                    scope = fresh.scope ?: tokens?.scope,
                )
                epoch++
                tokens = renewed
                tokensObtainedAtMillis = now
                retryNotBeforeMillis = 0L
                persist(renewed)
                TokenResult.Token(renewed.accessToken)
            }

            RefreshResult.Rejected -> {
                endSession(SignedOutReason.SESSION_REVOKED)
                TokenResult.SignedOut(SignedOutReason.SESSION_REVOKED)
            }

            RefreshResult.Unavailable -> {
                retryNotBeforeMillis = now + retryCooldownMillis
                TokenResult.Unavailable
            }
        }
    }

    private fun revokeBestEffort(old: AuthTokens): ServerRevocation {
        val refreshToken = old.refreshToken ?: return ServerRevocation.NOT_NEEDED
        val acknowledged = revoker.revokeQuietly(refreshToken, isRefreshToken = true)
        // The server is reachable, so also retire the access token that is still valid for up to an hour.
        if (acknowledged) revoker.revokeQuietly(old.accessToken, isRefreshToken = false)
        return if (acknowledged) ServerRevocation.REVOKED else ServerRevocation.FAILED
    }

    private fun TokenRevoker.revokeQuietly(token: String, isRefreshToken: Boolean): Boolean = try {
        revoke(token, isRefreshToken)
    } catch (_: Exception) {
        false
    }

    /** Writes the session. If that fails, nothing stale may stay on disk: the previous file holds a spent refresh token. */
    private fun persist(toStore: AuthTokens) {
        try {
            store.save(toStore)
        } catch (_: SessionStoreException) {
            clearStore()
        }
    }

    private fun clearStore() {
        try {
            store.clear()
        } catch (_: SessionStoreException) {
            // Nothing more can be done here; memory is cleared by the caller.
        }
    }

    private fun endSession(reason: SignedOutReason) {
        epoch++
        tokens = null
        clearStore()
        setSignedOut(reason)
    }

    private fun setSignedOut(reason: SignedOutReason) = setState(SessionState.SignedOut(reason))

    private fun signedOutReason(): SignedOutReason = (state as? SessionState.SignedOut)?.reason ?: SignedOutReason.NO_SESSION

    private fun setState(newState: SessionState) {
        if (state == newState) return
        state = newState
        pendingNotifications.add(newState)
    }

    /** Runs [block] under [lock], then tells listeners about any state changes it made, outside the lock. */
    private fun <T> locked(block: () -> T): T {
        val result: T
        val toPublish: List<SessionState>
        synchronized(lock) {
            result = block()
            toPublish = if (pendingNotifications.isEmpty()) emptyList() else ArrayList(pendingNotifications)
            pendingNotifications.clear()
        }
        for (published in toPublish) {
            for (listener in listeners) listener.onSessionStateChanged(published)
        }
        return result
    }

    companion object {
        /** After a failed refresh, wait this long before contacting the server again. */
        const val DEFAULT_RETRY_COOLDOWN_MILLIS: Long = 15_000

        /** A token refused this soon after it was issued is a server-side refusal, not an expiry. */
        const val FRESH_TOKEN_WINDOW_MILLIS: Long = 10_000

        /** Used when a refresh answer carries no expiry, so the token is neither trusted forever nor refreshed on every call. */
        const val ASSUMED_LIFETIME_MILLIS: Long = 5 * 60_000
    }
}
