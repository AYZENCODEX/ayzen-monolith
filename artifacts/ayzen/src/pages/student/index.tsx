/**
 * `/student` app entry.
 *
 * One route in route-config (`/student` and `/student/:rest*`) lands here, and
 * this switch picks the page from the URL. Kept as a single component so the
 * student app never touches route-config internals used by the staff console.
 */
import { useLocation } from "wouter";
import { StudentShell } from "@/components/student/student-shell";
import StudentHomePage from "./home";
import StudentSchedulePage from "./schedule";
import StudentClassPage from "./class";
import StudentAttendancePage from "./attendance";
import StudentLearnPage from "./learn";
import StudentTestsPage from "./tests";
import StudentFeesPage from "./fees";
import StudentRequestsPage from "./requests";
import StudentInboxPage from "./inbox";
import StudentProfilePage from "./profile";
import StudentMorePage from "./more";
import StudentExamsPage from "./exams";
import StudentMarksheetPage from "./marksheet";
import StudentProgressPage from "./progress";
import StudentFacultyPage from "./faculty";
import StudentAskTeacherPage from "./ask-teacher";

function pick(location: string) {
  const path = location.replace(/\/+$/, "") || "/student";
  if (path === "/student") return <StudentHomePage />;
  if (path === "/student/schedule") return <StudentSchedulePage />;
  if (path.startsWith("/student/classes/")) return <StudentClassPage />;
  if (path === "/student/attendance") return <StudentAttendancePage />;
  if (path === "/student/learn" || path === "/student/learn/notes") return <StudentLearnPage />;
  if (path === "/student/tests") return <StudentTestsPage />;
  if (path === "/student/fees") return <StudentFeesPage />;
  if (path === "/student/requests") return <StudentRequestsPage />;
  if (path === "/student/inbox") return <StudentInboxPage />;
  if (path === "/student/profile") return <StudentProfilePage />;
  if (path === "/student/exams") return <StudentExamsPage />;
  if (path === "/student/marksheet") return <StudentMarksheetPage />;
  if (path === "/student/progress") return <StudentProgressPage />;
  if (path === "/student/faculty") return <StudentFacultyPage />;
  if (path === "/student/ask-teacher") return <StudentAskTeacherPage />;
  return <StudentMorePage />;
}

export default function StudentAppPage() {
  const [location] = useLocation();
  return <StudentShell>{pick(location)}</StudentShell>;
}
