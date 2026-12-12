/**
 * Sample Payment Records linked to E-Challans in mockChallans.js.
 * Phase 5 canonical payment statuses: 'Initiated', 'Successful', 'Failed'.
 * Demo payment methods: 'UPI Demo', 'Card Demo', 'Net Banking Demo'.
 *
 * Strictly illustrative demonstration records — no real money or external
 * banking/UPI/card gateways are connected.
 */
export const DEMO_PAYMENT_METHODS = [
  'UPI Demo',
  'Card Demo',
  'Net Banking Demo',
]

export const PAYMENT_STATUSES = ['Initiated', 'Successful', 'Failed']

export const MOCK_PAYMENTS = [
  {
    id: 'PAY-2026-9003',
    paymentId: 'PAY-2026-9003',
    transactionId: 'TXN-DEMO-2026-000003',
    challanId: 'CHL-2026-4001',
    challanNumber: 'STMS-2026-000001',
    ownerId: 'USR-101',
    registrationNumber: 'MH-12-TR-4821',
    amount: 500,
    paymentMethod: 'UPI Demo',
    paymentStatus: 'Failed',
    initiatedAt: '2026-12-09 12:03',
    completedAt: '2026-12-09 12:04',
    failureReason: 'Simulated UPI gateway timeout (Demo Failure Scenario).',
    receiptNumber: null,
  },
  {
    id: 'PAY-2026-9001',
    paymentId: 'PAY-2026-9001',
    transactionId: 'TXN-DEMO-2026-000001',
    challanId: 'CHL-2026-4002',
    challanNumber: 'STMS-2026-000002',
    ownerId: 'USR-101',
    registrationNumber: 'MH-12-KN-7390',
    amount: 1000,
    paymentMethod: 'UPI Demo',
    paymentStatus: 'Successful',
    initiatedAt: '2026-12-07 14:21',
    completedAt: '2026-12-07 14:22',
    failureReason: null,
    receiptNumber: 'RCPT-DEMO-2026-000001',
  },
  {
    id: 'PAY-2026-9002',
    paymentId: 'PAY-2026-9002',
    transactionId: 'TXN-DEMO-2026-000002',
    challanId: 'CHL-2026-4005',
    challanNumber: 'STMS-2026-000005',
    ownerId: 'USR-105',
    registrationNumber: 'MH-14-XY-5043',
    amount: 1000,
    paymentMethod: 'Net Banking Demo',
    paymentStatus: 'Successful',
    initiatedAt: '2026-12-04 11:04',
    completedAt: '2026-12-04 11:05',
    failureReason: null,
    receiptNumber: 'RCPT-DEMO-2026-000002',
  },
  {
    id: 'PAY-2026-8989',
    paymentId: 'PAY-2026-8989',
    transactionId: 'TXN-DEMO-2026-000000',
    challanId: 'CHL-2026-4007',
    challanNumber: 'STMS-2026-000007',
    ownerId: 'USR-101',
    registrationNumber: 'MH-12-TR-4821',
    amount: 500,
    paymentMethod: 'Card Demo',
    paymentStatus: 'Successful',
    initiatedAt: '2026-11-20 10:17',
    completedAt: '2026-11-20 10:18',
    failureReason: null,
    receiptNumber: 'RCPT-DEMO-2026-000000',
  },
]
