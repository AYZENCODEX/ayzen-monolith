package tech.ayzen.okass.core.workspace.summary

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/**
 * Reads the summary body into [ConsoleSummaryDto]. Unknown fields are ignored. A field that is missing, a string
 * where a number is expected, or a fraction where an integer is expected becomes null: it is never turned into zero.
 * Returns null when the body is not a JSON object at all.
 */
internal object ConsoleSummaryParser {
    fun parse(body: String): ConsoleSummaryDto? {
        val root = try {
            Json.parseToJsonElement(body) as? JsonObject
        } catch (_: SerializationException) {
            null
        } ?: return null
        return ConsoleSummaryDto(
            workspace = root.obj("workspace")?.let { WorkspaceDto(it.string("name"), it.string("role"), it.string("planKey")) },
            counts = root.obj("counts")?.let { CountsDto(it.long("students"), it.long("activeBatches"), it.long("newStudentsThisMonth")) },
            money = root.obj("money")?.let {
                MoneyDto(
                    openInvoices = it.long("openInvoices"),
                    duesTotal = it.long("duesTotal"),
                    overdueCount = it.long("overdueCount"),
                    collectedThisMonth = it.long("collectedThisMonth"),
                    pendingClaims = it.long("pendingClaims"),
                    pendingClaimsAmount = it.long("pendingClaimsAmount"),
                )
            },
            attendance = root.obj("attendance")?.let {
                AttendanceDto(it.long("marked"), it.long("present"), it.long("late"), it.long("absent"), it.long("presentPct"))
            },
            messages = root.obj("messages")?.let {
                MessagesDto(it.long("queued"), it.long("failed"), it.long("sentLast7Days"), it.long("skipped"))
            },
            tests = root.obj("tests")?.let { TestsDto(it.long("thisMonth"), it.long("averagePct")) },
            series = root.array("series")?.mapNotNull { element ->
                (element as? JsonObject)?.let { SeriesPointDto(it.string("day"), it.long("collected"), it.long("attendancePct")) }
            },
            absences = root.array("absences")?.mapNotNull { element ->
                (element as? JsonObject)?.let {
                    AbsenceDto(it.long("id"), it.string("name"), it.string("nickname"), it.long("absences"), it.long("marked"))
                }
            },
        )
    }

    private fun JsonObject.obj(key: String): JsonObject? = this[key] as? JsonObject

    private fun JsonObject.array(key: String): JsonArray? = this[key] as? JsonArray

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    /** A JSON number without a fraction. A quoted number, a fraction, null and a missing key all give null. */
    private fun JsonObject.long(key: String): Long? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }?.longOrNull
}
