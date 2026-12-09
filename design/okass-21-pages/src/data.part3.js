export const SYLLABUS = [
  { id: 'ch1', chapter: 'Chapter 1 · Physical World & Measurement', topic: 'Units, dimensions, significant figures', classes: 3, done: 3, tests: 1, status: 'Completed', progress: 100,
    items: [{ t: 'SI units and unit conversion', d: true }, { t: 'Dimensional analysis', d: true }, { t: 'Significant figures and error', d: true }] },
  { id: 'ch2', chapter: 'Chapter 2 · Vectors', topic: 'Vector addition, dot and cross product', classes: 4, done: 4, tests: 1, status: 'Completed', progress: 100,
    items: [{ t: 'Scalars and vectors', d: true }, { t: 'Triangle and parallelogram law', d: true }, { t: 'Resolution of vectors', d: true }, { t: 'Dot and cross product', d: true }] },
  { id: 'ch3', chapter: 'Chapter 3 · Dynamics', topic: "Newton's laws, momentum, friction", classes: 5, done: 3, tests: 2, status: 'In progress', progress: 60,
    items: [{ t: "Newton's three laws", d: true }, { t: 'Momentum and impulse', d: true }, { t: 'Friction on inclined plane', d: true }, { t: 'Circular motion basics', d: false }, { t: 'Problem solving drill', d: false }] },
  { id: 'ch4', chapter: 'Chapter 4 · Work, Energy & Power', topic: 'Work-energy theorem, conservation', classes: 4, done: 1, tests: 1, status: 'In progress', progress: 25,
    items: [{ t: 'Work done by constant force', d: true }, { t: 'Work-energy theorem', d: false }, { t: 'Conservation of energy', d: false }, { t: 'Power and efficiency', d: false }] },
  { id: 'ch5', chapter: 'Chapter 5 · Gravitation', topic: "Newton's law of gravitation, satellites", classes: 3, done: 0, tests: 1, status: 'Not started', progress: 0,
    items: [{ t: "Newton's law of gravitation", d: false }, { t: 'Variation of g', d: false }, { t: 'Satellite motion and escape velocity', d: false }] },
]

export const TESTS = [
  { id: 'T-118', title: 'Dynamics — Weekly Test 03', batch: 'HSC 2026 Physics', date: '06 Dec 2026', marks: 30, avg: 21.4, high: 29, low: 11, appeared: 22, total: 24, status: 'Published' },
  { id: 'T-117', title: 'Vectors — Model Test', batch: 'HSC 2026 Physics', date: '29 Nov 2026', marks: 50, avg: 34.8, high: 47, low: 15, appeared: 23, total: 24, status: 'Published' },
  { id: 'T-116', title: 'Algebra — Chapter Test', batch: 'SSC 2027 Higher Math', date: '27 Nov 2026', marks: 25, avg: 17.2, high: 24, low: 8, appeared: 17, total: 18, status: 'Published' },
  { id: 'T-115', title: 'Organic Chemistry — Quiz', batch: 'Admission Chemistry', date: '25 Nov 2026', marks: 20, avg: 14.1, high: 19, low: 7, appeared: 11, total: 12, status: 'Draft' },
]

export const NOTES = [
  { id: 'N-44', title: 'Dynamics — formula sheet', batch: 'HSC 2026 Physics', type: 'PDF', size: '412 KB', by: 'Nusrat Jahan', date: '07 Dec 2026' },
  { id: 'N-43', title: 'Circular motion — worked problems', batch: 'HSC 2026 Physics', type: 'PDF', size: '1.1 MB', by: 'Nusrat Jahan', date: '05 Dec 2026' },
  { id: 'N-42', title: 'Algebra shortcuts — class notes', batch: 'SSC 2027 Higher Math', type: 'DOCX', size: '238 KB', by: 'Tanvir Ahmed', date: '04 Dec 2026' },
  { id: 'N-41', title: 'Periodic table trends', batch: 'Admission Chemistry', type: 'PNG', size: '860 KB', by: 'Sadia Islam', date: '02 Dec 2026' },
  { id: 'N-40', title: 'Vectors — board question bank', batch: 'HSC 2026 Physics', type: 'PDF', size: '2.4 MB', by: 'Nusrat Jahan', date: '28 Nov 2026' },
]

export const SCHEDULES = [
  { id: 'sc1', day: 'Today · Wed', time: '7:30 AM', dur: '90 min', batch: 'HSC 2026 Physics — Morning', room: 'Room 201', tutor: 'Nusrat Jahan', topic: 'Chapter 4 — Work-Energy theorem', status: 'Upcoming' },
  { id: 'sc2', day: 'Today · Wed', time: '4:00 PM', dur: '75 min', batch: 'SSC 2027 Higher Math', room: 'Room 105', tutor: 'Tanvir Ahmed', topic: 'Chapter 7 — Trigonometry identities', status: 'Upcoming' },
  { id: 'sc3', day: 'Today · Wed', time: '6:00 PM', dur: '90 min', batch: 'Admission Chemistry — Evening', room: 'Room 302', tutor: 'Sadia Islam', topic: 'Organic — alcohol and ether', status: 'Upcoming' },
  { id: 'sc4', day: 'Tomorrow · Thu', time: '7:30 AM', dur: '90 min', batch: 'HSC 2026 Physics — Morning', room: 'Room 201', tutor: 'Nusrat Jahan', topic: 'Chapter 4 — Power and efficiency', status: 'Scheduled' },
  { id: 'sc5', day: 'Tomorrow · Thu', time: '5:15 PM', dur: '60 min', batch: 'HSC 2026 English 1st Paper', room: 'Room 108', tutor: 'Imran Kabir', topic: 'Comprehension practice', status: 'Scheduled' },
  { id: 'sc6', day: 'Fri 11 Dec', time: '6:00 PM', dur: '90 min', batch: 'Admission Chemistry — Evening', room: 'Room 302', tutor: 'Sadia Islam', topic: 'Organic — carbonyl compounds', status: 'Scheduled' },
]

export const INBOX = [
  { id: 'm1', from: 'Sabbir Hossain', initials: 'SH', role: 'Student · HSC Physics', subject: 'Fee receipt for December', preview: 'Assalamu alaikum sir, I sent 2400 through bKash this morning. TrxID BK8827411. Please confirm.', time: '12 min ago', unread: true, tag: 'Finance', tone: '' },
  { id: 'm2', from: 'Md. Mizanur Rahman', initials: 'MR', role: 'Guardian · Ayesha Rahman', subject: 'Ayesha will miss Saturday', preview: 'She has a family programme in Sylhet this weekend. Can she get the class recording?', time: '48 min ago', unread: true, tag: 'Attendance', tone: 'sand' },
  { id: 'm3', from: 'Nusrat Jahan', initials: 'NJ', role: 'Tutor · Physics', subject: 'Dynamics test marks uploaded', preview: 'Chapter 3 weekly test marks are in. Average 21.4 out of 30, three students below 15.', time: '2 hours ago', unread: true, tag: 'Academics', tone: 'ink' },
  { id: 'm4', from: 'Farhan Ahmed', initials: 'FA', role: 'Student · SSC Math', subject: 'Backup class request', preview: 'Sir, I could not attend Wednesday. Is there a makeup class on Friday for Chapter 6?', time: 'Yesterday', unread: false, tag: 'Requests', tone: 'dark' },
  { id: 'm5', from: 'Okass Billing', initials: 'OK', role: 'System', subject: 'December invoice is ready', preview: 'Your Lite plan invoice for December 2026 has been generated. Amount BDT 625, due 20 Dec.', time: '2 days ago', unread: false, tag: 'System', tone: 'dark' },
  { id: 'm6', from: 'Sadia Islam', initials: 'SI', role: 'Tutor · Chemistry', subject: 'New student joining Friday', preview: 'One admission candidate wants to sit in the Friday evening class as a trial. Approve?', time: '2 days ago', unread: false, tag: 'Enrollment', tone: 'ink' },
]
