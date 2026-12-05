/**
 * Student portal — Okass coaching.
 *
 * Every request this page makes is self-scoped on the server: the API resolves
 * the student from the Bearer token and never accepts a student id from here.
 * The UI therefore cannot "ask for" another student; it only renders what the
 * backend already decided this account may see.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { getApiBase } from "@/lib/api-base";
import { redeemStudentLinkCode } from "@/lib/student-link-api";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AlertCircle,
  BookOpen,
  CalendarCheck,
  CalendarX,
  ClipboardList,
  FileText,
  GraduationCap,
  Loader2,
  Receipt,
  RefreshCw,
  TrendingUp,
  Wallet,
} from "lucide-react";

const BASE = getApiBase();

// ─── Response types (mirror portal-authz.ts) ─────────────────────────────────

interface StudentIdentity {
  studentId: number;
  studentCode: string;
  fullName: string;
  guardianName: string | null;
  guardianPhone: string | null;
  batchName: string | null;
  programName: string | null;
  enrolledOn: string | null;
  isActive: boolean;
}

interface AttendanceSummary {
  totalClasses: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  attendanceRate: number;
  absenceCount: number;
}

interface AttendanceRecord {
  id: number;
  classDate: string;
  subject: string | null;
  status: "present" | "absent" | "late" | "excused";
  remarks: string | null;
}

interface TestResult {
  id: number;
  subject: string | null;
  title: string;
  testDate: string;
  marksObtained: number;
  marksTotal: number;
  teacherRemarks: string | null;
  percentage: number;
}

interface SyllabusRow {
  id: number;
  subject: string;
  chapter: string;
  status: "not_started" | "in_progress" | "completed";
  completionPct: number;
  updatedAt: string;
}

interface Note {
  id: number;
  subject: string | null;
  title: string;
  body: string;
  author: string;
  publishedAt: string;
}

interface InvoicePayment {
  id: number;
  amount: number;
  paidAt: string;
  method: string | null;
  reference: string | null;
}

interface Invoice {
  id: number;
  invoiceNumber: string;
  issuedAt: string;
  dueAt: string;
  currency: string;
  total: number;
  amountPaid: number;
  balance: number;
  overdue: boolean;
  status: "draft" | "unpaid" | "partial" | "paid" | "void";
  description: string | null;
  payments: InvoicePayment[];
}

interface Overview {
  profile: StudentIdentity;
  attendance: AttendanceSummary;
  tests: { averagePercentage: number; count: number; latest: TestResult | null };
  syllabus: {
    chapters: number;
    completed: number;
    inProgress: number;
    notStarted: number;
    overallCompletion: number;
  };
  dues: { currency: string; outstanding: number; overdue: number; openInvoices: number };
  notesCount: number;
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function money(amount: number, currency = "BDT") {
  const value = Number.isFinite(amount) ? amount : 0;
  const formatted = value.toLocaleString("en-US", {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return currency === "BDT" ? `৳${formatted}` : `${currency} ${formatted}`;
}

function day(value: string) {
  const d = new Date(`${value}T00:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

const STATUS_STYLE: Record<string, string> = {
  present: "bg-emerald-500/10 text-emerald-600 border-emerald-500/25",
  absent: "bg-rose-500/10 text-rose-600 border-rose-500/25",
  late: "bg-amber-500/10 text-amber-600 border-amber-500/25",
  excused: "bg-sky-500/10 text-sky-600 border-sky-500/25",
};

const INVOICE_STYLE: Record<string, string> = {
  paid: "bg-emerald-500/10 text-emerald-600 border-emerald-500/25",
  partial: "bg-amber-500/10 text-amber-600 border-amber-500/25",
  unpaid: "bg-rose-500/10 text-rose-600 border-rose-500/25",
  void: "bg-muted text-muted-foreground border-border",
  draft: "bg-muted text-muted-foreground border-border",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge variant="outline" className={cn("capitalize font-medium", STATUS_STYLE[status])}>
      {status}
    </Badge>
  );
}

function EmptyState({ icon: Icon, title, hint }: { icon: any; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border/70 px-6 py-14 text-center">
      <Icon className="h-8 w-8 text-muted-foreground/60" />
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-sm text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  sub,
  tone = "primary",
}: {
  icon: any;
  label: string;
  value: string;
  sub?: string;
  tone?: "primary" | "rose" | "amber" | "sky";
}) {
  const tones: Record<string, string> = {
    primary: "from-primary/15 to-primary/0 text-primary",
    rose: "from-rose-500/15 to-rose-500/0 text-rose-500",
    amber: "from-amber-500/15 to-amber-500/0 text-amber-500",
    sky: "from-sky-500/15 to-sky-500/0 text-sky-500",
  };
  return (
    <Card className="relative overflow-hidden border-border/70">
      <div className={cn("pointer-events-none absolute inset-0 bg-gradient-to-br", tones[tone])} />
      <CardContent className="relative p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            <p className="mt-1 text-2xl font-semibold tabular-nums leading-tight">{value}</p>
            {sub ? <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{sub}</p> : null}
          </div>
          <span className="rounded-lg bg-background/70 p-2 shadow-sm">
            <Icon className={cn("h-4 w-4", tones[tone].split(" ").pop())} />
          </span>
        </div>
      </CardContent>
    </Card>
  );
}

// ─── Page ───────────────────────────────────────────────────────────────────

/**
 * Shown only while this account has no student record. The code is typed here,
 * posted once, and never stored in the browser: the server binds the account to
 * the student the code was minted for, so there is nothing to choose here.
 */
function LinkStudentCard({ onLinked }: { onLinked: () => void }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = code.trim();
    if (!clean) return;
    setBusy(true);
    setError(null);
    try {
      await redeemStudentLinkCode(clean);
      setCode("");
      onLinked();
    } catch (err: any) {
      setError(
        err?.code === "ATTEMPTS_THROTTLED" || err?.code === "RATE_LIMITED"
          ? err.message
          : err?.message && err?.status && err.status < 500
            ? err.message
            : "Could not link right now. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="w-full text-left">
      <CardHeader>
        <CardTitle className="text-base">Link your student account</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Ask the Okass office for a link code, then enter it here. Each code works once and expires.
        </p>
        <form onSubmit={submit} className="space-y-3">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="XXXX-XXXX-XXXX-XXXX"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            inputMode="text"
            maxLength={23}
            aria-label="Student link code"
            disabled={busy}
          />
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <Button type="submit" className="w-full" disabled={busy || code.trim().length === 0}>
            {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Link account
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

export default function StudentPortalPage() {
  const { token } = useAuth() as any;
  const [overview, setOverview] = useState<Overview | null>(null);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [tests, setTests] = useState<TestResult[]>([]);
  const [syllabus, setSyllabus] = useState<SyllabusRow[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<{ code: string; message: string } | null>(null);

  const get = useCallback(
    async (path: string) => {
      const res = await fetch(`${BASE}/api/portal/student/${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw Object.assign(new Error(body.error ?? `request_failed_${res.status}`), {
          code: body.code ?? String(res.status),
          status: res.status,
          solution: body.solution as string | undefined,
        });
      }
      return res.json();
    },
    [token],
  );

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const [ov, at, ts, sy, nt, inv] = await Promise.all([
        get("overview"),
        get("attendance?limit=120"),
        get("tests"),
        get("syllabus"),
        get("notes"),
        get("invoices"),
      ]);
      setOverview(ov);
      setAttendance(at.records ?? []);
      setTests(ts.tests ?? []);
      setSyllabus(sy.syllabus ?? []);
      setNotes(nt.notes ?? []);
      setInvoices(inv.invoices ?? []);
    } catch (err: any) {
      setError({
        code: err?.code ?? "PORTAL_UNAVAILABLE",
        message:
          err?.code === "NO_STUDENT_RECORD"
            ? "This account is not linked to a student record yet. Enter the link code the Okass office gave you."
            : err?.status === 401
              ? "Your session expired. Please sign in again."
              : "Could not load your portal right now.",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [get, token]);

  useEffect(() => {
    load();
  }, [load]);

  const syllabusBySubject = useMemo(() => {
    const map = new Map<string, SyllabusRow[]>();
    for (const row of syllabus) {
      const list = map.get(row.subject) ?? [];
      list.push(row);
      map.set(row.subject, list);
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [syllabus]);

  if (loading) {
    return (
      <div className="mx-auto w-full max-w-6xl space-y-4 px-4 py-6 sm:px-6">
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    );
  }

  if (error) {
    if (error.code === "NO_STUDENT_RECORD") {
      return (
        <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center gap-4 px-4">
          <GraduationCap className="h-10 w-10 text-primary" />
          <div className="space-y-1 text-center">
            <p className="text-base font-semibold">Student portal</p>
            <p className="text-sm text-muted-foreground">{error.message}</p>
          </div>
          <LinkStudentCard
            onLinked={() => {
              setLoading(true);
              load();
            }}
          />
        </div>
      );
    }
    return (
      <div className="mx-auto flex min-h-[60vh] w-full max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
        <AlertCircle className="h-10 w-10 text-amber-500" />
        <p className="text-base font-semibold">Student portal</p>
        <p className="text-sm text-muted-foreground">{error.message}</p>
        <p className="text-[11px] uppercase tracking-wide text-muted-foreground/70">{error.code}</p>
        <Button variant="outline" size="sm" onClick={() => { setLoading(true); load(); }}>
          <RefreshCw className="mr-2 h-4 w-4" /> Try again
        </Button>
      </div>
    );
  }

  if (!overview) return null;

  const { profile, attendance: att, tests: testStats, syllabus: syl, dues } = overview;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:px-6 lg:py-8">
      {/* Identity header — Okass branding */}
      <div className="relative overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-primary/5 to-transparent p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm sm:h-14 sm:w-14">
              <GraduationCap className="h-6 w-6 sm:h-7 sm:w-7" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-primary">
                Okass student portal
              </p>
              <h1 className="truncate text-xl font-semibold sm:text-2xl">{profile.fullName}</h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                <span className="font-mono">{profile.studentCode}</span>
                {profile.batchName ? <span>{profile.batchName}</span> : null}
                {profile.programName ? <span>{profile.programName}</span> : null}
                {profile.enrolledOn ? <span>since {day(profile.enrolledOn)}</span> : null}
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="self-start bg-background/60 sm:self-auto"
            disabled={refreshing}
            onClick={() => { setRefreshing(true); load(); }}
          >
            {refreshing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
            Refresh
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard
          icon={CalendarCheck}
          label="Attendance"
          value={`${att.attendanceRate}%`}
          sub={`${att.present + att.late}/${att.totalClasses} classes attended`}
        />
        <KpiCard
          icon={CalendarX}
          label="Absences"
          value={String(att.absenceCount)}
          sub={att.late ? `${att.late} late, ${att.excused} excused` : `${att.excused} excused`}
          tone="rose"
        />
        <KpiCard
          icon={TrendingUp}
          label="Test average"
          value={`${testStats.averagePercentage}%`}
          sub={
            testStats.latest
              ? `Latest: ${testStats.latest.title} · ${testStats.latest.percentage}%`
              : `${testStats.count} tests recorded`
          }
          tone="sky"
        />
        <KpiCard
          icon={Wallet}
          label="Dues"
          value={money(dues.outstanding, dues.currency)}
          sub={
            dues.overdue > 0
              ? `${money(dues.overdue, dues.currency)} overdue`
              : dues.openInvoices > 0
                ? `${dues.openInvoices} open invoice${dues.openInvoices === 1 ? "" : "s"}`
                : "All clear"
          }
          tone={dues.overdue > 0 ? "amber" : "primary"}
        />
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="mb-3 flex w-full flex-wrap justify-start gap-1 bg-muted/50 p-1">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="attendance">Attendance</TabsTrigger>
          <TabsTrigger value="tests">Tests</TabsTrigger>
          <TabsTrigger value="syllabus">Syllabus</TabsTrigger>
          <TabsTrigger value="notes">
            Notes
            {notes.length > 0 ? (
              <span className="ml-1.5 rounded-full bg-primary/15 px-1.5 text-[10px] font-semibold text-primary">
                {notes.length}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="invoices">Invoices</TabsTrigger>
        </TabsList>

        {/* Overview */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <BookOpen className="h-4 w-4 text-primary" /> Syllabus progress
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-end justify-between">
                  <p className="text-3xl font-semibold tabular-nums">{syl.overallCompletion}%</p>
                  <p className="text-xs text-muted-foreground">
                    {syl.completed}/{syl.chapters} chapters done
                  </p>
                </div>
                <Progress value={syl.overallCompletion} className="h-2" />
                <div className="flex flex-wrap gap-2 text-[11px]">
                  <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/25">
                    {syl.completed} completed
                  </Badge>
                  <Badge variant="outline" className="bg-amber-500/10 text-amber-600 border-amber-500/25">
                    {syl.inProgress} in progress
                  </Badge>
                  <Badge variant="outline" className="bg-muted text-muted-foreground">
                    {syl.notStarted} not started
                  </Badge>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Receipt className="h-4 w-4 text-primary" /> Payments
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-end justify-between">
                  <p className="text-3xl font-semibold tabular-nums">
                    {money(dues.outstanding, dues.currency)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {dues.openInvoices} open · {invoices.length} total
                  </p>
                </div>
                <div
                  className={cn(
                    "rounded-lg border px-3 py-2 text-xs",
                    dues.overdue > 0
                      ? "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                      : "border-border/70 bg-muted/40 text-muted-foreground",
                  )}
                >
                  {dues.overdue > 0
                    ? `${money(dues.overdue, dues.currency)} is past due. Please contact the office.`
                    : dues.outstanding > 0
                      ? "No overdue amount. See the Invoices tab for details."
                      : "No outstanding dues."}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm">
                <ClipboardList className="h-4 w-4 text-primary" /> Recent tests
              </CardTitle>
            </CardHeader>
            <CardContent>
              {tests.length === 0 ? (
                <EmptyState icon={ClipboardList} title="No tests yet" hint="Test results appear here as soon as your teacher publishes them." />
              ) : (
                <ul className="divide-y divide-border/60">
                  {tests.slice(0, 5).map((t) => (
                    <li key={t.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{t.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {t.subject ? `${t.subject} · ` : ""}
                          {day(t.testDate)}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {t.marksObtained}/{t.marksTotal}
                        </span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "tabular-nums",
                            t.percentage >= 70
                              ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600"
                              : t.percentage >= 40
                                ? "border-amber-500/25 bg-amber-500/10 text-amber-600"
                                : "border-rose-500/25 bg-rose-500/10 text-rose-600",
                          )}
                        >
                          {t.percentage}%
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Attendance */}
        <TabsContent value="attendance" className="space-y-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Attendance record</CardTitle>
            </CardHeader>
            <CardContent>
              {attendance.length === 0 ? (
                <EmptyState icon={CalendarCheck} title="No classes logged" hint="Attendance shows up once your teacher marks a class." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[420px] text-sm">
                    <thead>
                      <tr className="border-b border-border/70 text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                        <th className="py-2 pr-3 font-medium">Date</th>
                        <th className="py-2 pr-3 font-medium">Subject</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 font-medium">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {attendance.map((row) => (
                        <tr key={row.id} className="border-b border-border/40 last:border-0">
                          <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums">{day(row.classDate)}</td>
                          <td className="py-2.5 pr-3">{row.subject ?? "—"}</td>
                          <td className="py-2.5 pr-3"><StatusBadge status={row.status} /></td>
                          <td className="py-2.5 text-xs text-muted-foreground">{row.remarks ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tests */}
        <TabsContent value="tests" className="space-y-3">
          {tests.length === 0 ? (
            <EmptyState icon={ClipboardList} title="No test results" hint="Nothing published to your record yet." />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {tests.map((t) => (
                <Card key={t.id}>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{t.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {[t.subject, day(t.testDate)].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 tabular-nums",
                          t.percentage >= 70
                            ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600"
                            : t.percentage >= 40
                              ? "border-amber-500/25 bg-amber-500/10 text-amber-600"
                              : "border-rose-500/25 bg-rose-500/10 text-rose-600",
                        )}
                      >
                        {t.percentage}%
                      </Badge>
                    </div>
                    <Progress value={Math.min(100, t.percentage)} className="h-1.5" />
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {t.marksObtained} out of {t.marksTotal}
                    </p>
                    {t.teacherRemarks ? (
                      <p className="rounded-lg bg-muted/50 px-2.5 py-2 text-xs leading-relaxed text-muted-foreground">
                        {t.teacherRemarks}
                      </p>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* Syllabus */}
        <TabsContent value="syllabus" className="space-y-4">
          {syllabusBySubject.length === 0 ? (
            <EmptyState icon={BookOpen} title="Syllabus not shared yet" hint="Your teacher will publish chapter progress here." />
          ) : (
            syllabusBySubject.map(([subject, rows]) => {
              const pct = Math.round((rows.reduce((s, r) => s + r.completionPct, 0) / rows.length) * 10) / 10;
              return (
                <Card key={subject}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-3">
                      <CardTitle className="text-sm">{subject}</CardTitle>
                      <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
                    </div>
                    <Progress value={pct} className="mt-2 h-1.5" />
                  </CardHeader>
                  <CardContent className="pt-0">
                    <ul className="divide-y divide-border/50">
                      {rows.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                          <span className="min-w-0 truncate text-sm">{r.chapter}</span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "shrink-0 text-[11px] capitalize",
                              r.status === "completed"
                                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-600"
                                : r.status === "in_progress"
                                  ? "border-amber-500/25 bg-amber-500/10 text-amber-600"
                                  : "border-border bg-muted text-muted-foreground",
                            )}
                          >
                            {r.status.replace("_", " ")} · {r.completionPct}%
                          </Badge>
                        </li>
                      ))}
                    </ul>
                  </CardContent>
                </Card>
              );
            })
          )}
        </TabsContent>

        {/* Notes */}
        <TabsContent value="notes" className="space-y-3">
          {notes.length === 0 ? (
            <EmptyState icon={FileText} title="No notes yet" hint="Notes your teacher publishes to you will appear here." />
          ) : (
            notes.map((n) => (
              <Card key={n.id}>
                <CardContent className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium">{n.title}</p>
                    <span className="text-[11px] text-muted-foreground">
                      {n.subject ? `${n.subject} · ` : ""}
                      {new Date(n.publishedAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{n.body}</p>
                  <p className="text-[11px] text-muted-foreground/70">— {n.author}</p>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Invoices */}
        <TabsContent value="invoices" className="space-y-3">
          {invoices.length === 0 ? (
            <EmptyState icon={Receipt} title="No invoices" hint="Invoices raised by the office will show up here." />
          ) : (
            invoices.map((inv) => (
              <Card key={inv.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-medium">{inv.invoiceNumber}</p>
                      <p className="text-xs text-muted-foreground">
                        Issued {day(inv.issuedAt)} · Due {day(inv.dueAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {inv.overdue ? (
                        <Badge variant="outline" className="border-rose-500/25 bg-rose-500/10 text-rose-600">
                          overdue
                        </Badge>
                      ) : null}
                      <Badge variant="outline" className={cn("capitalize", INVOICE_STYLE[inv.status])}>
                        {inv.status}
                      </Badge>
                    </div>
                  </div>

                  {inv.description ? (
                    <p className="text-xs text-muted-foreground">{inv.description}</p>
                  ) : null}

                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-3 text-center">
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Total</p>
                      <p className="text-sm font-semibold tabular-nums">{money(inv.total, inv.currency)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Paid</p>
                      <p className="text-sm font-semibold tabular-nums text-emerald-600">{money(inv.amountPaid, inv.currency)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">Balance</p>
                      <p className={cn("text-sm font-semibold tabular-nums", inv.balance > 0 ? "text-rose-600" : "text-emerald-600")}>
                        {money(inv.balance, inv.currency)}
                      </p>
                    </div>
                  </div>

                  {inv.payments.length > 0 ? (
                    <div className="space-y-1">
                      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Payments</p>
                      {inv.payments.map((p) => (
                        <div key={p.id} className="flex items-center justify-between text-xs text-muted-foreground">
                          <span>
                            {day(p.paidAt)}
                            {p.method ? ` · ${p.method}` : ""}
                            {p.reference ? ` · ${p.reference}` : ""}
                          </span>
                          <span className="tabular-nums">{money(p.amount, inv.currency)}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      <p className="pt-2 text-center text-[11px] text-muted-foreground/60">
        You are viewing your own record only. If something looks wrong, contact the Okass office.
      </p>
    </div>
  );
}
