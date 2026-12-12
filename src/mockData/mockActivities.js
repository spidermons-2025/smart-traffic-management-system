/**
 * Initial audit activity feed and historical monthly trend baseline
 * for the Admin Overview dashboard (Phase 5 Mock Data).
 */
export const MOCK_ACTIVITIES = [
  {
    id: 'ACT-505',
    actor: 'Aarav Mehta (USR-101)',
    action:
      'Simulated demo payment TXN-DEMO-2026-000003 failed for E-Challan STMS-2026-000001 (₹500)',
    category: 'Demo Payment',
    timestamp: '2026-12-09 12:04',
  },
  {
    id: 'ACT-501',
    actor: 'Inspector Priya Nair (OFF-204)',
    action:
      'Approved violation VIO-2026-0107 and issued E-Challan STMS-2026-000003',
    category: 'Violation Review',
    timestamp: '2026-12-09 11:08',
  },
  {
    id: 'ACT-502',
    actor: 'Inspector Priya Nair (OFF-204)',
    action:
      'Approved violation VIO-2026-0105 and issued E-Challan STMS-2026-000001',
    category: 'Violation Review',
    timestamp: '2026-12-09 10:15',
  },
  {
    id: 'ACT-504',
    actor: 'Aarav Mehta (USR-101)',
    action:
      'Completed demo payment PAY-2026-9001 for E-Challan STMS-2026-000002 (₹1,000)',
    category: 'Demo Payment',
    timestamp: '2026-12-07 14:22',
  },
  {
    id: 'ACT-503',
    actor: 'Rohan Kulkarni (USR-001)',
    action:
      'Cancelled unpaid E-Challan STMS-2026-000006 after temporary diversion signage audit',
    category: 'Challan Registry',
    timestamp: '2026-11-30 10:15',
  },
]

export const HISTORICAL_VIOLATION_TRENDS = [
  { month: 'Jul', violations: 18, challans: 14 },
  { month: 'Aug', violations: 22, challans: 17 },
  { month: 'Sep', violations: 19, challans: 15 },
  { month: 'Oct', violations: 26, challans: 21 },
  { month: 'Nov', violations: 24, challans: 19 },
]
