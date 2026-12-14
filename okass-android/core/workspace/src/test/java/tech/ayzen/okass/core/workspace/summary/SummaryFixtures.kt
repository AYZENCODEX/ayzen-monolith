package tech.ayzen.okass.core.workspace.summary

/** A full answer in the shape the server sends. Sample figures, test only. */
internal fun summaryBody(role: String = "owner", attendance: String = ATTENDANCE, extra: String = ""): String =
    """
    {
      "workspace": {"name": "Alpha Coaching", "role": "$role", "planKey": "go"},
      "counts": {"students": 42, "activeBatches": 5, "newStudentsThisMonth": 3},
      "money": {
        "openInvoices": 11, "duesTotal": 48500, "overdueCount": 4,
        "collectedThisMonth": 120000, "pendingClaims": 2, "pendingClaimsAmount": 6000
      },
      "attendance": $attendance,
      "messages": {"queued": 1, "failed": 0, "sentLast7Days": 30, "skipped": 2},
      "tests": {"thisMonth": 2, "averagePct": 71},
      "series": [
        {"day": "2026-12-11", "collected": 0, "attendancePct": null},
        {"day": "2026-12-12", "collected": 3500, "attendancePct": 90}
      ],
      "absences": [{"id": 9, "name": "Sample Student", "nickname": null, "absences": 3, "marked": 8}]
      $extra
    }
    """.trimIndent()

internal const val ATTENDANCE = """{"marked": 20, "present": 15, "late": 2, "absent": 3, "presentPct": 85}"""
