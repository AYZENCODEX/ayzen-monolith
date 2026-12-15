package tech.ayzen.okass.core.workspace.batches

import tech.ayzen.okass.core.auth.SessionManager
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.AuthorizedGet
import tech.ayzen.okass.core.workspace.Fetched
import tech.ayzen.okass.core.workspace.UnreachableCause
import tech.ayzen.okass.core.workspace.WorkspaceResponses
import tech.ayzen.okass.core.workspace.WorkspaceResult

/**
 * Reads the batch list (`GET /api/coaching/dashboard/batches`, which the web list uses; `batches.view`), one batch
 * (`GET /api/coaching/batches/:id`, `batches.view`) and its roster (`GET /api/coaching/batches/:id/roster`,
 * `students.view`). Only an id is ever sent: the server derives the workspace from the signed-in user and answers 404
 * for a batch of another one. The list route ignores a `status` filter (the web sends one, the handler reads only `q`),
 * so none is sent and the app filters on each batch's own `status`. The answers are workspace data; nothing here logs or
 * stores them.
 */
class HttpBatchRepository(session: SessionManager, transport: ApiTransport) : BatchRepository {
    private val api = AuthorizedGet(session, transport)

    override fun list(): BatchResult<BatchList> =
        get(LIST_PATH) { body -> BatchParser.parseList(body)?.let(BatchMapper::toList) }

    override fun detail(batchId: Long): BatchResult<BatchDetail> {
        if (batchId <= 0) return BatchResult.NotFound
        return get(detailPath(batchId)) { body -> BatchParser.parseDetail(body)?.let(BatchMapper::toDetail) }
            .onlyFor(batchId) { it.id }
    }

    override fun roster(batchId: Long): BatchResult<BatchRoster> {
        if (batchId <= 0) return BatchResult.NotFound
        return get(rosterPath(batchId)) { body -> BatchParser.parseRoster(body)?.let(BatchMapper::toRoster) }
            .onlyFor(batchId) { it.batchId }
    }

    /** Never show one batch's record under another's id. */
    private fun <T> BatchResult<T>.onlyFor(batchId: Long, idOf: (T) -> Long): BatchResult<T> = when {
        this is BatchResult.Loaded && idOf(value) != batchId -> BatchResult.Unreachable(UnreachableCause.SERVER)
        else -> this
    }

    private fun <T> get(path: String, read: (String) -> T?): BatchResult<T> {
        val response = when (val fetched = api.fetch(path)) {
            is Fetched.Answer -> fetched.response
            is Fetched.Failed -> return failure(fetched.result)
        }
        val body = response.body
        return when {
            response.status == OK -> read(body)?.let { BatchResult.Loaded(it) } ?: BatchResult.Unreachable(UnreachableCause.SERVER)

            response.status == NOT_FOUND && WorkspaceResponses.needsSetup(body) -> BatchResult.NoWorkspace

            // Only the server's own JSON error means "no such batch"; any other 404 is a wrong address or an old server.
            response.status == NOT_FOUND && BatchParser.isNotFound(body) -> BatchResult.NotFound

            response.status == FORBIDDEN && WorkspaceResponses.errorCode(body) == CLIENT_NOT_ALLOWED -> BatchResult.AppNotAllowed

            response.status == FORBIDDEN -> BatchResult.Forbidden

            else -> BatchResult.Unreachable(UnreachableCause.SERVER)
        }
    }

    private fun failure(result: WorkspaceResult): BatchResult<Nothing> = when (result) {
        WorkspaceResult.SignedOut -> BatchResult.SignedOut
        is WorkspaceResult.Unreachable -> BatchResult.Unreachable(result.cause)
        else -> BatchResult.Unreachable(UnreachableCause.SERVER)
    }

    internal companion object {
        private const val CLIENT_NOT_ALLOWED = "CLIENT_NOT_ALLOWED"
        private const val OK = 200
        private const val FORBIDDEN = 403
        private const val NOT_FOUND = 404

        const val LIST_PATH = "/api/coaching/dashboard/batches"

        fun detailPath(batchId: Long) = "/api/coaching/batches/$batchId"

        fun rosterPath(batchId: Long) = "/api/coaching/batches/$batchId/roster"
    }
}
