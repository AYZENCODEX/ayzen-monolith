import React from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './shell.jsx'
import { ToastHost } from './ui.jsx'

import Console from './pages/Console.jsx'
import Batches from './pages/Batches.jsx'
import BatchDetail from './pages/BatchDetail.jsx'
import Attendance from './pages/Attendance.jsx'
import Schedules from './pages/Schedules.jsx'
import Inbox from './pages/Inbox.jsx'
import TestProgress from './pages/TestProgress.jsx'
import Notes from './pages/Notes.jsx'
import Syllabus from './pages/Syllabus.jsx'
import Payments from './pages/Payments.jsx'
import Requests from './pages/Requests.jsx'
import PaymentMethod from './pages/PaymentMethod.jsx'
import Revenue from './pages/Revenue.jsx'
import Plans from './pages/Plans.jsx'
import Admin from './pages/Admin.jsx'
import Security from './pages/Security.jsx'
import Developer from './pages/Developer.jsx'
import Connector from './pages/Connector.jsx'
import Students from './pages/Students.jsx'
import StudentDetail from './pages/StudentDetail.jsx'
import Enrollment from './pages/Enrollment.jsx'
import Portal from './pages/Portal.jsx'
import Invite from './pages/Invite.jsx'
import Login from './pages/Login.jsx'

export default function App() {
  return (
    <ToastHost>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/portal" element={<Portal />} />
        <Route path="/invite" element={<Invite />} />
        <Route element={<AppShell />}>
          <Route path="/" element={<Console />} />
          <Route path="/batches" element={<Batches />} />
          <Route path="/batches/:id" element={<BatchDetail />} />
          <Route path="/students" element={<Students />} />
          <Route path="/students/:id" element={<StudentDetail />} />
          <Route path="/enrollment" element={<Enrollment />} />
          <Route path="/attendance" element={<Attendance />} />
          <Route path="/schedules" element={<Schedules />} />
          <Route path="/inbox" element={<Inbox />} />
          <Route path="/tests" element={<TestProgress />} />
          <Route path="/notes" element={<Notes />} />
          <Route path="/syllabus" element={<Syllabus />} />
          <Route path="/payments" element={<Payments />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/payment-methods" element={<PaymentMethod />} />
          <Route path="/revenue" element={<Revenue />} />
          <Route path="/plans" element={<Plans />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/security" element={<Security />} />
          <Route path="/developer" element={<Developer />} />
          <Route path="/connectors" element={<Connector />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </ToastHost>
  )
}
