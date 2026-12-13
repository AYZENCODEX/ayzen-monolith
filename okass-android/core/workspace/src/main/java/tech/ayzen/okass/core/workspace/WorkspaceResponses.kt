package tech.ayzen.okass.core.workspace

import kotlinx.serialization.SerializationException
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull

/** `GET /api/coaching/me` with status 200. Unknown fields, `nav` included, are ignored. */
internal class MeResponse(val role: String, val workspace: Workspace)

/** Reads the response bodies. Anything missing or of the wrong type gives null, never a default that grants access. */
internal object WorkspaceResponses {
    fun me(body: String): MeResponse? {
        val root = parse(body) ?: return null
        val workspace = root["workspace"] as? JsonObject ?: return null
        val role = root.string("role") ?: return null
        val id = (workspace["id"] as? JsonPrimitive)?.takeUnless { it.isString }?.longOrNull ?: return null
        val name = workspace.string("name") ?: return null
        val planKey = workspace.string("planKey") ?: return null
        val status = workspace.string("status") ?: return null
        val known = if (status == "active") WorkspaceStatus.ACTIVE else WorkspaceStatus.PAUSED
        return MeResponse(role, Workspace(id, name, planKey, known))
    }

    /** `lapsed` from `GET /api/coaching/subscription`. */
    fun lapsed(body: String): Boolean? = (parse(body)?.get("lapsed") as? JsonPrimitive)?.takeUnless { it.isString }?.booleanOrNull

    fun needsSetup(body: String): Boolean = (parse(body)?.get("needsSetup") as? JsonPrimitive)?.booleanOrNull == true

    fun errorCode(body: String): String? = parse(body)?.string("code")

    private fun parse(body: String): JsonObject? = try {
        Json.parseToJsonElement(body) as? JsonObject
    } catch (_: SerializationException) {
        null
    }

    private fun JsonObject.string(key: String): String? = (this[key] as? JsonPrimitive)?.takeIf { it.isString }?.content
}
