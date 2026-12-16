package tech.ayzen.okass.core.workspace.batches

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Sample batches and people, test only. */
internal fun batchCard(id: Int = 3, name: String = "Batch A", extra: String = ""): String =
    """
    {"id": $id, "name": "$name", "subject": "Physics", "classLevel": "Class 9", "teacherName": "Sample Teacher",
     "status": "active", "classDays": ["sat", "mon"], "startTime": "16:00", "endTime": "17:30", "location": "Room 2",
     "monthlyFee": 1500, "archivedAt": null, "studentCount": 12, "dueBdt": 0, "capacity": 20,
     "nextSessionDate": "2026-12-19", "canMerge": true$extra}
    """.trimIndent()

internal fun batchList(vararg cards: String) = """{"today": "2026-12-15", "batches": [${cards.joinToString(",")}]}"""

internal const val BATCH_DETAIL = """
{"batch": {"id": 3, "name": "Batch A", "subject": "Physics", "classLevel": "Class 9", "classDays": ["sat", "mon"],
  "startTime": "16:00", "endTime": "17:30", "location": null, "capacity": 20, "enrolled": 12, "monthlyFee": 1500,
  "institutionType": "specific", "institutionNames": ["Sample School"], "curriculumType": "mixed",
  "curriculumValues": [], "status": "archived", "archivedAt": "2026-12-01T00:00:00.000Z",
  "createdAt": "2026-01-01T00:00:00.000Z", "updatedAt": "2026-12-01T00:00:00.000Z"}}
"""

internal const val BATCH_ROSTER = """
{"batch": {"id": 3, "name": "Batch A", "subject": "Physics", "classLevel": "Class 9", "capacity": 20, "status": "active"},
 "students": [
  {"enrollmentId": 31, "studentId": 7, "fullName": "Sample One", "nickname": "S1", "joinedAt": "2026-01-02",
   "status": "active", "feeOverride": 1200, "absenceRatePct": 0, "dueBdt": 0, "testPct": 72,
   "guardians": [{"id": 51, "name": "Sample Guardian", "phone": "01712345678", "relation": "father", "whatsappOptIn": true}]},
  {"enrollmentId": 32, "studentId": 8, "fullName": "Sample Two", "nickname": null, "joinedAt": "2026-02-03",
   "status": "active", "feeOverride": null, "absenceRatePct": 10, "dueBdt": 500, "testPct": null, "guardians": []}]}
"""

class BatchParserMapperTest {
    private fun list(body: String) = BatchParser.parseList(body)?.let(BatchMapper::toList)

    @Test
    fun aFullCardIsReadAsSent() {
        val page = list(batchList(batchCard()))!!
        assertEquals(1, page.received)
        assertFalse(page.truncated)
        assertEquals(
            BatchSummary(
                3, "Batch A", "Physics", "Class 9", "Sample Teacher", BatchStatus.ACTIVE, listOf("sat", "mon"), "16:00", "17:30",
                "Room 2", 1500, 20, 12, 0, "2026-12-19",
            ),
            page.rows.single(),
        )
    }

    @Test
    fun aRealZeroStaysZeroAndAMissingOrWrongFigureIsNull() {
        val sparse = """{"id": 4, "name": "B", "dueBdt": "300", "studentCount": -2, "capacity": 0, "monthlyFee": 12.5, "status": "weird"}"""
        val row = list(batchList(batchCard(extra = ""), sparse))!!.rows
        assertEquals(0L, row[0].dueBdt)
        assertNull(row[1].dueBdt)
        assertNull(row[1].studentCount)
        assertNull(row[1].capacity)
        assertNull(row[1].monthlyFee)
        assertNull(row[1].status)
        assertTrue(row[1].classDays.isEmpty())
    }

    @Test
    fun cardsThatCannotBeShownOrOpenedAreLeftOutButCounted() {
        val body = batchList(batchCard(0), batchCard(5, "  "), """{"name": "No id"}""", "\"text\"", batchCard(6, "Kept"))
        val page = list(body)!!
        assertEquals(listOf("Kept"), page.rows.map { it.name })
        assertEquals(5, page.received)
        assertTrue(page.truncated)
    }

    @Test
    fun anAnswerWithoutTheListOrNotAnObjectIsUnreadable() {
        assertNull(list("""{"today": "x"}"""))
        assertNull(list("[]"))
        assertNull(list("not json"))
        assertTrue(list(batchList())!!.rows.isEmpty())
    }

    @Test
    fun theListIsBounded() {
        val cards = (1..260).map { batchCard(it, "Batch $it") }.toTypedArray()
        val page = list(batchList(*cards))!!
        assertEquals(BatchList.MAX_ROWS, page.rows.size)
        assertEquals(260, page.received)
        assertTrue(page.truncated)
    }

    @Test
    fun theDetailIsReadAsSent() {
        val d = BatchParser.parseDetail(BATCH_DETAIL)?.let(BatchMapper::toDetail)!!
        assertEquals(3L, d.id)
        assertEquals(BatchStatus.ARCHIVED, d.status)
        assertEquals("2026-12-01T00:00:00.000Z", d.archivedAt)
        assertNull(d.location)
        assertEquals(12L, d.enrolled)
        assertEquals(listOf("Sample School"), d.institutionNames)
        assertTrue(d.curriculumValues.isEmpty())
    }

    @Test
    fun aDetailWithoutAnIdOrNameIsRefused() {
        assertNull(BatchParser.parseDetail("""{"batch": {"name": "x"}}""")?.let(BatchMapper::toDetail))
        assertNull(BatchParser.parseDetail("""{"batch": {"id": 3, "name": " "}}""")?.let(BatchMapper::toDetail))
        assertNull(BatchParser.parseDetail("""{"nothing": 1}"""))
    }

    @Test
    fun theRosterIsReadAndNoGuardianDataIsKept() {
        val r = BatchParser.parseRoster(BATCH_ROSTER)?.let(BatchMapper::toRoster)!!
        assertEquals(3L, r.batchId)
        assertEquals(2, r.students.size)
        assertEquals(RosterStudent(31, 7, "Sample One", "S1", "2026-01-02", 1200, 0, 72.0), r.students[0])
        assertNull(r.students[1].feeOverride)
        assertNull(r.students[1].testPct)
        assertEquals(500L, r.students[1].dueBdt)
        assertFalse(r.toString().contains("01712345678"))
        assertFalse(RosterStudent::class.java.declaredFields.any { it.name.contains("phone", true) || it.name.contains("absence", true) })
    }

    @Test
    fun rosterEntriesWithoutAnIdOrNameAreLeftOutAndTheRosterIsBounded() {
        val many = (1..520).joinToString(",") { """{"studentId": $it, "fullName": "Student $it"}""" }
        val body = """{"batch": {"id": 3, "name": "B"}, "students": [{"fullName": "No id"}, {"studentId": 9, "fullName": " "}, $many]}"""
        val r = BatchParser.parseRoster(body)?.let(BatchMapper::toRoster)!!
        assertEquals(BatchRoster.MAX_STUDENTS, r.students.size)
        assertEquals(522, r.received)
        assertTrue(r.truncated)
        assertNull(BatchParser.parseRoster("""{"batch": {"id": 3, "name": "B"}}""")?.let(BatchMapper::toRoster))
    }

    @Test
    fun onlyTheRoutesOwnNotFoundErrorCounts() {
        assertTrue(BatchParser.isNotFound("""{"error": "Batch not found"}"""))
        assertFalse(BatchParser.isNotFound("""{"error": "Student not found"}"""))
        assertFalse(BatchParser.isNotFound("<html>Not found</html>"))
    }
}
