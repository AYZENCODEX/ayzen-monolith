import test from "node:test";
import assert from "node:assert/strict";
import {
  isIsoDate, addDays, weekdayOf, isClassDay, todayInDhaka, nextClassDate, classDatesBetween, nthClassDate,
  validateTopicInput, validateNote, parseTopicLines, suggestTarget, canRecordSession, computeProgress,
} from "../src/syllabus.mjs";
import { can } from "../src/roles.mjs";

const SMW = ["sat", "mon", "wed"];

test("dates: strict validation and weekday", () => {
  assert.equal(isIsoDate("2026-12-02"), true);
  assert.equal(isIsoDate("2026-02-30"), false);
  assert.equal(isIsoDate("2026-2-3"), false);
  assert.equal(isIsoDate(20261202), false);
  assert.equal(weekdayOf("2026-12-02"), "wed");
  assert.equal(weekdayOf("2026-12-05"), "sat");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(isClassDay(SMW, "2026-12-03"), false); // Thursday
  assert.throws(() => weekdayOf("nope"), RangeError);
});

test("todayInDhaka rolls the date at 18:00 UTC", () => {
  assert.equal(todayInDhaka(new Date("2026-12-02T17:59:00Z")), "2026-12-02");
  assert.equal(todayInDhaka(new Date("2026-12-02T18:00:00Z")), "2026-12-03");
});

test("class date helpers", () => {
  assert.equal(nextClassDate(SMW, "2026-12-02"), "2026-12-02"); // Wed is a class day, inclusive
  assert.equal(nextClassDate(SMW, "2026-12-03"), "2026-12-05"); // Thu -> Sat
  assert.equal(nextClassDate([], "2026-12-03"), null);
  assert.deepEqual(classDatesBetween(SMW, "2026-12-02", "2026-12-09"), ["2026-12-02", "2026-12-05", "2026-12-07", "2026-12-09"]);
  assert.deepEqual(classDatesBetween(SMW, "2026-12-09", "2026-12-02"), []);
  assert.equal(nthClassDate(SMW, "2026-12-02", 1), "2026-12-02");
  assert.equal(nthClassDate(SMW, "2026-12-02", 4), "2026-12-09");
  assert.equal(nthClassDate([], "2026-12-02", 1), null);
  assert.throws(() => nthClassDate(SMW, "2026-12-02", 0), RangeError);
  assert.throws(() => classDatesBetween(SMW, "2000-01-01", "2026-12-02"), RangeError); // too long a range
});

test("validateTopicInput: defaults, normalising and per-field errors", () => {
  const ok = validateTopicInput({ title: "  Vector   Basics " });
  assert.deepEqual(ok, { ok: true, value: { title: "Vector Basics", plannedClasses: 1, plannedStart: null, status: "pending" } });

  const full = validateTopicInput({ title: "T", plannedClasses: "4", plannedStart: "2026-12-05", status: "in_progress" });
  assert.equal(full.ok, true);
  assert.equal(full.value.plannedClasses, 4);

  const bad = validateTopicInput({ title: " ", plannedClasses: 0, plannedStart: "2026-13-01", status: "finished" });
  assert.equal(bad.ok, false);
  for (const k of ["title", "plannedClasses", "plannedStart", "status"]) assert.ok(bad.errors[k], k);
  assert.ok(validateTopicInput({ title: "x", plannedClasses: 61 }).errors.plannedClasses);
  assert.ok(validateTopicInput({ title: "x", plannedClasses: 1.5 }).errors.plannedClasses);
  assert.ok(validateTopicInput({ title: "x".repeat(161) }).errors.title);
  assert.equal(validateTopicInput(null).ok, false);
});

test("validateNote", () => {
  assert.deepEqual(validateNote("  "), { ok: true, value: null });
  assert.deepEqual(validateNote(undefined), { ok: true, value: null });
  assert.equal(validateNote("a".repeat(501)).ok, false);
  assert.equal(validateNote(5).ok, false);
});

test("parseTopicLines: numbering, bullets, class counts, errors", () => {
  const r = parseTopicLines("1. Vectors | 3\n- Newton's laws, 4 classes\n\n  Work and energy - 2\nHeat", 1);
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.topics, [
    { title: "Vectors", plannedClasses: 3 },
    { title: "Newton's laws", plannedClasses: 4 },
    { title: "Work and energy", plannedClasses: 2 },
    { title: "Heat", plannedClasses: 1 },
  ]);
  // a bare number inside a title is not a class count
  assert.equal(parseTopicLines("Chapter 3 Waves").topics[0].title, "Chapter 3 Waves");
  // default class count is applied
  assert.equal(parseTopicLines("Optics", 2).topics[0].plannedClasses, 2);
  // bad line is reported with its (1-based) line number, good lines still parse
  const bad = parseTopicLines("Ok | 2\nToo many | 99");
  assert.equal(bad.topics.length, 1);
  assert.equal(bad.errors[0].line, 2);
  // limit
  const many = Array.from({ length: 101 }, (_, i) => `T${i}`).join("\n");
  assert.equal(parseTopicLines(many).topics.length, 0);
  assert.equal(parseTopicLines(42).errors.length, 1);
});

test("suggestTarget: first not-done topic by position", () => {
  const t = [
    { id: 3, position: 3, status: "pending" },
    { id: 1, position: 1, status: "done" },
    { id: 2, position: 2, status: "in_progress" },
  ];
  assert.equal(suggestTarget(t), 2);
  assert.equal(suggestTarget(t.map((x) => ({ ...x, status: "done" }))), null);
  assert.equal(suggestTarget([]), null);
});

test("canRecordSession: today or earlier only", () => {
  assert.equal(canRecordSession("2026-12-02", "2026-12-02"), true);
  assert.equal(canRecordSession("2026-12-01", "2026-12-02"), true);
  assert.equal(canRecordSession("2026-12-03", "2026-12-02"), false);
  assert.equal(canRecordSession("garbage", "2026-12-02"), false);
});

const topic = (id, over = {}) => ({ id, position: id, plannedClasses: 2, plannedStart: null, status: "pending", taughtClasses: 0, ...over });

test("progress: weighted by planned classes, partial topics count what was taught", () => {
  const p = computeProgress({
    classDays: SMW, asOf: "2026-12-02",
    topics: [
      topic(1, { plannedClasses: 4, status: "done" }),
      topic(2, { plannedClasses: 4, status: "in_progress", taughtClasses: 2 }),
      topic(3, { plannedClasses: 2 }),
    ],
  });
  assert.equal(p.totalClasses, 10);
  assert.equal(p.doneClasses, 6);
  assert.equal(p.pct, 60);
  assert.equal(p.topicsDone, 1);
  assert.equal(p.remainingClasses, 4);
  assert.deepEqual(p.perTopic.map((x) => x.pct), [100, 50, 0]);
  // taught more than planned never goes over 100%
  const over = computeProgress({ classDays: SMW, asOf: "2026-12-02", topics: [topic(1, { taughtClasses: 5 })] });
  assert.equal(over.pct, 100);
});

test("progress: empty and unscheduled syllabi", () => {
  const empty = computeProgress({ classDays: SMW, asOf: "2026-12-02", topics: [] });
  assert.equal(empty.pace, "empty");
  assert.equal(empty.pct, 0);
  assert.equal(empty.expectedPct, null);

  const none = computeProgress({ classDays: SMW, asOf: "2026-12-02", topics: [topic(1), topic(2)] });
  assert.equal(none.pace, "unscheduled"); // first topic has no start date, so nothing can be scheduled
  assert.equal(none.expectedPct, null);
  assert.equal(none.unscheduledTopics, 2);
});

test("progress: schedule chains topics after each other on class days", () => {
  // Topic 1 starts Sat 2026-12-05, 2 classes (Sat, Mon). Topic 2 has no date -> next class day Wed 12-09, 2 classes (Wed, Sat).
  const topics = [topic(1, { plannedStart: "2026-12-05" }), topic(2)];
  const p = computeProgress({ classDays: SMW, asOf: "2026-12-07", topics });
  assert.equal(p.perTopic[0].startDate, "2026-12-05");
  assert.equal(p.perTopic[0].endDate, "2026-12-07");
  assert.equal(p.perTopic[1].startDate, "2026-12-09");
  assert.equal(p.perTopic[1].endDate, "2026-12-12");
  assert.equal(p.perTopic[0].expectedClasses, 2); // Sat + Mon both passed
  assert.equal(p.perTopic[1].expectedClasses, 0);
  assert.equal(p.expectedPct, 50);
  assert.equal(p.unscheduledTopics, 0);
});

test("progress: a planned start on a non-class day begins at the next class day", () => {
  const p = computeProgress({ classDays: SMW, asOf: "2026-12-10", topics: [topic(1, { plannedStart: "2026-12-03" })] }); // Thu
  assert.equal(p.perTopic[0].startDate, "2026-12-05");
});

test("progress: ahead / on track / behind (5% band)", () => {
  const sched = (over) => [
    topic(1, { plannedClasses: 10, plannedStart: "2026-12-05", ...over }),
  ];
  // asOf 2026-12-23 -> class days from Sat 12-05: 5,7,9,12,14,16,19,21,23 = 9 classes expected of 10
  const base = { classDays: SMW, asOf: "2026-12-23" };
  assert.equal(computeProgress({ ...base, topics: sched({ taughtClasses: 9, status: "in_progress" }) }).pace, "on_track");
  assert.equal(computeProgress({ ...base, topics: sched({ taughtClasses: 4, status: "in_progress" }) }).pace, "behind");
  assert.equal(computeProgress({ ...base, topics: sched({ status: "done" }) }).pace, "ahead");
  const behind = computeProgress({ ...base, topics: sched({ taughtClasses: 4, status: "in_progress" }) });
  assert.equal(behind.aheadClasses, -5);
  assert.equal(behind.expectedPct, 90);
  // 1 class off out of 10 is 10% -> still reported
  assert.equal(computeProgress({ ...base, topics: sched({ taughtClasses: 8, status: "in_progress" }) }).pace, "behind");
});

test("progress: before the first planned class nothing is expected", () => {
  const p = computeProgress({ classDays: SMW, asOf: "2026-12-01", topics: [topic(1, { plannedStart: "2026-12-05" })] });
  assert.equal(p.expectedPct, 0);
  assert.equal(p.pace, "on_track");
});

test("progress: unscheduled topics are left out of the pace comparison", () => {
  // Topic 1 has no date and nothing before it -> unscheduled. Topic 2 is dated and 1 of 2 classes behind... on time here.
  const p = computeProgress({
    classDays: SMW, asOf: "2026-12-07",
    topics: [topic(1, { taughtClasses: 0 }), topic(2, { plannedStart: "2026-12-05", taughtClasses: 2, status: "in_progress" })],
  });
  assert.equal(p.unscheduledTopics, 1);
  assert.equal(p.perTopic[0].expectedClasses, null);
  assert.equal(p.expectedPct, 100); // only the scheduled topic counts: Sat + Mon passed, 2 of 2
  assert.equal(p.pace, "on_track"); // the untaught unscheduled topic does not make the batch "behind"
  assert.equal(p.pct, 50); // but it still counts in overall syllabus %
});

test("progress: bad asOf is rejected", () => {
  assert.throws(() => computeProgress({ classDays: SMW, asOf: "yesterday", topics: [] }), RangeError);
});

test("permissions: syllabus writes are owner-only, reads use batches.view", () => {
  assert.equal(can("owner", "syllabus.manage"), true);
  assert.equal(can("assistant", "syllabus.manage"), false);
  assert.equal(can("assistant", "batches.view"), true);
});
