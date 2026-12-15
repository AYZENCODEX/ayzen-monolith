package tech.ayzen.okass.core.workspace.guardians

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

private const val PHONE = "01712345678"
private const val H = PhoneMask.HIDDEN

class GuardianDirectoryParserTest {
    private fun guardian(vararg fields: String) = """{"guardians":[{${fields.joinToString(",")}}]}"""

    @Test
    fun aRowIsReadAndItsPhoneIsMaskedOnTheSpot() {
        val dto = GuardianDirectoryParser.parse(
            """{"guardians":[{"linkId":51,"phone":"$PHONE","name":"Sample Guardian","relation":"father",
               "whatsappOptIn":true,"dueBdt":2500,"students":[{"id":7,"fullName":"Sample One","dueBdt":1500,
               "batches":[{"id":3,"name":"Batch A"}]}],"workspaceId":1}]}""",
        )!!
        val row = dto.guardians!!.single()
        assertEquals(51L, row.linkId)
        assertEquals("017$H$H$H$H$H${H}78", row.maskedPhone)
        assertEquals("father", row.relation)
        assertEquals(2500L, row.dueBdt)
        assertEquals(GuardianChildDto(7, "Sample One", 1500, listOf(GuardianBatchDto(3, "Batch A"))), row.students!!.single())
        assertFalse(dto.toString().contains(PHONE))
        assertFalse(dto.toString().contains("12345"))
    }

    @Test
    fun aWrongTypeBecomesNullNeverZero() {
        val row = GuardianDirectoryParser.parse(
            guardian("\"linkId\":\"51\"", "\"dueBdt\":\"2500\"", "\"whatsappOptIn\":\"true\"", "\"relation\":7", "\"name\":null"),
        )!!.guardians!!.single()
        assertNull(row.linkId)
        assertNull(row.dueBdt)
        assertNull(row.whatsappOptIn)
        assertNull(row.relation)
        assertNull(row.name)
    }

    @Test
    fun aMissingSectionIsNullAndAnEmptyOneIsEmpty() {
        val missing = GuardianDirectoryParser.parse("""{"guardians":[]}""")!!
        assertEquals(emptyList<GuardianRowDto>(), missing.guardians)
        assertNull(missing.withoutGuardian)
        assertNull(missing.totals)
        assertNull(GuardianDirectoryParser.parse("""{"totals":{}}""")!!.guardians)
    }

    @Test
    fun aNonObjectInsideTheListIsSkipped() {
        val dto = GuardianDirectoryParser.parse("""{"guardians":[1,"x",null,{"linkId":5}]}""")!!
        assertEquals(listOf(5L), dto.guardians!!.map { it.linkId })
    }

    @Test
    fun totalsAndUnlinkedStudentsAreRead() {
        val dto = GuardianDirectoryParser.parse(
            """{"guardians":[],"withoutGuardian":[{"id":11,"fullName":"Sample Four"}],
               "totals":{"guardians":2,"withDue":1,"whatsappOff":1,"withoutGuardian":1}}""",
        )!!
        assertEquals(listOf(UnlinkedStudentDto(11, "Sample Four")), dto.withoutGuardian)
        assertEquals(GuardianTotalsDto(2, 1, 1), dto.totals)
    }

    @Test
    fun aBodyThatIsNotAnObjectIsRefused() {
        assertNull(GuardianDirectoryParser.parse("[]"))
        assertNull(GuardianDirectoryParser.parse("not json"))
        assertNull(GuardianDirectoryParser.parse(""))
        assertNotNull(GuardianDirectoryParser.parse("{}"))
    }
}
