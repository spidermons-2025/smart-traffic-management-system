import { useState } from 'react'
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Lock,
  Receipt,
  RefreshCw,
  ShieldAlert,
  Smartphone,
  XCircle,
} from 'lucide-react'
import { PAYMENT_METHODS } from '../../constants/challanConstants'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'

function formatInr(amount) {
  return `₹${Number(amount || 0).toLocaleString('en-IN')}`
}

const METHOD_OPTIONS = [
  {
    id: 'UPI Demo',
    label: 'UPI Demo',
    description: 'Simulated instant UPI collect / QR authorization (no PIN required).',
    icon: Smartphone,
  },
  {
    id: 'Card Demo',
    label: 'Card Demo',
    description: 'Simulated debit/credit card settlement (no card number or CVV collected).',
    icon: CreditCard,
  },
  {
    id: 'Net Banking Demo',
    label: 'Net Banking Demo',
    description: 'Simulated bank portal authorization (no login credentials required).',
    icon: Building2,
  },
]

const DEMO_FAILURE_REASONS = [
  'Simulated UPI gateway timeout (Test Failure)',
  'Simulated Card authorization declined by test issuer',
  'Simulated Net Banking session expired prior to confirmation',
]

/**
 * Interactive Simulated Payment Workflow for Citizen users.
 * Enforces service-layer initiation, confirmation, success/failure simulation,
 * and immediate receipt access without collecting real payment credentials.
 */
export function DemoPaymentCheckout({
  pendingChallans = [],
  allChallans = [],
  preselectedChallanId = '',
  isProcessing = false,
  onInitiatePayment,
  onCompletePayment,
  onFailPayment,
  onViewReceipt,
}) {
  const [userSelectedChallanId, setUserSelectedChallanId] = useState('')
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0])
  const [initiatedSession, setInitiatedSession] = useState(null)
  const [outcomeBanner, setOutcomeBanner] = useState(null)
  const [selectedFailureReason, setSelectedFailureReason] = useState(
    DEMO_FAILURE_REASONS[0]
  )

  const preselectedPending = preselectedChallanId
    ? pendingChallans.find(
        (c) =>
          c.challanId === preselectedChallanId ||
          c.challanNumber === preselectedChallanId
      ) || null
    : null

  const selectedChallan =
    pendingChallans.find((c) => c.challanId === userSelectedChallanId) ||
    preselectedPending ||
    pendingChallans[0] ||
    null

  const selectedChallanId = selectedChallan?.challanId || ''

  const requestedNonPendingChallan =
    !preselectedPending && preselectedChallanId
      ? allChallans.find(
          (c) =>
            c.challanId === preselectedChallanId ||
            c.challanNumber === preselectedChallanId
        ) || null
      : null

  const activeSession =
    initiatedSession && initiatedSession.challanId === selectedChallan?.challanId
      ? initiatedSession
      : selectedChallan?.activeInitiatedPayment || null

  const handleStartSession = async () => {
    if (!selectedChallan) return
    setOutcomeBanner(null)
    const result = await onInitiatePayment({
      challanId: selectedChallan.challanId,
      paymentMethod,
      amount: selectedChallan.fineAmount,
    })
    if (!result.success) {
      setOutcomeBanner({
        type: 'error',
        title: 'Unable to Initiate Demo Payment',
        message: result.error,
      })
      return
    }
    setInitiatedSession(result.data)
  }

  const handleSimulateSuccess = async () => {
    if (!activeSession) return
    const result = await onCompletePayment(activeSession.paymentId)
    if (!result.success) {
      setOutcomeBanner({
        type: 'error',
        title: 'Demo Payment Settlement Blocked',
        message: result.error,
      })
      return
    }
    setInitiatedSession(null)
    setOutcomeBanner({
      type: 'success',
      title: 'Demo Payment Successful',
      message: result.message,
      payment: result.data.payment,
    })
  }

  const handleSimulateFailure = async () => {
    if (!activeSession) return
    const result = await onFailPayment(
      activeSession.paymentId,
      selectedFailureReason
    )
    if (!result.success) {
      setOutcomeBanner({
        type: 'error',
        title: 'Simulation Update Error',
        message: result.error,
      })
      return
    }
    setInitiatedSession(null)
    setOutcomeBanner({
      type: 'warning',
      title: 'Simulated Payment Failed',
      message: result.message,
    })
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-[#101B2D] px-5 py-4 text-white">
        <div>
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#F5A623]">
            Demo Payment Only — No Real Money Will Be Transferred
          </p>
          <h2 className="mt-0.5 text-base font-semibold">
            Simulated E-Challan Payment Checkout
          </h2>
        </div>
        <Badge variant="amber">
          <Lock className="h-3 w-3" aria-hidden="true" />
          Safe Sandbox Flow
        </Badge>
      </div>

      <div className="p-5 space-y-5">
        <Alert
          variant="info"
          title="Demo Payment Only — No Real Money Will Be Transferred"
        >
          This interface demonstrates the complete E-Challan settlement lifecycle using
          simulated test transactions saved in Cloud Firestore (Demo Only — no real money
          transferred). Do not enter real UPI PINs, card numbers, CVVs, or banking
          passwords—none are requested here.
        </Alert>

        {requestedNonPendingChallan && (
          <Alert
            variant="warning"
            title={`Challan ${requestedNonPendingChallan.challanNumber} Is Not Eligible for Payment`}
          >
            Current status: <strong>{requestedNonPendingChallan.status}</strong>. Only{' '}
            <strong>Pending Payment</strong> challans can be paid.
          </Alert>
        )}

        {outcomeBanner && (
          <Alert variant={outcomeBanner.type} title={outcomeBanner.title}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>{outcomeBanner.message}</span>
              {outcomeBanner.payment?.paymentStatus === 'Successful' && onViewReceipt && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onViewReceipt(outcomeBanner.payment)}
                >
                  <Receipt className="h-3.5 w-3.5" aria-hidden="true" />
                  View Demo Receipt
                </Button>
              )}
            </div>
          </Alert>
        )}

        {pendingChallans.length === 0 ? (
          <div className="rounded-md border border-slate-200 bg-[#F5F7FA] p-6 text-center space-y-2">
            <CheckCircle2
              className="mx-auto h-8 w-8 text-emerald-600"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-[#101B2D]">
              No Pending Payment E-Challans
            </p>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              All eligible challans linked to your vehicles are either Paid or Cancelled.
              Inspect your historical demo transactions below.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Selection & Method */}
            <div className="lg:col-span-7 space-y-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="demo-pay-challan-select"
                  className="block text-sm font-medium text-slate-800"
                >
                  1. Select Pending Payment E-Challan
                </label>
                <select
                  id="demo-pay-challan-select"
                  value={selectedChallanId}
                  disabled={Boolean(activeSession) || isProcessing}
                  onChange={(e) => {
                    setUserSelectedChallanId(e.target.value)
                    setOutcomeBanner(null)
                  }}
                  className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#101B2D] focus:outline-none disabled:bg-slate-100"
                >
                  {pendingChallans.map((c) => (
                    <option key={c.challanId} value={c.challanId}>
                      {c.challanNumber} • {c.registrationNumber} • {c.violationType} (
                      {formatInr(c.fineAmount)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <p className="text-sm font-medium text-slate-800">
                  2. Select Demonstration Payment Method
                </p>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {METHOD_OPTIONS.map((opt) => {
                    const Icon = opt.icon
                    const isSelected = paymentMethod === opt.id
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={Boolean(activeSession) || isProcessing}
                        onClick={() => setPaymentMethod(opt.id)}
                        className={`rounded-md border p-3 text-left transition cursor-pointer disabled:opacity-60 ${
                          isSelected
                            ? 'border-[#101B2D] bg-[#101B2D]/5 ring-1 ring-[#101B2D]'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Icon
                            className={`h-4 w-4 ${
                              isSelected ? 'text-[#101B2D]' : 'text-slate-500'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="text-xs font-semibold text-[#101B2D]">
                            {opt.label}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-snug text-slate-500">
                          {opt.description}
                        </p>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Active Confirmation Step */}
              {activeSession ? (
                <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-sky-200 pb-3">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-sky-900">
                        3. Demonstration Payment Confirmation
                      </p>
                      <p className="font-mono text-xs text-sky-800 mt-0.5">
                        Session: {activeSession.transactionId} • Method:{' '}
                        {activeSession.paymentMethod}
                      </p>
                    </div>
                    <StatusBadge status={activeSession.paymentStatus} />
                  </div>

                  <p className="text-xs text-slate-700">
                    Choose a simulated gateway response below to test either successful
                    settlement (generates Demo Receipt &amp; marks challan Paid) or a
                    failed attempt (preserves failed history &amp; keeps challan Pending
                    Payment).
                  </p>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="demo-failure-reason"
                      className="block text-[11px] font-medium text-slate-600"
                    >
                      Failure Scenario (used only if simulating failure)
                    </label>
                    <select
                      id="demo-failure-reason"
                      value={selectedFailureReason}
                      onChange={(e) => setSelectedFailureReason(e.target.value)}
                      className="h-9 w-full rounded-md border border-slate-300 bg-white px-2.5 text-xs text-slate-800 focus:border-[#101B2D] focus:outline-none"
                    >
                      {DEMO_FAILURE_REASONS.map((reason) => (
                        <option key={reason} value={reason}>
                          {reason}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      variant="primary"
                      size="md"
                      disabled={isProcessing}
                      onClick={handleSimulateSuccess}
                      className="bg-emerald-700 hover:bg-emerald-800 text-white"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {isProcessing
                        ? 'Processing Demo...'
                        : 'Simulate Successful Payment'}
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      disabled={isProcessing}
                      onClick={handleSimulateFailure}
                      className="border-red-200 text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Simulate Failed Payment
                    </Button>
                    <Button
                      variant="ghost"
                      size="md"
                      disabled={isProcessing}
                      onClick={() =>
                        onFailPayment(
                          activeSession.paymentId,
                          'Cancelled by citizen prior to simulated settlement.'
                        ).then((res) => {
                          if (res?.success) {
                            setInitiatedSession(null)
                            setOutcomeBanner({
                              type: 'info',
                              title: 'Demo Payment Session Cancelled',
                              message:
                                'You may select another demonstration method or retry payment.',
                            })
                          }
                        })
                      }
                    >
                      Cancel Session
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-slate-200 bg-[#F5F7FA] p-4">
                  <div className="text-xs text-slate-600">
                    <p className="font-semibold text-[#101B2D]">
                      Ready to Initiate Demo Payment
                    </p>
                    <p>
                      Selected Method: <strong>{paymentMethod}</strong> • No real bank
                      redirect will occur.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="md"
                    disabled={!selectedChallan || isProcessing}
                    onClick={handleStartSession}
                  >
                    <RefreshCw className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                    {isProcessing ? 'Initiating...' : 'Proceed to Demo Confirmation'}
                  </Button>
                </div>
              )}
            </div>

            {/* Right Column: Payment Summary Card */}
            {selectedChallan && (
              <div className="lg:col-span-5">
                <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                    <h3 className="text-sm font-semibold text-[#101B2D]">
                      Payment Summary
                    </h3>
                    <StatusBadge status={selectedChallan.status} />
                  </div>

                  <dl className="space-y-2.5 text-xs">
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Challan Number</dt>
                      <dd className="font-mono font-semibold text-[#101B2D]">
                        {selectedChallan.challanNumber}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Vehicle Number</dt>
                      <dd className="font-mono font-semibold text-[#101B2D]">
                        {selectedChallan.registrationNumber}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Violation Type</dt>
                      <dd className="font-medium text-slate-800 text-right">
                        {selectedChallan.violationType}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Location</dt>
                      <dd className="text-slate-700 text-right">
                        {selectedChallan.location}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Issue Date</dt>
                      <dd className="font-mono text-slate-700">
                        {selectedChallan.issuedAt}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-slate-500">Demo Method</dt>
                      <dd className="font-medium text-[#101B2D]">{paymentMethod}</dd>
                    </div>
                  </dl>

                  <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                      Exact Fine Amount
                    </span>
                    <span className="text-xl font-bold text-[#101B2D]">
                      {formatInr(selectedChallan.fineAmount)}
                    </span>
                  </div>

                  <p className="flex items-start gap-1.5 rounded border border-amber-200 bg-[#FEF3D9] px-3 py-2 text-[11px] text-[#8F5A00]">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    Demo Payment Only — amount is locked to the violation snapshot and
                    cannot be edited.
                  </p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
