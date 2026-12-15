import { useState } from 'react'
import { CheckCircle2, Eye, Gavel, MessageSquare, Upload, XCircle } from 'lucide-react'
import { dashboardDataService } from '../../services/dashboardDataService'
import { computeFileSha256 } from '../../utils/cryptoHash'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Drawer } from '../ui/Drawer'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'

/**
 * E-Challan Appeals & Dispute Resolution Panel (Citizen Submission + Admin Resolution).
 */
export function ChallanAppealsPanel({
  appeals = [],
  challans = [],
  loading,
  error,
  onRetry,
  currentUser,
  onChanged,
  onNotify,
}) {
  const isAdmin = currentUser?.roleKey === 'admin'
  const eligibleChallans = challans.filter((c) => c.status !== 'Cancelled')

  const [submitOpen, setSubmitOpen] = useState(false)
  const [selectedChallanId, setSelectedChallanId] = useState('')
  const [reason, setReason] = useState('')
  const [evidenceReference, setEvidenceReference] = useState('')
  const [evidenceHash, setEvidenceHash] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')

  const [inspectAppeal, setInspectAppeal] = useState(null)
  const [decisionNotes, setDecisionNotes] = useState('')
  const [resolving, setResolving] = useState(false)
  const [resolveError, setResolveError] = useState('')

  const handleEvidenceFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setEvidenceReference(file.name)
    try {
      const sha = await computeFileSha256(file)
      setEvidenceHash(sha)
    } catch {
      setEvidenceHash('')
    }
  }

  const handleSubmitAppeal = async (e) => {
    e.preventDefault()
    setFormError('')
    setSubmitting(true)
    const targetChallanId = selectedChallanId || eligibleChallans[0]?.challanId
    const res = await dashboardDataService.submitChallanAppeal(
      {
        challanId: targetChallanId,
        reason,
        evidenceReference,
        evidenceHash,
      },
      currentUser
    )
    setSubmitting(false)
    if (!res.success) {
      setFormError(res.error || 'Could not submit appeal.')
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Appeal Submitted',
      message: res.message,
    })
    setSubmitOpen(false)
    setReason('')
    setEvidenceReference('')
    setEvidenceHash('')
    onChanged?.()
  }

  const handleResolve = async (decision) => {
    if (!inspectAppeal) return
    setResolving(true)
    setResolveError('')
    const res = await dashboardDataService.resolveChallanAppeal(
      inspectAppeal.appealId,
      { decision, adminDecisionNotes: decisionNotes },
      currentUser
    )
    setResolving(false)
    if (!res.success) {
      setResolveError(res.error)
      return
    }
    onNotify?.({
      variant: 'success',
      title: `Appeal ${decision}`,
      message: res.message,
    })
    setInspectAppeal(null)
    onChanged?.()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={isAdmin ? 'Administrative Adjudication' : 'Citizen Dispute Desk'}
        title="E-Challan Appeals & Disputes"
        description={
          isAdmin
            ? 'Review Citizen challan appeals, verify explanations and checksums, and either waive an unpaid challan atomically or uphold it.'
            : 'Submit formal disputes against issued E-Challans with supporting evidence checksums and track administrative decisions.'
        }
        badges={<Badge variant="green">AUDITABLE FIRESTORE WORKFLOW</Badge>}
        actions={
          !isAdmin && (
            <Button
              variant="primary"
              size="sm"
              disabled={eligibleChallans.length === 0}
              onClick={() => {
                setSelectedChallanId(eligibleChallans[0]?.challanId || '')
                setFormError('')
                setSubmitOpen(true)
              }}
            >
              <Gavel className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
              Submit New Appeal
            </Button>
          )
        }
      />

      <DataTable
        loading={loading}
        error={error}
        onRetry={onRetry}
        rows={appeals}
        rowKey="appealId"
        emptyTitle="No challan appeals logged"
        emptyDescription={
          isAdmin
            ? 'Citizen disputes submitted against issued E-Challans appear here.'
            : 'You have not filed any E-Challan appeals.'
        }
        columns={[
          {
            key: 'appealId',
            label: 'Appeal ID',
            render: (a) => (
              <span className="font-mono text-xs font-semibold text-[#101B32]">
                {a.appealId}
              </span>
            ),
          },
          {
            key: 'challanNumber',
            label: 'E-Challan',
            render: (a) => (
              <div>
                <p className="font-mono text-xs font-semibold">{a.challanNumber}</p>
                <p className="font-mono text-[11px] text-[#74839A]">
                  {a.registrationNumber}
                </p>
              </div>
            ),
          },
          ...(isAdmin
            ? [{ key: 'ownerName', label: 'Citizen' }]
            : []),
          {
            key: 'reason',
            label: 'Dispute Summary',
            render: (a) => <p className="max-w-xs truncate text-xs">{a.reason}</p>,
          },
          {
            key: 'status',
            label: 'Appeal Status',
            render: (a) => <StatusBadge status={a.status} />,
          },
          {
            key: 'createdAt',
            label: 'Submitted',
            render: (a) => (
              <span className="font-mono text-xs text-slate-500">
                {a.createdAt || '—'}
              </span>
            ),
          },
          {
            key: 'actions',
            label: 'Action',
            render: (a) => (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setInspectAppeal(a)
                  setDecisionNotes(a.adminDecisionNotes || '')
                  setResolveError('')
                }}
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                {isAdmin && !['Approved - Waived', 'Rejected'].includes(a.status)
                  ? 'Adjudicate'
                  : 'View'}
              </Button>
            ),
          },
        ]}
      />

      {/* Submit Appeal Modal */}
      <Modal
        open={submitOpen}
        onClose={() => !submitting && setSubmitOpen(false)}
        title="Submit E-Challan Appeal"
        size="md"
      >
        <form onSubmit={handleSubmitAppeal} className="space-y-4">
          {formError && (
            <Alert variant="error" title="Appeal Submission Blocked">
              {formError}
            </Alert>
          )}
          <div className="space-y-1.5">
            <label htmlFor="apl-challan" className="block text-sm font-medium text-slate-800">
              Select Issued E-Challan *
            </label>
            <select
              id="apl-challan"
              value={selectedChallanId}
              onChange={(e) => setSelectedChallanId(e.target.value)}
              className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
            >
              {eligibleChallans.map((c) => (
                <option key={c.challanId} value={c.challanId}>
                  {c.challanNumber} • {c.registrationNumber} • {c.violationType} ({c.status})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="apl-reason" className="block text-sm font-medium text-slate-800">
              Detailed Explanation *
            </label>
            <textarea
              id="apl-reason"
              rows={4}
              required
              placeholder="Explain why this E-Challan should be reviewed (e.g., vehicle cloning, signal timing error, emergency exemption)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="space-y-2 rounded-lg border border-dashed border-slate-300 bg-[#F5F7FB] p-3.5">
            <label
              htmlFor="apl-file"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#17243A] cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
              Optional Supporting Document (Logs filename + SHA-256 checksum)
            </label>
            <input
              id="apl-file"
              type="file"
              onChange={handleEvidenceFile}
              className="block w-full text-xs text-slate-600"
            />
            <InputField
              id="apl-evd-ref"
              label="Or Supporting Reference Note"
              placeholder="e.g. Dashcam timestamp or toll receipt ID"
              value={evidenceReference}
              onChange={(e) => setEvidenceReference(e.target.value)}
            />
            {evidenceHash && (
              <p className="font-mono text-[11px] text-emerald-700 break-all">
                SHA-256: {evidenceHash}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setSubmitOpen(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Submit Appeal'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Inspect / Resolve Drawer */}
      <Drawer
        open={Boolean(inspectAppeal)}
        onClose={() => !resolving && setInspectAppeal(null)}
        title={inspectAppeal ? `Appeal ${inspectAppeal.appealId}` : 'Appeal Details'}
        subtitle={inspectAppeal?.challanNumber}
      >
        {inspectAppeal && (
          <div className="space-y-4">
            {resolveError && (
              <Alert variant="error" title="Decision Blocked">
                {resolveError}
              </Alert>
            )}

            <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <StatusBadge status={inspectAppeal.status} />
                <span className="font-mono text-slate-500">{inspectAppeal.createdAt}</span>
              </div>
              <p><strong>Challan:</strong> {inspectAppeal.challanNumber} ({inspectAppeal.registrationNumber})</p>
              <p><strong>Appellant:</strong> {inspectAppeal.ownerName}</p>
              <p className="pt-1 text-[#17243A] leading-relaxed">
                <strong>Reason:</strong> {inspectAppeal.reason}
              </p>
              {inspectAppeal.evidenceReference && (
                <p><strong>Evidence Reference:</strong> {inspectAppeal.evidenceReference}</p>
              )}
              {inspectAppeal.evidenceHash && (
                <p className="font-mono text-[11px] break-all">
                  <strong>SHA-256:</strong> {inspectAppeal.evidenceHash}
                </p>
              )}
            </div>

            {inspectAppeal.adminDecisionNotes && (
              <div className="rounded-lg border border-sky-200 bg-sky-50 p-3.5 text-xs space-y-1">
                <p className="font-semibold text-sky-900 flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  Administrative Decision Rationale
                </p>
                <p className="text-sky-950">{inspectAppeal.adminDecisionNotes}</p>
              </div>
            )}

            {isAdmin &&
              !['Approved - Waived', 'Rejected'].includes(inspectAppeal.status) && (
                <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                  <label
                    htmlFor="apl-decision-notes"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Mandatory Administrative Decision Notes *
                  </label>
                  <textarea
                    id="apl-decision-notes"
                    rows={3}
                    value={decisionNotes}
                    onChange={(e) => setDecisionNotes(e.target.value)}
                    placeholder="Document verification findings before waiving or upholding..."
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-xs"
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={resolving}
                      onClick={() => handleResolve('Approved - Waived')}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#37D6A0]" aria-hidden="true" />
                      Approve &amp; Waive Unpaid Challan
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={resolving}
                      onClick={() => handleResolve('Under Review')}
                    >
                      Mark Under Review
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={resolving}
                      onClick={() => handleResolve('Rejected')}
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject Appeal
                    </Button>
                  </div>
                </div>
              )}
          </div>
        )}
      </Drawer>
    </div>
  )
}
