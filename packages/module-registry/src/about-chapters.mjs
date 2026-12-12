/**
 * about-chapters.mjs: the long-form About page for modules that have one.
 *
 * The default /about page (landing.mjs: aboutBody) is a short, shared template: what the module is, its features, its
 * limits, its FAQ. OKAS needs more than that, so its About page is built from the chapter set below: twelve chapters,
 * each one a real slice of the product (batches, attendance, syllabus, fees, roles, the student app, every screen),
 * with a sticky chapter nav on desktop that collapses to a jump list on mobile.
 *
 * Same rules as the landing pages: static HTML, no script, no web font, no network request. Everything here is data
 * plus small pure render helpers, so the page renders identically in the build, in the Express module host and in the
 * tests. Keep this module dependency-free (no imports from landing.mjs) so it can never create an import cycle.
 */

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** The OKAS mark, inlined (no network request). Gradient ids are prefixed so they cannot clash with a landing page. */
export const OKAS_LOGO_SVG = (size = 28) =>
  `<svg class="ab-mark" width="${size}" height="${size}" viewBox="20 30 160 150" aria-hidden="true" focusable="false"><defs>` +
  `<linearGradient id="abg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2FB872"/><stop offset="1" stop-color="#0E7A4A"/></linearGradient>` +
  `<linearGradient id="aba" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#5FCF2E"/><stop offset="1" stop-color="#B8F23C"/></linearGradient>` +
  `</defs><g fill="none" stroke-width="12" stroke-linejoin="round" stroke-linecap="round">` +
  `<path d="M38 50V138C72 138 90 145 100 162 110 145 128 138 162 138V114M38 50L100 102" stroke="url(#abg)"/>` +
  `<path d="M100 102L158 54M130 50H162V82" stroke="url(#aba)"/></g></svg>`;

/**
 * Twelve chapters. Each chapter: { id (anchor), nav (short label), title (h2), kicker (small label), lead (one line),
 * paras: [string], cards: [{ h, p }], note: string }. Anchors are stable: they are linked from the chapter nav and
 * from the sitemap-less internal links, so do not rename them.
 */
export const ABOUT_CHAPTERS = Object.freeze({
  okas: {
    eyebrow: "About OKAS",
    h1: "OKAS is the coaching-centre module of AYZEN",
    lead:
      "OKAS runs a coaching centre end to end: batches, the class calendar, attendance, syllabus, tests, fees and dues, and the guardians who ask about all of it. Twelve chapters below cover what it does, who can do what, and where the edges are.",
    meta: ["12 chapters", "Owner, teacher, assistant, student", "OKAS runs at okass.ayzen.tech"],
    chapters: [
      {
        id: "what",
        nav: "What is OKAS",
        kicker: "Chapter 01",
        title: "What is OKAS?",
        paras: [
          "OKAS is a coaching-centre management module inside AYZEN. A centre signs up once, gets its own space at okass.ayzen.tech, and from then on every batch, class, student and taka owed lives in one place instead of a register, three spreadsheets and a WhatsApp group.",
          "The unit of work is the batch. A batch has a teacher, a weekly class calendar, a syllabus to get through, students on roll, and a fee plan attached to each student. Everything else in OKAS hangs off that: attendance is per class per student, marks are per test per batch, and a due is a student's fee plan minus what they have paid.",
          "It is one product, not a collection of screens. Marking a class attended updates the presence report and the guardian view; recording a payment clears the due list and the revenue total on the same day.",
        ],
        cards: [
          { h: "Coaching centres", p: "Two to several hundred students, one or more teachers, fees collected monthly or per term." },
          { h: "Teachers and assistants", p: "Take the class, mark attendance, set a test, log a topic done." },
          { h: "Students", p: "Their own portal at /student for class, syllabus, marks, attendance and fees." },
        ],
      },
      {
        id: "features",
        nav: "Features",
        kicker: "Chapter 02",
        title: "Features",
        lead: "Six things OKAS does properly, and does not pretend to do otherwise.",
        paras: [],
        cards: [
          { h: "Batches and class calendar", p: "Create a batch with a teacher, a room, a weekly slot and a start date; the calendar fills itself for the term." },
          { h: "Attendance in one tap", p: "A class sheet for the desk and a mobile view for the teacher walking the room, both writing the same record." },
          { h: "Syllabus progress", p: "Topics per subject, marked done as they are taught, so batch progress is a real number and not a guess." },
          { h: "Tests, marks and marksheet", p: "Set a test against a batch, enter marks, and publish a marksheet the student can open in their portal." },
          { h: "Fees, invoices and dues", p: "A fee plan per student, invoices per period, payments recorded against them, and a due list that sorts itself." },
          { h: "Guardians and messages", p: "Guardian records linked to a student, message templates, and a broadcast log of what was sent and to whom." },
        ],
      },
      {
        id: "batches",
        nav: "Batches and calendar",
        kicker: "Chapter 03",
        title: "Batches, the class calendar and the room",
        paras: [
          "A batch is the spine of the centre: name, subject, teacher, weekly slot, start date and a fee plan. The class calendar is generated from those slots, so a Tuesday-Thursday 6pm batch produces its own classes for the term without anyone typing dates.",
          "Each class carries a status. A class that happened is marked and becomes attendance; a class that did not is cancelled and stays visible as a gap, which is what a parent asking about a missed Tuesday actually wants to see.",
          "Batch progress is derived, not entered. It is the syllabus topics marked done against the topics planned for that batch, which means it cannot drift away from the syllabus screen.",
        ],
        cards: [
          { h: "One batch, one calendar", p: "Weekly slots generate the term's classes; a rescheduled class moves instead of duplicating." },
          { h: "Progress from the syllabus", p: "Topics done over topics planned, per batch, per subject." },
          { h: "Room and teacher on the class", p: "Who is teaching and where, so a clash is visible before the term starts." },
        ],
      },
      {
        id: "attendance",
        nav: "Attendance",
        kicker: "Chapter 04",
        title: "Attendance, presence and the guardian view",
        paras: [
          "Attendance is taken per class. The desk uses the attendance sheet with the whole batch on one screen; a teacher on the move uses the mobile attendance view, one student per row, one tap each. Both write the same record, so a class marked on a phone at 6:10pm is already on the presence report at 6:11pm.",
          "The presence report is the read side: per student, per batch, per period, with the absences listed rather than only counted. That is the report a centre actually prints when a guardian asks why the fee is due and the child missed four classes.",
          "Guardian alerts are queued as a record today; WhatsApp delivery is a later phase. Until it ships, OKAS tells the truth about it: the absence is logged and visible, the automatic message is not sent.",
        ],
        cards: [
          { h: "Desk sheet", p: "Full batch on one screen, present or absent, saved as one class record." },
          { h: "Mobile marking", p: "One student per row, thumb-sized targets, works on a phone in a corridor." },
          { h: "Presence report", p: "Per student and per batch, with the dates of the absences, not just a percentage." },
        ],
        note: "Guardian alerts are queued; WhatsApp delivery is a later phase. Nothing is sent to a guardian automatically today.",
      },
      {
        id: "syllabus",
        nav: "Syllabus and tests",
        kicker: "Chapter 05",
        title: "Syllabus, tests and the marksheet",
        paras: [
          "The syllabus is a list of topics per subject per batch, each one planned, in progress or done. Marking a topic done is the only input; batch progress, the student's syllabus view and the teacher's next-class note all read from it.",
          "A test belongs to a batch. You set the name, the date and the full marks, enter marks per student, and the marksheet is computed from those numbers. There is no separate marksheet to maintain, and no re-typing marks into a second sheet.",
          "Students see their own marks in the portal, per test and as a running view of where they stand. Teachers see the batch. The owner sees both, which is the point of putting it in one system.",
        ],
        cards: [
          { h: "Topics, not chapters of a PDF", p: "Each topic has a state; progress is the ratio, not an opinion." },
          { h: "Marks entry per test", p: "Full marks, per-student entry, saved once and reused by the marksheet." },
          { h: "Marksheet for the student", p: "Visible in /student, per test, with the batch average where it exists." },
        ],
      },
      {
        id: "fees",
        nav: "Fees and dues",
        kicker: "Chapter 06",
        title: "Fees, invoices, dues and expenses",
        paras: [
          "Each student gets a fee plan: an amount, a cycle (monthly or per term) and a start date. OKAS turns that into invoices for the periods that have started, and every payment recorded against an invoice clears part of it. A due is simply the unpaid remainder, which is why the due list needs no maintenance.",
          "Payments are recorded with a date, an amount, a mode and the invoice they settle. The revenue view totals them by period, and the expense side records what the centre spends, so a month's number is income minus expenses rather than a guess from a bank statement.",
          "Discounts are attached to a student's plan, not to an invoice, so a concession survives every period it applies to and shows up in the due calculation instead of being silently forgotten.",
        ],
        cards: [
          { h: "Fee plan per student", p: "Amount, cycle, start date. Invoices follow from it." },
          { h: "Due list that sorts itself", p: "Unpaid remainder per invoice, oldest first, with the guardian on the row." },
          { h: "Revenue and expenses", p: "Collected, spent, and the difference for the period, from the records you entered." },
        ],
        note: "Fees and invoices are owner-only. Assistants handle attendance and students and do not see money.",
      },
      {
        id: "roles",
        nav: "Roles and access",
        kicker: "Chapter 07",
        title: "Roles and access: who can do what",
        paras: [
          "Four roles, and the boundary that matters is money. The owner sees everything: fees, invoices, revenue, expenses, settings and the security page. A teacher sees their batches, takes attendance, marks the syllabus and enters marks. An assistant takes attendance and manages student records, and never sees an invoice. A student sees their own portal and nothing else.",
          "Access is enforced on the server for every route, not hidden in the interface. A screen a role cannot use is a request the API refuses, which is the only version of the rule that survives someone editing a URL.",
          "Sessions are per account and per device, listed on the security page with the option to sign out the others. The developer key lives on its own page and can be rotated without touching anyone's password.",
        ],
        cards: [
          { h: "Owner", p: "Everything, including fees, invoices, revenue, expenses, plan and security." },
          { h: "Teacher", p: "Their batches: calendar, attendance, syllabus, tests and marks." },
          { h: "Assistant", p: "Attendance and student records. No money, ever." },
          { h: "Student", p: "Own class, syllabus, attendance, marks, fees and requests at /student." },
        ],
      },
      {
        id: "student",
        nav: "The student app",
        kicker: "Chapter 08",
        title: "The student portal at /student",
        paras: [
          "Students do not get a second product. They get their own side of the same records: today's class and the next one, the syllabus with what is done and what is coming, their attendance with the dates, their marks per test, and their fees with what is paid and what is due.",
          "They can raise a request from the portal (a doubt about a topic, a re-check of a mark, a question about a fee) and it lands in the centre's request inbox, where it is answered and closed. That is the loop the WhatsApp group used to be, minus the noise.",
          "The portal is the same login system as the centre, scoped to one student. A student cannot see another student's row on any screen, because the query is scoped by the account and not by a parameter in the URL.",
        ],
        cards: [
          { h: "Class and schedule", p: "Today, next class, and the term's calendar for their batch." },
          { h: "Syllabus and progress", p: "What has been taught, what is next, and the batch's progress number." },
          { h: "Marks and attendance", p: "Per test, with the batch average; attendance with the actual dates missed." },
          { h: "Fees and requests", p: "Paid, due, and a way to ask the centre a question that gets answered." },
        ],
      },
      {
        id: "detail",
        nav: "In detail",
        kicker: "Chapter 09",
        title: "OKAS in detail: every screen",
        lead: "What exists today, by area. If a screen is not on this list, it is not in the product yet.",
        paras: [],
        cards: [
          {
            h: "Centre and batches",
            p: "Dashboard, batch list, batch detail, class calendar, batch progress, syllabus, plan tiers, settings.",
          },
          {
            h: "People",
            p: "Student list and profile, guardians, faculty, requests inbox, messages with templates and a broadcast log, notes.",
          },
          {
            h: "Attendance",
            p: "Attendance sheet at the desk, mobile attendance, presence report per student and per batch.",
          },
          {
            h: "Teaching",
            p: "Tests per batch, marks entry, marksheet, student-facing learn and exam views.",
          },
          {
            h: "Money",
            p: "Invoices, due list, payment recording, payment history, revenue by period, expenses, discounts.",
          },
          {
            h: "Account",
            p: "Security with active sessions, privacy, developer key, connectors.",
          },
        ],
        note: "This is the inventory of the coaching and student areas, not a roadmap. Roadmap items are called out as limits in chapter 11.",
      },
      {
        id: "how",
        nav: "How it works",
        kicker: "Chapter 10",
        title: "How OKAS works: a term from setup to marksheet",
        paras: [
          "Setup. Create the centre, add teachers and assistants, set the fee plan tiers. This is a one-time pass and takes an afternoon, not a week.",
          "Then a batch. Name it, pick the subject and teacher, set the weekly slot and the start date, and attach a fee plan. The class calendar for the term exists from that moment.",
          "Then students. Add them one by one or import the roll, link a guardian to each, and the fee plan turns into invoices as the periods start.",
          "Then the term runs. Each class is marked, each topic is ticked off the syllabus, each test gets its marks. The reports are a read of that, not a separate job: presence, batch progress, dues and revenue are all current because the records behind them are current.",
          "Then the term closes. The marksheet is published to the portal, the due list is what is still unpaid, and the revenue view is what came in minus what went out. Nothing needs to be re-entered for the next term except the batches themselves.",
        ],
        cards: [],
      },
      {
        id: "limits",
        nav: "Limits",
        kicker: "Chapter 11",
        title: "Limits and honest notes",
        lead: "What OKAS does not do, written down so nobody finds out the hard way.",
        paras: [],
        cards: [
          { h: "Guardian alerts are queued", p: "Absence records exist and are visible. Automatic WhatsApp delivery to guardians is a later phase and is not live." },
          { h: "One centre per account", p: "A login belongs to one centre. Running two centres means two accounts, not a switcher." },
          { h: "Fees are owner-only", p: "Assistants cannot see or record money. That is deliberate, and it is not configurable today." },
          { h: "No payment gateway", p: "OKAS records payments; it does not collect them. Money moves outside the product and is entered here." },
          { h: "No offline mode", p: "Attendance needs a connection. There is no queue-and-sync for a dead zone." },
          { h: "Marks are per test", p: "There is no weighted grade book or GPA computation across terms." },
        ],
        note: "If a limit above blocks how your centre actually runs, say so in a request from the portal. The list is short on purpose and it does change.",
      },
      {
        id: "faq",
        nav: "FAQ",
        kicker: "Chapter 12",
        title: "Frequently asked questions about OKAS",
        lead: "The questions a centre asks in the first week.",
        paras: [],
        cards: [],
      },
    ],
  },
});

/** Chapter set for a module id, or null when the module uses the shared About template. */
export const aboutChaptersFor = (id) => ABOUT_CHAPTERS[id] || null;
export const hasAboutChapters = (id) => Boolean(ABOUT_CHAPTERS[id]);

/** The sticky chapter nav. Rendered twice (desktop rail + mobile jump list) by the same function. */
export function chapterNav(set, { className = "ab-rail" } = {}) {
  const links = set.chapters
    .map((ch, i) => `<li><a href="#${esc(ch.id)}"><span class="ab-rail-n">${String(i + 1).padStart(2, "0")}</span>${esc(ch.nav)}</a></li>`)
    .join("");
  return `<nav class="${className}" aria-label="About chapters"><p class="ab-rail-t">Chapters</p><ol>${links}</ol></nav>`;
}

/** One chapter as a section. Chapter 12 (FAQ) is rendered by the caller so the <details> markup stays in one place. */
export function chapterSection(ch, index) {
  const cards = (ch.cards || [])
    .map((card) => `<li><h3>${esc(card.h)}</h3><p>${esc(card.p)}</p></li>`)
    .join("");
  const grid = cards ? `<ul class="ab-cards">${cards}</ul>` : "";
  const paras = (ch.paras || []).map((p) => `<p>${esc(p)}</p>`).join("");
  const lead = ch.lead ? `<p class="ab-lead">${esc(ch.lead)}</p>` : "";
  const note = ch.note ? `<p class="ab-note">${esc(ch.note)}</p>` : "";
  return `<section class="ab-ch" id="${esc(ch.id)}" aria-labelledby="${esc(ch.id)}-h">
<p class="ab-kicker">${esc(ch.kicker || `Chapter ${String(index + 1).padStart(2, "0")}`)}</p>
<h2 id="${esc(ch.id)}-h">${esc(ch.title)}</h2>
${lead}${paras}${grid}${note}
</section>`;
}
