/**
 * portal/student-app.test.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Security tests for the standalone /student app backend.
 *
 * These drive the REAL express handlers (createStudentAppRouter) with a fake
 * auth middleware and a fake repo, so what is asserted is the behaviour a
 * reviewer cares about: a student asking for a foreign id gets 404, a staff
 * account is refused the student surface, and malformed input never reaches the
 * write path.
 *
 * Run: pnpm --filter @workspace/api-server run test:student-app
 */

import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";
import type { RequestHandler } from "express";
import { createStudentAppRouter, type StudentAppRepo, type StudentScope } from "./student-app";
import { buildActivityFeed, validateAbsenceRequest, validatePaymentClaim, parsePositiveId } from "./student-app";

interface Env {
  url: string;
  close: () => Promise<void>;
}

const STUDENT_A: StudentScope = { studentId: 7, workspaceId: 3, studentCode: "STU-0007", portalUserId: 41 };
const STUDENT_B_ID = 9;

/** Two students, one invoice each (invoice 100 -> A, invoice 200 -> B). */
function buildRepo(overrides: Partial<StudentAppRepo> = {}) {
  const calls: { createPaymentClaim: unknown[]; createAbsenceRequest: unknown[] } = {
    createPaymentClaim: [],
    createAbsenceRequest: [],
  };
  const base: StudentAppRepo = {
    async resolveScope(userId) {
      return userId === 41 ? STUDENT_A : null;
    },
    async listSchedule(scope) {
      return [
        {
          sessionId: 5,
          batchId: 2,
          batchName: "HSC Physics",
          subject: "Physics",
          sessionDate: "2026-12-10",
          startTime: "18:00",
          endTime: "19:30",
          location: "Room 2",
          topicTitle: "Newton's laws",
          status: "planned",
          myAttendance: null,
        },
      ];
    },
    async getClassDetail(scope, sessionId) {
      if (sessionId !== 5) return null;
      return {
        studentId: scope.studentId,
        sessionId: 5,
        batchId: 2,
        batchName: "HSC Physics",
        subject: "Physics",
        sessionDate: "2026-12-10",
        startTime: "18:00",
        endTime: "19:30",
        location: "Room 2",
        topicTitle: "Newton's laws",
        status: "planned",
        myAttendance: null,
        topicCompleted: false,
        note: null,
        attendanceNote: null,
      };
    },
    async listRequests() {
      return [];
    },
    async createAbsenceRequest(scope, input, userId) {
      calls.createAbsenceRequest.push({ scope, input, userId });
      return {
        id: 1,
        kind: "absence",
        status: "pending",
        createdAt: "2026-12-10",
        fromDate: input.fromDate,
        toDate: input.toDate,
        preferredDate: null,
        preferredTime: null,
        reason: input.reason,
        decisionNote: null,
        decidedAt: null,
      };
    },
    async createBackupRequest(scope, input) {
      return {
        id: 2,
        kind: "backup",
        status: "pending",
        createdAt: "2026-12-10",
        fromDate: input.missedDate,
        toDate: null,
        preferredDate: input.preferredDate,
        preferredTime: input.preferredTime,
        reason: input.reason,
        decisionNote: null,
        decidedAt: null,
      };
    },
    async getFeedParts() {
      return { notes: [], decisions: [], invoices: [], tests: [] };
    },
    async getInvoice(invoiceId) {
      if (invoiceId === 100) return { id: 100, studentId: STUDENT_A.studentId, amount: 3000, status: "pending", paid: 0 };
      if (invoiceId === 200) return { id: 200, studentId: STUDENT_B_ID, amount: 2500, status: "pending", paid: 0 };
      if (invoiceId === 101) return { id: 101, studentId: STUDENT_A.studentId, amount: 1000, status: "pending", paid: 1000 };
      return null;
    },
    async createPaymentClaim(scope, invoice, input, userId) {
      calls.createPaymentClaim.push({ scope, invoice, input, userId });
      if (invoice.id !== 100) throw new Error("ownership check was bypassed before the write");
      return { id: 55, status: "claimed" };
    },
    // Academic pages: empty by default, tests override what they need.
    async listExams() {
      return [];
    },
    async listResults() {
      return [];
    },
    async listAttendanceMarks() {
      return [];
    },
    async listTopicProgress() {
      return [];
    },
    async listFaculty() {
      return [];
    },
    async isEnrolledInBatch(_scope, batchId) {
      return batchId === 2;
    },
    async listQuestions() {
      return [];
    },
    async createQuestion(scope, input) {
      return {
        id: 900,
        subject: input.subject,
        body: input.body,
        status: "open" as const,
        answer: null,
        askedAt: "2026-12-12",
        answeredAt: null,
        scopeUserId: scope.portalUserId,
      };
    },
  };
  return { repo: { ...base, ...overrides }, calls };
}

/** Boots an app whose auth handler stamps the caller as {userId, role}. */
async function start(userId: number | null, role: string, repo: StudentAppRepo): Promise<Env> {
  const app = express();
  app.use(express.json());
  const auth: RequestHandler = (req, _res, next) => {
    if (userId !== null) req.user = { userId, role } as Express.Request["user"];
    next();
  };
  app.use(createStudentAppRouter({ auth, repo }));
  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const port = (server.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

test("staff accounts are refused the student surface (role guard)", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "admin", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/schedule`);
    assert.equal(res.status, 403);
    assert.equal(((await res.json()) as { code: string }).code, "STAFF_ACCOUNT_NOT_STUDENT");
  } finally {
    await env.close();
  }
});

/**
 * The role guard must be applied by EVERY handler, not just the one a reviewer
 * happens to open. This walks the whole student surface so a future route that
 * forgets `scopeFor` fails the suite instead of shipping an admin-readable door.
 */
const STUDENT_ROUTES: { method: "GET" | "POST"; path: string }[] = [
  { method: "GET", path: "/portal/student/schedule" },
  { method: "GET", path: "/portal/student/classes/1" },
  { method: "GET", path: "/portal/student/requests" },
  { method: "POST", path: "/portal/student/requests" },
  { method: "GET", path: "/portal/student/inbox" },
  { method: "POST", path: "/portal/student/invoices/100/claim" },
];

for (const route of STUDENT_ROUTES) {
  test(`staff role is refused on ${route.method} ${route.path}`, async () => {
    const { repo } = buildRepo();
    const env = await start(41, "admin", repo);
    try {
      const res = await fetch(`${env.url}${route.path}`, {
        method: route.method,
        headers: { "Content-Type": "application/json" },
        body: route.method === "POST" ? JSON.stringify({ kind: "absence", missedDate: "2026-12-01", reason: "x" }) : undefined,
      });
      assert.equal(res.status, 403);
      assert.equal(((await res.json()) as { code: string }).code, "STAFF_ACCOUNT_NOT_STUDENT");
    } finally {
      await env.close();
    }
  });

  test(`unauthenticated ${route.method} ${route.path} gets 401`, async () => {
    const { repo } = buildRepo();
    const env = await start(null, "user", repo);
    try {
      const res = await fetch(`${env.url}${route.path}`, {
        method: route.method,
        headers: { "Content-Type": "application/json" },
        body: route.method === "POST" ? JSON.stringify({}) : undefined,
      });
      assert.equal(res.status, 401);
    } finally {
      await env.close();
    }
  });
}

test("an account with no linked student record gets 403, not a broader view", async () => {
  const { repo } = buildRepo();
  const env = await start(999, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/schedule`);
    assert.equal(res.status, 403);
    assert.equal(((await res.json()) as { code: string }).code, "NO_STUDENT_RECORD");
  } finally {
    await env.close();
  }
});

test("unauthenticated requests get 401", async () => {
  const { repo } = buildRepo();
  const env = await start(null, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/requests`);
    assert.equal(res.status, 401);
  } finally {
    await env.close();
  }
});

test("schedule is scoped to the session student, ignoring any query id", async () => {
  let seen: StudentScope | null = null;
  const { repo } = buildRepo({
    async listSchedule(scope: StudentScope) {
      seen = scope;
      return [];
    },
  });
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/schedule?studentId=9&from=2026-12-01&to=2026-12-31`);
    assert.equal(res.status, 200);
    assert.equal(seen?.studentId, STUDENT_A.studentId);
  } finally {
    await env.close();
  }
});

test("IDOR: claiming another student's invoice is a 404 and writes nothing", async () => {
  const { repo, calls } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/invoices/200/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "bkash", amount: 2500, reference: "TRX12345" }),
    });
    assert.equal(res.status, 404);
    assert.equal(((await res.json()) as { code: string }).code, "INVOICE_NOT_FOUND");
    assert.equal(calls.createPaymentClaim.length, 0, "no payment row may be created for a foreign invoice");
  } finally {
    await env.close();
  }
});

test("IDOR: a foreign class id answers 404, not the row", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/classes/777`);
    assert.equal(res.status, 404);
    assert.equal(((await res.json()) as { code: string }).code, "CLASS_NOT_FOUND");
  } finally {
    await env.close();
  }
});

test("own invoice claim succeeds and records a claimed payment", async () => {
  const { repo, calls } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/invoices/100/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "bkash", amount: 3000, reference: "TRX12345" }),
    });
    assert.equal(res.status, 201);
    const body = (await res.json()) as { claimId: number; status: string };
    assert.equal(body.claimId, 55);
    assert.equal(body.status, "claimed");
    assert.equal((calls.createPaymentClaim[0] as { scope: StudentScope }).scope.studentId, STUDENT_A.studentId);
  } finally {
    await env.close();
  }
});

test("claim validation: overpaying the balance is rejected before any write", async () => {
  const { repo, calls } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/invoices/100/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "bkash", amount: 5000, reference: "TRX12345" }),
    });
    assert.equal(res.status, 400);
    assert.equal(((await res.json()) as { code: string }).code, "AMOUNT_EXCEEDS_BALANCE");
    assert.equal(calls.createPaymentClaim.length, 0);
  } finally {
    await env.close();
  }
});

test("claim validation: a fully settled invoice cannot be claimed again", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/invoices/101/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "cash", amount: 100 }),
    });
    assert.equal(res.status, 409);
    assert.equal(((await res.json()) as { code: string }).code, "INVOICE_ALREADY_SETTLED");
  } finally {
    await env.close();
  }
});

test("claim validation: unknown method and junk reference are 400", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const bad = await fetch(`${env.url}/portal/student/invoices/100/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "paypal", amount: 100, reference: "TRX12345" }),
    });
    assert.equal(bad.status, 400);
    assert.equal(((await bad.json()) as { code: string }).code, "INVALID_METHOD");

    const junk = await fetch(`${env.url}/portal/student/invoices/100/claim`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ method: "bkash", amount: 100, reference: "'; DROP TABLE users; --" }),
    });
    assert.equal(junk.status, 400);
    assert.equal(((await junk.json()) as { code: string }).code, "INVALID_REFERENCE");
  } finally {
    await env.close();
  }
});

test("absence request: body studentId is ignored, session identity is written", async () => {
  const { repo, calls } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "absence",
        studentId: STUDENT_B_ID,
        fromDate: "2026-12-12",
        toDate: "2026-12-13",
        reason: "Fever",
      }),
    });
    assert.equal(res.status, 201);
    const call = calls.createAbsenceRequest[0] as { scope: StudentScope; userId: number };
    assert.equal(call.scope.studentId, STUDENT_A.studentId);
    assert.equal(call.userId, 41);
  } finally {
    await env.close();
  }
});

test("absence request: inverted and oversized ranges are 400", async () => {
  const { repo, calls } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const inverted = await fetch(`${env.url}/portal/student/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "absence", fromDate: "2026-12-20", toDate: "2026-12-12", reason: "Fever" }),
    });
    assert.equal(inverted.status, 400);
    assert.equal(((await inverted.json()) as { code: string }).code, "INVALID_DATE_RANGE");

    const huge = await fetch(`${env.url}/portal/student/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "absence", fromDate: "2026-12-12", toDate: "2027-06-12", reason: "Fever" }),
    });
    assert.equal(huge.status, 400);
    assert.equal(((await huge.json()) as { code: string }).code, "DATE_RANGE_TOO_LONG");
    assert.equal(calls.createAbsenceRequest.length, 0);
  } finally {
    await env.close();
  }
});

test("backup request: bad time and past date are 400", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const badTime = await fetch(`${env.url}/portal/student/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "backup",
        missedDate: "2026-12-01",
        preferredDate: "2026-12-20",
        preferredTime: "25:99",
      }),
    });
    assert.equal(badTime.status, 400);
    assert.equal(((await badTime.json()) as { code: string }).code, "INVALID_PREFERRED_TIME");

    const past = await fetch(`${env.url}/portal/student/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        kind: "backup",
        missedDate: "2026-12-01",
        preferredDate: "2026-12-05",
        preferredTime: "18:00",
      }),
    });
    assert.equal(past.status, 400);
    assert.equal(((await past.json()) as { code: string }).code, "PREFERRED_DATE_IN_PAST");
  } finally {
    await env.close();
  }
});

test("unknown request kind is 400", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/requests`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "refund" }),
    });
    assert.equal(res.status, 400);
    assert.equal(((await res.json()) as { code: string }).code, "INVALID_REQUEST_KIND");
  } finally {
    await env.close();
  }
});

test("junk ids in the path are 400, not a database round trip", async () => {
  const { repo } = buildRepo();
  const env = await start(41, "user", repo);
  try {
    const res = await fetch(`${env.url}/portal/student/classes/1%20OR%201=1`);
    assert.equal(res.status, 400);
    assert.equal(((await res.json()) as { code: string }).code, "INVALID_SESSION");
  } finally {
    await env.close();
  }
});

test("validators: ids, absence payloads and claims", () => {
  assert.equal(parsePositiveId("12"), 12);
  assert.equal(parsePositiveId("0"), null);
  assert.equal(parsePositiveId("-3"), null);
  assert.equal(parsePositiveId("1e5"), null);
  assert.equal(parsePositiveId("12abc"), null);

  const absence = validateAbsenceRequest(
    { fromDate: "2026-12-12", toDate: "2026-12-13", reason: "  Fever  " },
    "2026-12-10",
  );
  assert.deepEqual(absence, { batchId: null, fromDate: "2026-12-12", toDate: "2026-12-13", reason: "Fever" });

  const claim = validatePaymentClaim({ method: "NaGaD", amount: "1500", reference: "TRX-99" });
  assert.deepEqual(claim, { method: "nagad", amount: 1500, reference: "TRX-99" });
});

test("feed is newest-first from the student's own rows and honours the limit", () => {
  const items = buildActivityFeed(
    {
      notes: [{ id: 1, title: "Chapter 4 notes", body: "Read pg 40", publishedAt: "2026-12-09" }],
      decisions: [{ id: 2, kind: "absence", status: "approved", at: "2026-12-11", note: null }],
      invoices: [{ id: 3, amount: 3000, dueAt: "2026-12-15", at: "2026-12-01", status: "pending" }],
      tests: [{ id: 4, title: "Weekly test 3", percentage: 72.4, at: "2026-12-08" }],
    },
    2,
  );
  assert.equal(items.length, 2);
  assert.equal(items[0].at, "2026-12-11");
  assert.equal(items[1].at, "2026-12-09");
  assert.equal(items[0].kind, "class");
});
