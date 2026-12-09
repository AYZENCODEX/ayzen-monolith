export const ACTIVITY = [
  { id: 'a1', t: 'Payment received', s: 'Ayesha Rahman · BDT 2,400 · bKash', time: '18 min ago', tone: '' },
  { id: 'a2', t: 'Attendance marked', s: 'HSC 2026 Physics · 22 present, 2 absent', time: '1 hr ago', tone: '' },
  { id: 'a3', t: 'Test published', s: 'Dynamics — Weekly Test 03 · avg 21.4 / 30', time: '2 hr ago', tone: 'sand' },
  { id: 'a4', t: 'Request approved', s: 'Mim Akter · pre-absence till Monday', time: '5 hr ago', tone: '' },
  { id: 'a5', t: 'Student enrolled', s: 'Arif Mahmud · Admission Chemistry', time: 'Yesterday', tone: '' },
  { id: 'a6', t: 'Invoice overdue', s: 'Rakibul Islam · INV-1038 · BDT 2,400', time: 'Yesterday', tone: 'red' },
]

export const REVENUE_MONTHS = [
  { m: 'Jul', collected: 41200, expected: 46000 },
  { m: 'Aug', collected: 44800, expected: 48000 },
  { m: 'Sep', collected: 47600, expected: 52000 },
  { m: 'Oct', collected: 52400, expected: 56000 },
  { m: 'Nov', collected: 58200, expected: 61000 },
  { m: 'Dec', collected: 43600, expected: 64000 },
]

export const COLLECTION_BY_METHOD = [
  { k: 'bKash', v: 46, c: '#14513F' },
  { k: 'Nagad', v: 24, c: '#2E8B6B' },
  { k: 'Cash', v: 18, c: '#B98A56' },
  { k: 'Bank', v: 12, c: '#9BA6A1' },
]

export const ATTENDANCE_DAYS = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']

export const HEAT_DATA = [
  [4, 4, 3, 4, 4, 3, 0], [4, 3, 4, 4, 3, 4, 0], [3, 4, 4, 3, 4, 3, 0], [4, 4, 4, 4, 3, 4, 1],
  [3, 3, 4, 3, 4, 4, 0], [4, 4, 3, 4, 4, 4, 0], [2, 3, 4, 3, 3, 4, 0], [4, 4, 4, 4, 4, 3, 0],
  [4, 3, 3, 4, 4, 4, 0], [3, 4, 4, 3, 4, 3, 0], [4, 4, 3, 3, 4, 0, 0],
]

export const PAYMENT_METHODS = [
  { id: 'pm1', label: 'bKash Merchant', detail: '01711-204918 · personal', on: true, tone: '', icon: 'phone' },
  { id: 'pm2', label: 'Nagad Merchant', detail: '01711-204918 · personal', on: true, tone: '', icon: 'phone' },
  { id: 'pm3', label: 'Rocket', detail: 'Not connected', on: false, tone: 'sand', icon: 'phone' },
  { id: 'pm4', label: 'Bank transfer', detail: 'DBBL · A/C 1042 887 2201', on: true, tone: 'ink', icon: 'building' },
  { id: 'pm5', label: 'Cash at counter', detail: 'Recorded manually by admin', on: true, tone: 'ink', icon: 'wallet' },
]

export const CONNECTORS = [
  { id: 'c1', name: 'bKash Payments API', detail: 'Auto-reconcile incoming merchant payments', on: true, status: 'Connected', tone: '' },
  { id: 'c2', name: 'Nagad Business', detail: 'Pull transaction feed every 15 minutes', on: true, status: 'Connected', tone: '' },
  { id: 'c3', name: 'SMS Gateway (SSL Wireless)', detail: 'Absence and fee reminders to guardians', on: false, status: 'Not connected', tone: 'sand' },
  { id: 'c4', name: 'Google Classroom', detail: 'Sync notes and assignments', on: false, status: 'Not connected', tone: 'ink' },
]

export const ROLES = [
  { name: 'Administrator', people: 2, perms: 'Full access including finance and settings', tone: 'dark' },
  { name: 'Tutor', people: 4, perms: 'Own batches, attendance, tests and notes', tone: '' },
  { name: 'Accountant', people: 1, perms: 'Payments, invoices and revenue reports only', tone: 'sand' },
  { name: 'Front desk', people: 2, perms: 'Enrollment, student records, requests', tone: 'ink' },
]

export const PORTAL = {
  student: { name: 'Ayesha Rahman', initials: 'AR', roll: 'OK-1024', batch: 'HSC 2026 Physics — Morning', tutor: 'Nusrat Jahan' },
  upcoming: [
    { day: 'Today', time: '7:30 AM', title: 'Physics · Work-Energy theorem', room: 'Room 201', live: true },
    { day: 'Tomorrow', time: '7:30 AM', title: 'Physics · Power and efficiency', room: 'Room 201' },
    { day: 'Sat 12 Dec', time: '7:30 AM', title: 'Physics · Gravitation intro', room: 'Room 201' },
  ],
  results: [
    { title: 'Dynamics — Weekly Test 03', date: '06 Dec', marks: '24 / 30', pct: 80 },
    { title: 'Vectors — Model Test', date: '29 Nov', marks: '41 / 50', pct: 82 },
    { title: 'Kinematics — Weekly Test 02', date: '22 Nov', marks: '19 / 30', pct: 63 },
  ],
  fees: [
    { id: 'INV-1042', period: 'Dec 2026', amount: 2400, status: 'Paid' },
    { id: 'INV-1012', period: 'Nov 2026', amount: 2400, status: 'Paid' },
    { id: 'INV-0982', period: 'Oct 2026', amount: 2400, status: 'Paid' },
  ],
  attendance: { present: 42, total: 44, pct: 95 },
}
