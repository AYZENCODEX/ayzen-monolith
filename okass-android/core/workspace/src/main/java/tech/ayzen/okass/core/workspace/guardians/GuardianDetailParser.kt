package tech.ayzen.okass.core.workspace.guardians

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull
import java.time.LocalDate

/**
 * Reads the page body straight into [GuardianDetail]. Unknown fields are ignored; a field that is missing or of the
 * wrong type becomes null, never zero. The phone is read once, only to be masked, and is not kept. [parse] returns null
 * when the body is not a page for the guardian link [linkId], so one guardian is never shown under another's id.
 */
internal object GuardianDetailParser {
    fun parse(body: String, linkId: Long): GuardianDetail? {
        val root = try {
            Json.parseToJsonElement(body) as? JsonObject
        } catch (_: SerializationException) {
            null
        } ?: return null
        val guardian = root["guardian"] as? JsonObject ?: return null
        if (guardian.rows("links") { it.long("id") }?.contains(linkId) != true) return null
        val students = root.rows("students") { row ->
            row.long("studentId")?.let { id ->
                GuardianStudent(
                    id = id,
                    fullName = row.string("fullName").clean(),
                    nickname = row.string("nickname").clean(),
                    schoolCollege = row.string("schoolCollege").clean(),
                    relation = row.string("relation").clean(),
                    batches = row.rows("batches") { b ->
                        b.long("id")?.let { GuardianBatch(it, b.string("name").clean()) }
                    }.orEmpty().filterNotNull(),
                    dueBdt = row.long("dueBdt"),
                    testPct = row.long("testPct")?.toInt(),
                )
            }
        } ?: return null
        val payments = root.rows("payments") { row ->
            row.long("id")?.let {
                GuardianPayment(
                    id = it,
                    studentId = row.long("studentId"),
                    amountBdt = row.amount("amount"),
                    method = row.string("method").clean(),
                    status = row.string("status").clean(),
                    period = row.string("period").clean(),
                    claimedOn = day(row.string("claimedAt")),
                    verifiedOn = day(row.string("verifiedAt")),
                )
            }
        }.orEmpty()
        return GuardianDetail(
            name = guardian.string("name").clean(),
            relation = guardian.string("relation").clean(),
            maskedPhone = PhoneMask.mask(guardian.string("phone")),
            whatsappOptIn = guardian.boolean("whatsappOptIn"),
            students = students.filterNotNull(),
            payments = payments.filterNotNull(),
            totals = (root["totals"] as? JsonObject)?.let {
                GuardianDetailTotals(it.long("students"), it.long("dueBdt"), it.long("dueStudents"), it.long("avgTestPct")?.toInt())
            },
        )
    }

    /** The first ten characters of an ISO timestamp, when they are a real date. */
    private fun day(text: String?): LocalDate? = try {
        text?.take(DATE_LENGTH)?.let(LocalDate::parse)
    } catch (_: java.time.format.DateTimeParseException) {
        null
    }

    private fun String?.clean(): String? = this?.trim()?.takeIf { it.isNotEmpty() }

    private fun <T> JsonObject.rows(key: String, read: (JsonObject) -> T): List<T>? =
        (this[key] as? JsonArray)?.mapNotNull { element -> (element as? JsonObject)?.let(read) }

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content

    private fun JsonObject.number(key: String): JsonPrimitive? = (this[key] as? JsonPrimitive)?.takeUnless { it.isString }

    private fun JsonObject.long(key: String): Long? = number(key)?.longOrNull

    private fun JsonObject.boolean(key: String): Boolean? = number(key)?.booleanOrNull

    /** Money columns may arrive as a number or as a numeric string such as "1500.00". */
    private fun JsonObject.amount(key: String): Long? {
        val value = this[key] as? JsonPrimitive ?: return null
        return value.longOrNull ?: value.content.toBigDecimalOrNull()?.toLong()
    }

    private const val DATE_LENGTH = 10
}
