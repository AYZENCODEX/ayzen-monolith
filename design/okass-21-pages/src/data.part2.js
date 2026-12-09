import { COACHING, TUTORS, BATCHES, STUDENTS } from './data.part1.js'
export { COACHING, TUTORS, BATCHES, STUDENTS }

export const PAYMENTS = [
  { id: 'P-2041', student: 'Ayesha Rahman', initials: 'AR', batch: 'HSC 2026 Physics', amount: 2400, method: 'bKash', date: '08 Dec 2026', status: 'Paid', trx: 'BK8827411', tone: 'sand' },
  { id: 'P-2040', student: 'Nabila Sultana', initials: 'NS', batch: 'Admission Chemistry', amount: 2800, method: 'Nagad', date: '08 Dec 2026', status: 'Paid', trx: 'NG5510233', tone: '' },
  { id: 'P-2039', student: 'Tahmid Chowdhury', initials: 'TC', batch: 'SSC 2027 Higher Math', amount: 2000, method: 'bKash', date: '07 Dec 2026', status: 'Paid', trx: 'BK8819045', tone: 'ink' },
  { id: 'P-2038', student: 'Farhan Ahmed', initials: 'FA', batch: 'SSC 2027 Higher Math', amount: 1000, method: 'Cash', date: '07 Dec 2026', status: 'Partial', trx: 'CASH-118', tone: 'dark' },
  { id: 'P-2037', student: 'Mim Akter', initials: 'MA', batch: 'Admission Chemistry', amount: 2800, method: 'Rocket', date: '06 Dec 2026', status: 'Paid', trx: 'RK3390021', tone: 'ink' },
  { id: 'P-2036', student: 'Sabbir Hossain', initials: 'SH', batch: 'HSC 2026 Physics', amount: 2400, method: 'bKash', date: '05 Dec 2026', status: 'Pending', trx: '—', tone: '' },
  { id: 'P-2035', student: 'Zayan Karim', initials: 'ZK', batch: 'SSC 2027 Higher Math', amount: 2000, method: 'Bank', date: '05 Dec 2026', status: 'Paid', trx: 'DBBL-7742', tone: '' },
  { id: 'P-2034', student: 'Rakibul Islam', initials: 'RI', batch: 'HSC 2026 Physics', amount: 2400, method: 'Cash', date: '04 Dec 2026', status: 'Overdue', trx: '—', tone: 'sand' },
  { id: 'P-2033', student: 'Sumaiya Noor', initials: 'SN', batch: 'SSC 2027 Higher Math', amount: 2000, method: 'bKash', date: '03 Dec 2026', status: 'Paid', trx: 'BK8801177', tone: '' },
  { id: 'P-2032', student: 'Arif Mahmud', initials: 'AM', batch: 'Admission Chemistry', amount: 1400, method: 'Nagad', date: '02 Dec 2026', status: 'Partial', trx: 'NG5502881', tone: 'sand' },
]

export const REQUESTS = [
  { id: 'RQ-311', type: 'Pre-absence', student: 'Ayesha Rahman', initials: 'AR', batch: 'HSC 2026 Physics', detail: 'Family trip to Sylhet, will miss Sat 12 Dec', submitted: 'Today · 9:12 AM', status: 'Pending', tone: 'sand' },
  { id: 'RQ-310', type: 'Backup class', student: 'Farhan Ahmed', initials: 'FA', batch: 'SSC 2027 Higher Math', detail: 'Needs the Friday makeup for Chapter 6', submitted: 'Today · 8:40 AM', status: 'Pending', tone: 'dark' },
  { id: 'RQ-309', type: 'Pre-absence', student: 'Mim Akter', initials: 'MA', batch: 'Admission Chemistry', detail: 'Fever, doctor advised rest till Monday', submitted: 'Yesterday · 6:05 PM', status: 'Approved', tone: 'ink' },
  { id: 'RQ-308', type: 'Batch transfer', student: 'Zayan Karim', initials: 'ZK', batch: 'SSC 2027 Higher Math', detail: 'Requested move to the 6 PM evening slot', submitted: 'Yesterday · 2:20 PM', status: 'Approved', tone: '' },
  { id: 'RQ-307', type: 'Backup class', student: 'Ishrat Jahan', initials: 'IJ', batch: 'HSC 2026 Physics', detail: 'Missed Chapter 4 test, wants a re-sit', submitted: '07 Dec · 11:30 AM', status: 'Declined', tone: 'ink' },
  { id: 'RQ-306', type: 'Pre-absence', student: 'Rakibul Islam', initials: 'RI', batch: 'HSC 2026 Physics', detail: "Cousin's wedding, out of town Fri-Sat", submitted: '06 Dec · 4:45 PM', status: 'Pending', tone: 'sand' },
]

export const INVOICES = [
  { id: 'INV-1042', student: 'Ayesha Rahman', initials: 'AR', period: 'Dec 2026', batch: 'HSC 2026 Physics', amount: 2400, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Paid', tone: 'sand' },
  { id: 'INV-1041', student: 'Sabbir Hossain', initials: 'SH', period: 'Dec 2026', batch: 'HSC 2026 Physics', amount: 2400, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Unpaid', tone: '' },
  { id: 'INV-1040', student: 'Nabila Sultana', initials: 'NS', period: 'Dec 2026', batch: 'Admission Chemistry', amount: 2800, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Paid', tone: '' },
  { id: 'INV-1039', student: 'Farhan Ahmed', initials: 'FA', period: 'Dec 2026', batch: 'SSC 2027 Higher Math', amount: 2000, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Partial', tone: 'dark' },
  { id: 'INV-1038', student: 'Rakibul Islam', initials: 'RI', period: 'Dec 2026', batch: 'HSC 2026 Physics', amount: 2400, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Overdue', tone: 'sand' },
  { id: 'INV-1037', student: 'Mim Akter', initials: 'MA', period: 'Dec 2026', batch: 'Admission Chemistry', amount: 2800, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Paid', tone: 'ink' },
  { id: 'INV-1036', student: 'Tahmid Chowdhury', initials: 'TC', period: 'Dec 2026', batch: 'SSC 2027 Higher Math', amount: 2000, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Paid', tone: 'ink' },
  { id: 'INV-1035', student: 'Arif Mahmud', initials: 'AM', period: 'Dec 2026', batch: 'Admission Chemistry', amount: 2800, issued: '01 Dec 2026', due: '10 Dec 2026', status: 'Partial', tone: 'sand' },
]

export const PLANS = [
  { name: 'Lite', price: 625, cap: 50, current: true, tagline: 'Everything a small batch needs to start organised.', features: ['Up to 50 students', 'Attendance with default all-present', 'Fee invoices and bKash/Nagad tracking', 'One admin, two tutors', 'Student portal links'] },
  { name: 'Go', price: 1250, cap: 50, tagline: 'Full academics for a growing coaching centre.', features: ['Everything in Lite', 'Syllabus and test progress', 'Pre-absence and backup-class requests', 'Unlimited tutors', 'Revenue and collection reports'] },
  { name: 'Go+', price: 1750, cap: 50, tagline: 'Multi-branch friendly with custom roles.', features: ['Everything in Go', 'Custom roles and permissions', 'Branch-level dashboards', 'SMS plus portal notifications', 'Priority support'] },
  { name: 'Go Premium', price: 3000, cap: 100, tagline: 'For centres running up to 100 students.', features: ['Everything in Go+', 'Up to 100 students', 'Bulk enrollment imports', 'Advanced finance exports'] },
  { name: 'XP', price: 2500, cap: 200, tagline: 'Serious volume, exams and result analytics.', features: ['Everything in Go', 'Up to 200 students', 'Test-wise result analytics', 'Exam seat planning'] },
  { name: 'XP+', price: 3500, cap: 200, tagline: 'Volume plus branch control.', features: ['Everything in XP', 'Branch roles and audit log', 'Custom report builder'] },
  { name: 'Hexa', price: 3750, cap: 300, tagline: 'Large coaching centres, 300 seats.', features: ['Everything in XP+', 'Up to 300 students', 'Dedicated onboarding', 'API access and developer keys'] },
  { name: 'Hexa+', price: 5250, cap: 300, tagline: 'Maximum plan with everything switched on.', features: ['Everything in Hexa', 'Priority infrastructure', 'Named success manager', 'Custom integrations'] },
]
