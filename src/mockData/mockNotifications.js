/**
 * Sample role-scoped notifications for Admin, Officer, and Citizen dashboards.
 */
export const MOCK_NOTIFICATIONS = [
  {
    id: 'NTF-001',
    targetRole: 'admin',
    userId: 'USR-001',
    title: 'Pending Officer Review Queue',
    message:
      '4 flagged violation captures across Zone A and Zone B are awaiting officer verification.',
    timestamp: '10 mins ago',
    read: false,
    severity: 'warning',
  },
  {
    id: 'NTF-002',
    targetRole: 'admin',
    userId: 'USR-001',
    title: 'Citizen Account Verification',
    message:
      'User USR-104 (Kavita Rao) has a sample pending verification status in User Management.',
    timestamp: '1 hour ago',
    read: false,
    severity: 'info',
  },
  {
    id: 'NTF-003',
    targetRole: 'admin',
    userId: 'USR-001',
    title: 'Phase 5 Demonstration Mode',
    message:
      'E-Challan and simulated payment workflows run against local mock datasets without real money or Firebase.',
    timestamp: 'Today, 08:30',
    read: true,
    severity: 'info',
  },
  {
    id: 'NTF-101',
    targetRole: 'officer',
    userId: 'USR-204',
    title: 'Cases Awaiting Review in Zone A',
    message:
      'Violation captures VIO-2026-0101 through VIO-2026-0104 are queued for inspection.',
    timestamp: '15 mins ago',
    read: false,
    severity: 'warning',
  },
  {
    id: 'NTF-102',
    targetRole: 'officer',
    userId: 'USR-204',
    title: 'E-Challan STMS-2026-000003 Issued',
    message:
      'Approved violation VIO-2026-0107 generated Pending Payment notice STMS-2026-000003.',
    timestamp: '1 hour ago',
    read: true,
    severity: 'success',
  },
  {
    id: 'NTF-201',
    targetRole: 'citizen',
    userId: 'USR-101',
    title: 'Pending Payment E-Challan: STMS-2026-000001',
    message:
      'A ₹500 notice for Parking Violation (MH-12-TR-4821) is Pending Payment. Due by 2026-12-24.',
    timestamp: '45 mins ago',
    read: false,
    severity: 'warning',
  },
  {
    id: 'NTF-202',
    targetRole: 'citizen',
    userId: 'USR-101',
    title: 'Challan STMS-2026-000006 Cancelled',
    message:
      'Notice STMS-2026-000006 (MH-12-TR-4821) was cancelled by Central Command following signage audit.',
    timestamp: 'Yesterday',
    read: false,
    severity: 'info',
  },
  {
    id: 'NTF-203',
    targetRole: 'citizen',
    userId: 'USR-101',
    title: 'PUC Renewal Reminder (Sample)',
    message:
      'Vehicle MH-12-KN-7390 PUC status is flagged as Expiring Soon in your vehicle summary.',
    timestamp: '2 days ago',
    read: true,
    severity: 'info',
  },
]
