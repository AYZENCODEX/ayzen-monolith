package tech.ayzen.okass.core.auth

/** The current time, injectable so expiry and cool-down rules can be tested without sleeping. */
fun interface AuthClock {
    fun nowMillis(): Long

    object System : AuthClock {
        override fun nowMillis(): Long = java.lang.System.currentTimeMillis()
    }
}
