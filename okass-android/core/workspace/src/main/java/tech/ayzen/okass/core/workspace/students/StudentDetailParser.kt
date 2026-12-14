package tech.ayzen.okass.core.workspace.students

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/**
 * Reads the detail body into [StudentDetailDto]. Unknown fields are ignored, and a guardian's `phone` is never read.
 * A field that is missing or of the wrong type becomes null, never zero. Returns null when the body is not a JSON object.
 */
internal object StudentDetailParser {
    fun parse(body: String): StudentDetailDto? {
        val root = try {
            Json.parseToJsonElement(body) as? JsonObject
        } catch (_: SerializationException) {
            null
        } ?: return null
        return StudentDetailDto(
            student = root.obj("student")?.let(::profile),
            batches = root.rows("batches") {
                EnrollmentDto(it.long("batchId"), it.string("batchName"), it.string("status"), it.string("joinedAt"))
            },
            guardians = root.rows("guardians") {
                GuardianDto(it.long("id"), it.string("name"), it.string("relation"), it.boolean("whatsappOptIn"))
            },
            metrics = root.obj("metrics")?.let {
                MetricsDto(
                    absenceRatePct = it.double("absenceRatePct"),
                    testPerformancePct = it.double("testPerformancePct"),
                    sessions = it.long("sessions"),
                    present = it.long("present"),
                    absent = it.long("absent"),
                )
            },
            // `paidBdt` is not read: this route does not give the server's calculation any payments, so it is always 0.
            payment = root.obj("payment")?.let { DuesDto(it.long("dueBdt"), it.string("state")) },
            invoices = root.rows("invoices") {
                InvoiceRowDto(
                    id = it.long("id"),
                    period = it.string("period"),
                    amount = it.long("amount"),
                    dueAt = it.string("dueAt"),
                    status = it.string("status"),
                    paidAt = it.string("paidAt"),
                )
            },
            payments = root.rows("payments") {
                PaymentRowDto(
                    id = it.long("id"),
                    invoiceId = it.long("invoiceId"),
                    period = it.string("period"),
                    method = it.string("method"),
                    amount = it.long("amount"),
                    status = it.string("status"),
                    createdAt = it.string("createdAt"),
                    verifiedAt = it.string("verifiedAt"),
                )
            },
            tests = root.rows("tests") {
                TestRowDto(it.long("id"), it.string("title"), it.string("testDate"), it.decimal("marks"), it.long("maxMarks"))
            },
            progress = root.rows("progress") { batch ->
                ProgressDto(
                    batchId = batch.long("batchId"),
                    batchName = batch.string("batchName"),
                    topicsTotal = batch.long("topicsTotal"),
                    topicsDone = batch.long("topicsDone"),
                    topics = batch.rows("topics") {
                        TopicDto(it.long("id"), it.string("title"), it.string("status"), it.double("masteryPct"))
                    }.orEmpty(),
                )
            },
            attendance = root.obj("attendance")?.let { window ->
                AttendanceWindowDto(
                    startIso = window.string("startIso"),
                    endIso = window.string("endIso"),
                    cells = window.rows("cells") {
                        AttendanceCellDto(
                            date = it.string("date"),
                            present = it.long("present"),
                            absent = it.long("absent"),
                            late = it.long("late"),
                            total = it.long("total"),
                            status = it.string("status"),
                        )
                    },
                )
            },
        )
    }

    /** True for the route's own `{"error":"Student not found"}`. */
    fun isNotFound(body: String): Boolean = try {
        (Json.parseToJsonElement(body) as? JsonObject)?.string("error") == "Student not found"
    } catch (_: SerializationException) {
        false
    }

    private fun profile(item: JsonObject) = ProfileDto(
        id = item.long("id"),
        fullName = item.string("fullName"),
        nickname = item.string("nickname"),
        schoolCollege = item.string("schoolCollege"),
        curriculum = item.string("curriculum"),
        fatherName = item.string("fatherName"),
        motherName = item.string("motherName"),
        address = item.string("address"),
        residentialAddress = item.string("residentialAddress"),
    )

    private fun <T> JsonObject.rows(key: String, read: (JsonObject) -> T): List<T>? =
        (this[key] as? JsonArray)?.mapNotNull { element -> (element as? JsonObject)?.let(read) }

    private fun JsonObject.obj(key: String): JsonObject? = this[key] as? JsonObject

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun JsonObject.number(key: String): JsonPrimitive? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }

    private fun JsonObject.long(key: String): Long? = number(key)?.longOrNull

    private fun JsonObject.double(key: String): Double? = number(key)?.doubleOrNull?.takeIf { it.isFinite() }

    private fun JsonObject.boolean(key: String): Boolean? = number(key)?.booleanOrNull

    /** For a `numeric` database column, which the server sends as a string such as "78.50". A number is accepted too. */
    private fun JsonObject.decimal(key: String): Double? =
        double(key) ?: string(key)?.toBigDecimalOrNull()?.toDouble()?.takeIf { it.isFinite() }
}
