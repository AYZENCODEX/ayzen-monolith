import { lazy, Suspense, type ReactNode } from "react";
import { Redirect, useLocation } from "wouter";
import { ErrorBoundary } from "@/components/error-boundary";
import { GateSkeleton, RouteSkeleton } from "@/components/coaching/okas/skeleton";
import { NAV, can, type NavItem } from "@ayzen/coaching-core";
import { CoachingShell, useCoachingMe } from "@/components/coaching/coaching-shell";
const BatchDashboard = lazy(() => import("./batches"));
const BatchCreate = lazy(() => import("./batch-create"));
const BatchEdit = lazy(() => import("./batch-edit"));
const StudentList = lazy(() => import("./students"));
const StudentEnroll = lazy(() => import("./student-enroll"));
const StudentDetail = lazy(() => import("./student-detail"));
const StudentEdit = lazy(() => import("./student-edit"));
const BatchProgress = lazy(() => import("./batch-progress"));
const BatchSyllabus = lazy(() => import("./batch-syllabus"));
const PresenceToday = lazy(() => import("./presence-today"));
const AttendanceSheet = lazy(() => import("./attendance-sheet"));
const PresenceReport = lazy(() => import("./presence-report"));
const PaymentsBatch = lazy(() => import("./payments-batch"));
const PaymentsRecord = lazy(() => import("./payments-record"));
const DueList = lazy(() => import("./due-list"));
const VerifyRequests = lazy(() => import("./verify-requests"));
const Invoices = lazy(() => import("./invoices"));
const TestEntry = lazy(() => import("./test-entry"));
const ProgressReport = lazy(() => import("./progress-report"));
const ConsoleDashboard = lazy(() => import("./console"));
const MessageLog = lazy(() => import("./message-log"));
const Guardians = lazy(() => import("./guardians"));
const GuardianDetail = lazy(() => import("./guardian-detail"));
const CoachingSettings = lazy(() => import("./settings"));
const ClassCalendar = lazy(() => import("./calendar"));
const Notes = lazy(() => import("./notes"));
const Subscription = lazy(() => import("./subscription"));
const Privacy = lazy(() => import("./privacy"));
const MobileRegister = lazy(() => import("./mobile-attendance"));
const BatchDetail = lazy(() => import("./batch-detail"));
const Student360 = lazy(() => import("./student-360"));
const BatchMerge = lazy(() => import("./batch-merge"));
const Requests = lazy(() => import("./requests"));
const PlanTiers = lazy(() => import("./plan-tiers"));
const AdminPortal = lazy(() => import("./admin-portal"));
const Teachers = lazy(() => import("./teachers"));
const PaymentsHistory = lazy(() => import("./payments-history"));
const PaymentsRevenue = lazy(() => import("./payments-revenue"));
const Inbox = lazy(() => import("./inbox"));
const Discounts = lazy(() => import("./discounts"));
const Expenses = lazy(() => import("./expenses"));
const MessageTemplates = lazy(() => import("./message-templates"));
const MessageBroadcast = lazy(() => import("./message-broadcast"));
const TestsSchedule = lazy(() => import("./tests-schedule"));
const TestsResults = lazy(() => import("./tests-results"));
const TeacherDetail = lazy(() => import("./teacher-detail"));
const SecurityPage = lazy(() => import("./security"));
const DeveloperKeyPage = lazy(() => import("./developer-key"));
const ConnectorsPage = lazy(() => import("./connectors"));
const PaymentMethodPage = lazy(() => import("./payment-method"));
import { BatchFrame, MessagesFrame, StudentFrame, TeacherFrame, TestsFrame } from "@/components/coaching/detail-frame";
import { PaymentsFrame } from "@/components/coaching/payments-frame";

function flatten(items: readonly NavItem[]): NavItem[] {
  return items.flatMap((i) => (i.children ? flatten(i.children) : [i]));
}

function Forbidden() {
  return <p className="text-sm text-muted-foreground">You do not have access to this page.</p>;
}

/** Page guard: the API enforces permissions too, this just avoids showing a dead form. */
function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const me = useCoachingMe().data;
  // /coaching/me still in flight: hold the pane with a skeleton instead of collapsing it.
  if (!me || !("role" in me)) return <GateSkeleton />;
  return can(me.role, permission) ? <>{children}</> : <Forbidden />;
}

/** One page for every /coaching/* path. Phases 1A-4A wire batches, students, syllabus, attendance, the presence report and payments (batch collection, due list, verify, invoices); the rest stay placeholders. */
export default function CoachingPage() {
  const [location] = useLocation();
  const meNow = useCoachingMe().data;
  // /coaching is the module home (registry homePath) — send people to the first page their role can open.
  if (location === "/coaching" || location === "/coaching/") {
    if (!meNow || !("role" in meNow)) return <CoachingShell title="OKAS">{null}</CoachingShell>;
    const first = flatten(NAV).find((i) => i.path && can(meNow.role, i.permission));
    return <Redirect to={first?.path ?? "/coaching/console"} />;
  }
  if (location === "/coaching/batches/payment") return <Redirect to="/coaching/payments" />;
  const batchEdit = /^\/coaching\/batches\/edit\/(\d+)$/.exec(location);
  const studentView = /^\/coaching\/students\/view\/(\d+)$/.exec(location);
  const studentEdit = /^\/coaching\/students\/edit\/(\d+)$/.exec(location);
  const sheet = /^\/coaching\/presence\/batch\/(\d+)$/.exec(location);
  const syllabus = /^\/coaching\/batches\/syllabus\/(\d+)$/.exec(location);
  const batchView = /^\/coaching\/batches\/view\/(\d+)$/.exec(location);
  const student360 = /^\/coaching\/students\/360\/(\d+)$/.exec(location);
  const teacherView = /^\/coaching\/teachers\/(\d+)(?:\/(students|info|pay))?$/.exec(location);
  const guardianView = /^\/coaching\/guardians\/view\/([^/]+)$/.exec(location);
  const sheetRoute = sheet;
  void sheetRoute;
  const item = flatten(NAV).find((i) => i.path === location);
  const title = location === "/coaching/calendar" ? "Class calendar" : location === "/coaching/m/attendance" ? "Register" : sheet ? "Attendance" : syllabus ? "Syllabus" : batchEdit ? "Edit Batch" : studentView || student360 ? "Student" : batchView ? "Batch" : location === "/coaching/batches/merge" ? "Merge" : location === "/coaching/requests" ? "Requests" : location === "/coaching/plans" ? "Plans" : location === "/coaching/admin" ? "Admin" : location === "/coaching/inbox" ? "Inbox" : location === "/coaching/security" ? "Security" : location === "/coaching/developer" ? "Developer Key" : location === "/coaching/connectors" ? "Connector" : location === "/coaching/payments/method" ? "Payment Method" : teacherView ? "Teacher" : guardianView ? "Guardian" : location === "/coaching/teachers" ? "Teachers" : studentEdit ? "Edit Student" : (item?.label ?? "Coaching");

  let body: ReactNode;
  if (location === "/coaching/batches") body = <RequirePermission permission="batches.view"><BatchDashboard /></RequirePermission>;
  else if (location === "/coaching/batches/new") body = <RequirePermission permission="batches.manage"><BatchCreate /></RequirePermission>;
  else if (location === "/coaching/batches/progress") body = <RequirePermission permission="batches.view"><BatchProgress /></RequirePermission>;
  else if (location === "/coaching/presence") body = <RequirePermission permission="presence.mark"><PresenceToday /></RequirePermission>;
  else if (location === "/coaching/presence/report") body = <RequirePermission permission="presence.view"><PresenceReport /></RequirePermission>;
  else if (location === "/coaching/payments") body = <PaymentsFrame><RequirePermission permission="payments.view"><PaymentsBatch /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/history") body = <PaymentsFrame><RequirePermission permission="payments.view"><PaymentsHistory /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/revenue") body = <PaymentsFrame><RequirePermission permission="payments.view"><PaymentsRevenue /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/record") body = <PaymentsFrame><RequirePermission permission="payments.view"><PaymentsRecord /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/due") body = <PaymentsFrame><RequirePermission permission="payments.view"><DueList /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/verify") body = <PaymentsFrame><RequirePermission permission="payments.verify"><VerifyRequests /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/invoices") body = <PaymentsFrame><RequirePermission permission="payments.view"><Invoices /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/students/tests") body = <TestsFrame><RequirePermission permission="tests.enter"><TestEntry /></RequirePermission></TestsFrame>;
  else if (location === "/coaching/tests") body = <TestsFrame><RequirePermission permission="students.view"><TestsSchedule /></RequirePermission></TestsFrame>;
  else if (location === "/coaching/tests/results") body = <TestsFrame><RequirePermission permission="students.view"><TestsResults /></RequirePermission></TestsFrame>;
  else if (location === "/coaching/payments/discounts") body = <PaymentsFrame><RequirePermission permission="payments.view"><Discounts /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/payments/expenses") body = <PaymentsFrame><RequirePermission permission="payments.view"><Expenses /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/messages/templates") body = <MessagesFrame><RequirePermission permission="guardian.view"><MessageTemplates /></RequirePermission></MessagesFrame>;
  else if (location === "/coaching/messages/broadcast") body = <MessagesFrame><RequirePermission permission="settings.manage"><MessageBroadcast /></RequirePermission></MessagesFrame>;
  else if (location === "/coaching/students/progress") body = <RequirePermission permission="students.view"><ProgressReport /></RequirePermission>;
  else if (location === "/coaching/console") body = <RequirePermission permission="console.view"><ConsoleDashboard /></RequirePermission>;
  else if (location === "/coaching/guardians") body = <RequirePermission permission="guardian.view"><Guardians /></RequirePermission>;
  else if (location === "/coaching/calendar") body = <RequirePermission permission="batches.view"><ClassCalendar /></RequirePermission>;
  else if (location === "/coaching/m/attendance") body = <RequirePermission permission="presence.mark"><MobileRegister /></RequirePermission>;
  else if (location === "/coaching/settings") body = <RequirePermission permission="settings.manage"><CoachingSettings /></RequirePermission>;
  else if (location === "/coaching/security") body = <RequirePermission permission="settings.manage"><SecurityPage /></RequirePermission>;
  else if (location === "/coaching/developer") body = <RequirePermission permission="settings.manage"><DeveloperKeyPage /></RequirePermission>;
  else if (location === "/coaching/connectors") body = <RequirePermission permission="settings.manage"><ConnectorsPage /></RequirePermission>;
  else if (location === "/coaching/payments/method") body = <PaymentsFrame><RequirePermission permission="payments.view"><PaymentMethodPage /></RequirePermission></PaymentsFrame>;
  else if (location === "/coaching/notes") body = <RequirePermission permission="notes.manage"><Notes /></RequirePermission>;
  else if (location === "/coaching/subscription") body = <RequirePermission permission="subscription.manage"><Subscription /></RequirePermission>;
  else if (location === "/coaching/privacy") body = <RequirePermission permission="settings.manage"><Privacy /></RequirePermission>;
  else if (location === "/coaching/messages") body = <MessagesFrame><RequirePermission permission="guardian.view"><MessageLog /></RequirePermission></MessagesFrame>;
  else if (sheet) body = <BatchFrame id={Number(sheet[1])}><RequirePermission permission="presence.view"><AttendanceSheet id={Number(sheet[1])} /></RequirePermission></BatchFrame>;
  else if (batchView) body = <BatchFrame id={Number(batchView[1])}><RequirePermission permission="batches.view"><BatchDetail id={Number(batchView[1])} /></RequirePermission></BatchFrame>;
  else if (student360) body = <StudentFrame id={Number(student360[1])}><RequirePermission permission="students.view"><Student360 id={Number(student360[1])} /></RequirePermission></StudentFrame>;
  else if (location === "/coaching/batches/merge") body = <RequirePermission permission="batches.merge"><BatchMerge /></RequirePermission>;
  else if (location === "/coaching/requests") body = <RequirePermission permission="requests.view"><Requests /></RequirePermission>;
  else if (location === "/coaching/plans") body = meNow && "role" in meNow && can(meNow.role, "subscription.manage")
    ? <Redirect to="/coaching/subscription" />
    : <RequirePermission permission="console.view"><PlanTiers /></RequirePermission>;
  else if (location === "/coaching/teachers") body = <RequirePermission permission="admin.view"><Teachers /></RequirePermission>;
  else if (teacherView) body = <RequirePermission permission="admin.view"><TeacherFrame id={Number(teacherView[1])}><TeacherDetail id={Number(teacherView[1])} tab={(teacherView[2] as "students" | "info" | "pay" | undefined) ?? "students"} /></TeacherFrame></RequirePermission>;
  else if (guardianView) body = <RequirePermission permission="guardian.view"><GuardianDetail phone={decodeURIComponent(guardianView[1])} /></RequirePermission>;
  else if (location === "/coaching/inbox") body = <Inbox />;
  else if (location === "/coaching/admin") body = <RequirePermission permission="admin.view"><AdminPortal /></RequirePermission>;
  else if (syllabus) body = <BatchFrame id={Number(syllabus[1])}><RequirePermission permission="batches.view"><BatchSyllabus id={Number(syllabus[1])} /></RequirePermission></BatchFrame>;
  else if (batchEdit) body = <BatchFrame id={Number(batchEdit[1])}><RequirePermission permission="batches.manage"><BatchEdit id={Number(batchEdit[1])} /></RequirePermission></BatchFrame>;
  else if (location === "/coaching/students") body = <RequirePermission permission="students.view"><StudentList /></RequirePermission>;
  else if (location === "/coaching/students/new") body = <RequirePermission permission="students.enroll"><StudentEnroll /></RequirePermission>;
  else if (studentView) body = <StudentFrame id={Number(studentView[1])}><RequirePermission permission="students.view"><StudentDetail id={Number(studentView[1])} /></RequirePermission></StudentFrame>;
  else if (studentEdit) body = <StudentFrame id={Number(studentEdit[1])}><RequirePermission permission="students.enroll"><StudentEdit id={Number(studentEdit[1])} /></RequirePermission></StudentFrame>;
  else body = <p className="text-sm text-muted-foreground">{title} — coming in a later phase.</p>;

  return (
    <CoachingShell title={title}>
      {/* A route chunk that fails to load, or a page that throws while rendering, now costs
          this pane only: the sidebar, header and mobile nav stay alive and usable. */}
      <ErrorBoundary embedded resetKey={location}>
        <Suspense fallback={<RouteSkeleton />}>{body}</Suspense>
      </ErrorBoundary>
    </CoachingShell>
  );
}
