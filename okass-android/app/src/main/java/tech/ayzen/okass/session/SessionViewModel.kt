package tech.ayzen.okass.session

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import dagger.hilt.android.lifecycle.HiltViewModel
import tech.ayzen.okass.core.auth.SessionState
import javax.inject.Inject

/** What the app shell shows: loading, sign-in or the signed-in screens. Holds no token. */
@HiltViewModel
class SessionViewModel @Inject constructor(private val holder: SessionHolder) : ViewModel() {
    var state: SessionState by mutableStateOf(holder.state)
        private set

    private val observer: (SessionState) -> Unit = { state = it }

    init {
        holder.observe(observer)
        holder.restore()
        state = holder.state
    }

    fun signOut() = holder.signOut()

    fun diagnostics() = holder.diagnostics()

    override fun onCleared() {
        holder.stopObserving(observer)
    }
}
