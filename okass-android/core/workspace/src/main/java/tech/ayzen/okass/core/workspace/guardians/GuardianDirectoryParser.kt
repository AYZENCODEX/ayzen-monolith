package tech.ayzen.okass.core.workspace.guardians

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull

/**
 * Reads the list body into [GuardianDirectoryDto]. Unknown fields are ignored. A field that is missing or of the wrong
 * type becomes null, never zero. A guardian's `phone` is read once, only to be masked on the spot, and is not kept.
 * Returns null when the body is not a JSON object.
 */
internal object GuardianDirectoryParser {
    fun parse(body: String): GuardianDirectoryDto? {
        val root = try {
            Json.parseToJsonElement(body) as? JsonObject
        } catch (_: SerializationException) {
            null
        } ?: return null
        return GuardianDirectoryDto(
            guardians = root.rows("guardians") { row ->
                GuardianRowDto(
                    linkId = row.long("linkId"),
                    maskedPhone = PhoneMask.mask(row.string("phone")),
                    name = row.string("name"),
                    relation = row.string("relation"),
                    whatsappOptIn = row.boolean("whatsappOptIn"),
                    dueBdt = row.long("dueBdt"),
                    students = row.rows("students") { child ->
                        GuardianChildDto(
                            id = child.long("id"),
                            fullName = child.string("fullName"),
                            dueBdt = child.long("dueBdt"),
                            batches = child.rows("batches") { GuardianBatchDto(it.long("id"), it.string("name")) },
                        )
                    },
                )
            },
            withoutGuardian = root.rows("withoutGuardian") { UnlinkedStudentDto(it.long("id"), it.string("fullName")) },
            totals = (root["totals"] as? JsonObject)?.let {
                GuardianTotalsDto(it.long("guardians"), it.long("withDue"), it.long("whatsappOff"))
            },
        )
    }

    private fun <T> JsonObject.rows(key: String, read: (JsonObject) -> T): List<T>? =
        (this[key] as? JsonArray)?.mapNotNull { element -> (element as? JsonObject)?.let(read) }

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun JsonObject.number(key: String): JsonPrimitive? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }

    private fun JsonObject.long(key: String): Long? = number(key)?.longOrNull

    private fun JsonObject.boolean(key: String): Boolean? = number(key)?.booleanOrNull
}
