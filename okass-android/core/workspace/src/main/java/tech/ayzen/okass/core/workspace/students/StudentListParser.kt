package tech.ayzen.okass.core.workspace.students

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.longOrNull

/**
 * Reads the list body into [StudentListDto]. Unknown fields are ignored, and `guardianPhone` is never read. A field that
 * is missing, a string where a number is expected or a fraction where an integer is expected becomes null: it is never
 * turned into zero. Returns null when the body is not a JSON object with a `students` array.
 */
internal object StudentListParser {
    fun parse(body: String): StudentListDto? {
        val root = try {
            Json.parseToJsonElement(body) as? JsonObject
        } catch (_: SerializationException) {
            null
        } ?: return null
        val rows = root.array("students") ?: return null
        return StudentListDto(
            total = root.long("total"),
            // An entry that is not an object still counts as a received row (an empty one), so paging stays aligned.
            students = rows.map { element -> (element as? JsonObject)?.let(::row) ?: UNREADABLE_ROW },
        )
    }

    private val UNREADABLE_ROW = StudentRowDto(null, null, null, null, emptyList(), null, null)

    private fun row(item: JsonObject) = StudentRowDto(
        id = item.long("id"),
        fullName = item.string("fullName"),
        nickname = item.string("nickname"),
        schoolCollege = item.string("schoolCollege"),
        batches = item.array("batches")?.mapNotNull { element ->
            (element as? JsonObject)?.let { StudentBatchDto(it.long("enrollmentId"), it.long("batchId"), it.string("batchName")) }
        }.orEmpty(),
        dueBdt = item.long("dueBdt"),
        overdueBdt = item.long("overdueBdt"),
    )

    private fun JsonObject.array(key: String): JsonArray? = this[key] as? JsonArray

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    /** A JSON number without a fraction. A quoted number, a fraction, null and a missing key all give null. */
    private fun JsonObject.long(key: String): Long? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }?.longOrNull
}
