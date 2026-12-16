package tech.ayzen.okass.core.workspace.batches

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/**
 * Reads the three batch answers with the tree parser. Unknown fields are ignored. A field that is missing or of the wrong
 * type becomes null, never zero; a quoted number is not a number. Returns null when the body is not a JSON object.
 * Guardian entries of the roster, and their phone numbers, are never looked at.
 */
internal object BatchParser {
    fun parseList(body: String): BatchListDto? {
        val root = objectOf(body) ?: return null
        val array = root["batches"] as? JsonArray
        return BatchListDto(
            batches = array?.mapNotNull { (it as? JsonObject)?.let(::summary) },
            received = array?.size ?: 0,
        )
    }

    fun parseDetail(body: String): BatchDetailDto? {
        val item = objectOf(body)?.get("batch") as? JsonObject ?: return null
        return BatchDetailDto(
            id = item.long("id"),
            name = item.string("name"),
            subject = item.string("subject"),
            classLevel = item.string("classLevel"),
            classDays = item.strings("classDays"),
            startTime = item.string("startTime"),
            endTime = item.string("endTime"),
            location = item.string("location"),
            capacity = item.long("capacity"),
            enrolled = item.long("enrolled"),
            monthlyFee = item.long("monthlyFee"),
            status = item.string("status"),
            archivedAt = item.string("archivedAt"),
            institutionNames = item.strings("institutionNames"),
            curriculumValues = item.strings("curriculumValues"),
        )
    }

    fun parseRoster(body: String): BatchRosterDto? {
        val root = objectOf(body) ?: return null
        val batch = root["batch"] as? JsonObject ?: return null
        val array = root["students"] as? JsonArray
        return BatchRosterDto(
            batchId = batch.long("id"),
            batchName = batch.string("name"),
            capacity = batch.long("capacity"),
            status = batch.string("status"),
            students = array?.mapNotNull { (it as? JsonObject)?.let(::student) },
            received = array?.size ?: 0,
        )
    }

    /** True for the routes' own `{"error":"Batch not found"}`. */
    fun isNotFound(body: String): Boolean = objectOf(body)?.string("error") == "Batch not found"

    private fun summary(item: JsonObject) = BatchSummaryDto(
        id = item.long("id"),
        name = item.string("name"),
        subject = item.string("subject"),
        classLevel = item.string("classLevel"),
        teacherName = item.string("teacherName"),
        status = item.string("status"),
        classDays = item.strings("classDays"),
        startTime = item.string("startTime"),
        endTime = item.string("endTime"),
        location = item.string("location"),
        monthlyFee = item.long("monthlyFee"),
        capacity = item.long("capacity"),
        studentCount = item.long("studentCount"),
        dueBdt = item.long("dueBdt"),
        nextSessionDate = item.string("nextSessionDate"),
    )

    private fun student(item: JsonObject) = RosterStudentDto(
        enrollmentId = item.long("enrollmentId"),
        studentId = item.long("studentId"),
        fullName = item.string("fullName"),
        nickname = item.string("nickname"),
        joinedAt = item.string("joinedAt"),
        feeOverride = item.long("feeOverride"),
        dueBdt = item.long("dueBdt"),
        testPct = item.double("testPct"),
    )

    private fun objectOf(body: String): JsonObject? = try {
        Json.parseToJsonElement(body) as? JsonObject
    } catch (_: SerializationException) {
        null
    }

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun JsonObject.number(key: String): JsonPrimitive? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }

    private fun JsonObject.long(key: String): Long? = number(key)?.longOrNull

    private fun JsonObject.double(key: String): Double? = number(key)?.doubleOrNull?.takeIf { it.isFinite() }

    private fun JsonObject.strings(key: String): List<String>? =
        (this[key] as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content }
}
