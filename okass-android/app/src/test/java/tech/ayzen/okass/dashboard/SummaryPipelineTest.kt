package tech.ayzen.okass.dashboard

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import tech.ayzen.okass.core.auth.AuthTokens
import tech.ayzen.okass.core.workspace.ApiResponse
import tech.ayzen.okass.core.workspace.ApiTransport
import tech.ayzen.okass.core.workspace.summary.ConsoleSummary
import tech.ayzen.okass.core.workspace.summary.HttpSummaryRepository
import tech.ayzen.okass.session.InMemorySessionStore
import tech.ayzen.okass.session.QueuedExecutor
import tech.ayzen.okass.session.directExecutor
import tech.ayzen.okass.session.testHolder
import tech.ayzen.okass.session.testManager
import tech.ayzen.okass.workspace.WorkspaceExecutors
import java.io.IOException

/**
 * The same path the app takes, with only the network replaced: server JSON, then `HttpSummaryRepository` (parser, mapper,
 * role check), then `SummaryViewModel`, then the text the screen shows. The JSON has the shape of the response built in
 * `coaching-console.ts`, including what the server sends for a new workspace. Sample figures, test only.
 */
private const val TAKA = "৳"

/** What the server sends when nothing exists yet: SQL counts and sums come back as 0, averages and percentages as null. */
private val NEW_WORKSPACE = """
    {
      "workspace": {"name": "Alpha Coaching", "role": "owner", "planKey": "go"},
      "counts": {"students": 0, "activeBatches": 0, "newStudentsThisMonth": 0},
      "money": {
        "openInvoices": 0, "duesTotal": 0, "overdueCount": 0,
        "collectedThisMonth": 0, "pendingClaims": 0, "pendingClaimsAmount": 0
      },
      "attendance": {"marked": 0, "present": 0, "late": 0, "absent": 0, "presentPct": null},
      "messages": {"queued": 0, "failed": 0, "sentLast7Days": 0, "skipped": 0},
      "tests": {"thisMonth": 0, "averagePct": null},
      "series": [
        {"day": "2026-12-12", "collected": 0, "attendancePct": null},
        {"day": "2026-12-13", "collected": 0, "attendancePct": null}
      ],
      "absences": []
    }
""".trimIndent()

private val BUSY_WORKSPACE = """
    {
      "workspace": {"name": "Alpha Coaching", "role": "owner", "planKey": "go"},
      "counts": {"students": 142, "activeBatches": 6, "newStudentsThisMonth": 9},
      "money": {
        "openInvoices": 31, "duesTotal": 248500, "overdueCount": 12,
        "collectedThisMonth": 1205000, "pendingClaims": 4, "pendingClaimsAmount": 16000
      },
      "attendance": {"marked": 98, "present": 83, "late": 6, "absent": 9, "presentPct": 91},
      "messages": {"queued": 3, "failed": 1, "sentLast7Days": 240, "skipped": 7},
      "tests": {"thisMonth": 4, "averagePct": 68},
      "series": [
        {"day": "2026-12-11", "collected": 0, "attendancePct": null},
        {"day": "2026-12-12", "collected": 3500, "attendancePct": 90},
        {"day": "2026-12-13", "collected": 9000, "attendancePct": 80}
      ],
      "absences": [{"id": 9, "name": "Sample Student", "nickname": null, "absences": 3, "marked": 8}]
    }
""".trimIndent()

private class ScriptedTransport : ApiTransport {
    private val answers = ArrayDeque<() -> ApiResponse>()
    val sent = ArrayList<Pair<String, String>>()

    fun answer(status: Int, body: String) = apply { answers.addLast { ApiResponse(status, body) } }

    fun offline() = apply { answers.addLast { throw IOException("offline") } }

    override fun get(path: String, accessToken: String): ApiResponse {
        sent.add(path to accessToken)
        return answers.removeFirst().invoke()
    }
}

class SummaryPipelineTest {
    private val transport = ScriptedTransport()
    private val manager = testManager(InMemorySessionStore())
    private val holder = testHolder(manager).apply { onSignedIn(AuthTokens("ACCESS-1", "R1", null, 5_000_000L, "openid")) {} }
    private val io = QueuedExecutor()
    private val viewModel = SummaryViewModel(HttpSummaryRepository(manager, transport), holder, WorkspaceExecutors(io, directExecutor))

    private fun open(): ConsoleSummary {
        viewModel.start()
        io.runAll()
        return (viewModel.state as SummaryUiState.Loaded).summary
    }

    private fun unavailable() = (viewModel.state as SummaryUiState.Unavailable).problem

    @Test
    fun aBusyWorkspaceReachesTheScreenInTheTextTheOwnerReads() {
        transport.answer(200, BUSY_WORKSPACE)
        val s = open()
        assertEquals("142", DashboardFormat.count(s.counts.students))
        assertEquals("$TAKA" + "2,48,500", DashboardFormat.taka(s.money.duesTotal))
        assertEquals("2,48,500 taka", DashboardFormat.takaSpoken(s.money.duesTotal))
        assertEquals("$TAKA" + "12,05,000", DashboardFormat.taka(s.money.collectedThisMonth))
        assertEquals("91%", DashboardFormat.percent(s.attendance.presentPercent))
        assertEquals("68%", DashboardFormat.percent(s.tests.averagePercent))
        assertEquals(listOf("Sample Student"), s.absences.map { it.name })
        // The trend carries only the days the server sent, and the highest one is picked, not calculated.
        assertEquals(3, s.series.size)
        assertEquals("13 Dec", DashboardFormat.shortDate(TrendMath.peak(s.series) { it.collected }!!.day))
        assertTrue(TrendMath.hasCollections(s.series) && TrendMath.hasAttendance(s.series))
    }

    @Test
    fun aNewWorkspaceShowsRealZerosForCountsButNoInventedAttendanceOrTrend() {
        transport.answer(200, NEW_WORKSPACE)
        val s = open()
        // The server really said 0 students and 0 taka, so those stay 0.
        assertEquals("0", DashboardFormat.count(s.counts.students))
        assertEquals("$TAKA" + "0", DashboardFormat.taka(s.money.collectedThisMonth))
        // "marked 0, present 0" means nothing was recorded, not that nobody came: no row of zeros.
        assertNull(s.attendance.marked)
        assertNull(s.attendance.present)
        assertNull(DashboardFormat.percent(s.attendance.presentPercent))
        assertNull(DashboardFormat.percent(s.tests.averagePercent))
        // Two days of zero collections and no attendance figure give no chart, so the screen shows "No trend yet".
        assertFalse(TrendMath.hasCollections(s.series))
        assertFalse(TrendMath.hasAttendance(s.series))
    }

    @Test
    fun aQuotedOrFractionalNumberIsNotAFigure() {
        val body = BUSY_WORKSPACE
            .replace("\"students\": 142", "\"students\": \"142\"")
            .replace("\"duesTotal\": 248500", "\"duesTotal\": 248500.5")
        transport.answer(200, body)
        val s = open()
        assertNull(DashboardFormat.count(s.counts.students))
        assertNull(DashboardFormat.taka(s.money.duesTotal))
        // The neighbouring figures are untouched.
        assertEquals("6", DashboardFormat.count(s.counts.activeBatches))
    }

    @Test
    fun onlyAnOwnerAnswerOpensTheOverview() {
        transport.answer(200, BUSY_WORKSPACE.replace("\"role\": \"owner\"", "\"role\": \"assistant\""))
        viewModel.start()
        io.runAll()
        assertEquals(SummaryProblem.NOT_ALLOWED, unavailable())
        assertFalse(unavailable().canRetry)
    }

    @Test
    fun everyServerRefusalOrFailureHasItsOwnHonestState() {
        val cases = listOf(
            Triple(403, """{"error":"x","code":"CLIENT_NOT_ALLOWED"}""", SummaryProblem.NOT_ALLOWED),
            Triple(403, """{"error":"Forbidden"}""", SummaryProblem.NOT_ALLOWED),
            Triple(404, """{"error":"No coaching workspace","needsSetup":true}""", SummaryProblem.NOT_ALLOWED),
            Triple(404, "<html>Not found</html>", SummaryProblem.SERVER),
            Triple(500, """{"error":"boom"}""", SummaryProblem.SERVER),
            Triple(200, "<html>captive portal</html>", SummaryProblem.SERVER),
            Triple(200, "[]", SummaryProblem.SERVER),
        )
        for ((status, body, expected) in cases) {
            val t = ScriptedTransport().answer(status, body)
            val vm = SummaryViewModel(HttpSummaryRepository(manager, t), holder, WorkspaceExecutors(io, directExecutor))
            vm.start()
            io.runAll()
            assertEquals("$status $body", SummaryUiState.Unavailable(expected), vm.state)
        }
    }

    @Test
    fun eachPeriodGoesOnTheWireWithinWhatTheServerAcceptsAndWithTheSessionToken() {
        transport.answer(200, BUSY_WORKSPACE)
        open()
        for (range in DashboardRange.entries.filter { it != DashboardRange.DEFAULT }) {
            transport.answer(200, BUSY_WORKSPACE)
            viewModel.selectRange(range)
            io.runAll()
        }
        val paths = transport.sent.map { it.first }
        assertEquals(
            listOf(14, 7, 30, 60).map { "/api/coaching/console/summary?days=$it" },
            paths,
        )
        assertTrue(transport.sent.all { it.second == "ACCESS-1" })
        // No workspace id is ever sent: the server derives it from the session.
        assertFalse(paths.any { it.contains("workspace", ignoreCase = true) })
    }

    @Test
    fun aFailedRefreshKeepsTheFiguresAndTheNextSuccessClearsTheNotice() {
        transport.answer(200, BUSY_WORKSPACE)
        open()
        transport.offline()
        viewModel.reload()
        io.runAll()
        assertEquals(SummaryProblem.NETWORK, viewModel.refreshProblem)
        assertEquals("142", DashboardFormat.count((viewModel.state as SummaryUiState.Loaded).summary.counts.students))
        transport.answer(200, BUSY_WORKSPACE)
        viewModel.reload()
        io.runAll()
        assertNull(viewModel.refreshProblem)
    }

    @Test
    fun losingAccessOnRefreshDropsTheFiguresAndTheStudentNames() {
        transport.answer(200, BUSY_WORKSPACE)
        open()
        transport.answer(403, """{"error":"Forbidden"}""")
        viewModel.reload()
        io.runAll()
        assertEquals(SummaryUiState.Unavailable(SummaryProblem.NOT_ALLOWED), viewModel.state)
    }

    @Test
    fun signingOutDropsTheFiguresAndAnAnswerStillOnItsWay() {
        transport.answer(200, BUSY_WORKSPACE)
        open()
        holder.signOut()
        assertEquals(SummaryUiState.Loading, viewModel.state)
        // The request that was already running when the owner signed out must not bring the figures back.
        holder.onSignedIn(AuthTokens("ACCESS-2", "R2", null, 5_000_000L, "openid")) {}
        transport.answer(200, BUSY_WORKSPACE)
        viewModel.start()
        holder.signOut()
        io.runAll()
        assertEquals(SummaryUiState.Loading, viewModel.state)
        assertEquals(DashboardRange.DEFAULT, viewModel.range)
    }
}
