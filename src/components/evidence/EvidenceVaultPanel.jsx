import { useEffect, useMemo, useState } from 'react'
import {
  CheckCircle2,
  Clock,
  Eye,
  FileCheck2,
  GitBranch,
  Lock,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Upload,
  XCircle,
} from 'lucide-react'
import { dashboardDataService } from '../../services/dashboardDataService'
import {
  computeEvidenceRetentionStatus,
  evidenceStorageService,
  validateEvidenceFile,
  verifyLocalFileIntegrity,
} from '../../services/evidenceStorageService'
import { computeFileSha256 } from '../../utils/cryptoHash'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'
import { useLanguage } from '../../context/useLanguage'

/**
 * Professional Digital Evidence Chain & Vault (Admin & Officer Portal).
 * - Modular storage adapter (Spark metadata mode + configurable signed-cloud hook)
 * - Strict MIME/extension/size/role validation
 * - Client-side SHA-256 checksum registration & local file re-verification
 * - Auditable evidence timeline & retention status
 */
export function EvidenceVaultPanel({
  records = [],
  violations = [],
  incidents = [],
  loading,
  error,
  onRetry,
  currentUser,
  onChanged,
  onNotify,
}) {
  const { tLabel } = useLanguage()
  const provider = evidenceStorageService.getActiveStorageProvider()
  const isAdmin = currentUser?.roleKey === 'admin'

  const [modalOpen, setModalOpen] = useState(false)
  const [relatedType, setRelatedType] = useState('Violation')
  const [relatedId, setRelatedId] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [sha256Hash, setSha256Hash] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [selectedRecord, setSelectedRecord] = useState(null)
  const [verifyResult, setVerifyResult] = useState(null)
  const [verifying, setVerifying] = useState(false)
  const [auditLogs, setAuditLogs] = useState([])

  useEffect(() => {
    if (!isAdmin) return
    let active = true
    dashboardDataService
      .getAllAuditLogs(120)
      .then((logs) => {
        if (active && Array.isArray(logs)) setAuditLogs(logs)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [isAdmin, records.length])

  const selectedTimeline = useMemo(() => {
    if (!selectedRecord) return []
    const events = [
      {
        stage: 'Upload / Hash Registered',
        actor: `${selectedRecord.uploadedByName || 'Officer'} (${selectedRecord.uploadedByRole || 'office'})`,
        timestamp: selectedRecord.createdAt || 'Recorded',
        detail: `Registered ${selectedRecord.fileName} (${(Number(selectedRecord.fileSize || 0) / 1024).toFixed(1)} KB) linked to ${selectedRecord.relatedType} ${selectedRecord.relatedId}.`,
      },
    ]

    const matchingLogs = auditLogs
      .filter((l) => l.targetId === selectedRecord.evidenceId)
      .slice()
      .reverse()

    for (const log of matchingLogs) {
      if (log.action === 'Evidence Hash Recorded') continue
      events.push({
        stage: log.action || 'Access Event',
        actor: `${log.actorName || 'Operator'} (${log.actorRole || 'system'})`,
        timestamp: log.timestamp || 'Recorded',
        detail: log.description || 'Evidence metadata inspected.',
      })
    }

    if (selectedRecord.lastAccessedAt && matchingLogs.length === 0) {
      events.push({
        stage: 'Last Audited Access',
        actor: 'Authorized Operator',
        timestamp: selectedRecord.lastAccessedAt,
        detail: `Total recorded inspection events: ${selectedRecord.accessCount}.`,
      })
    }

    const retention = computeEvidenceRetentionStatus(selectedRecord)
    events.push({
      stage: 'Retention Policy',
      actor: 'System Policy',
      timestamp: `${retention.policyDays}-day window`,
      detail: `${retention.status}${retention.daysRemaining != null ? ` (${retention.daysRemaining} days remaining)` : ''}.`,
    })

    return events
  }, [selectedRecord, auditLogs])

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setFormError('')
    const validation = validateEvidenceFile(file, currentUser)
    if (!validation.valid) {
      setSelectedFile(null)
      setSha256Hash('')
      setFormError(validation.error)
      return
    }
    setSelectedFile(file)
    try {
      const hash = await computeFileSha256(file)
      setSha256Hash(hash)
    } catch (err) {
      setFormError(err?.message || 'Unable to compute SHA-256 checksum.')
    }
  }

  const handleRecordSave = async (e) => {
    e.preventDefault()
    if (!relatedId.trim() || !selectedFile || !sha256Hash) {
      setFormError('Select a linked Violation/Incident ID and a valid local file first.')
      return
    }
    setSaving(true)
    const res = await dashboardDataService.recordEvidenceMetadata(
      {
        relatedType,
        relatedId: relatedId.trim(),
        fileName: selectedFile.name,
        fileType: selectedFile.type || 'application/octet-stream',
        fileSize: selectedFile.size,
        sha256Hash,
      },
      currentUser
    )
    setSaving(false)
    if (!res.success) {
      setFormError(res.error)
      return
    }
    onNotify?.({
      variant: 'success',
      title: 'Evidence Checksum Stored',
      message: res.message,
    })
    setModalOpen(false)
    setSelectedFile(null)
    setSha256Hash('')
    setRelatedId('')
    onChanged?.()
  }

  const handleInspectRecord = async (rec) => {
    setSelectedRecord(rec)
    setVerifyResult(null)
    await dashboardDataService.logEvidenceAccess(rec.evidenceId, currentUser)
    onChanged?.()
  }

  const handleVerifyLocalFile = async (e) => {
    const file = e.target.files?.[0]
    if (!file || !selectedRecord) return
    setVerifying(true)
    try {
      const result = await verifyLocalFileIntegrity(file, selectedRecord.sha256Hash)
      setVerifyResult({ ...result, fileName: file.name })
    } catch (err) {
      setVerifyResult({
        matched: false,
        statusLabel: 'Verification Error',
        scopeNote: err?.message || 'Could not compute SHA-256 on selected file.',
      })
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Professional Evidence Chain"
        title="Digital Evidence Vault"
        description="Maintain validated file metadata, SHA-256 upload integrity digests, local file re-verification, and auditable access timelines linked to Violations and Incidents."
        badges={
          <>
            <Badge variant="green">SHA-256 Web Crypto Active</Badge>
            <Badge variant={provider.permanentUploadSupported ? 'cyan' : 'amber'}>
              {provider.label}
            </Badge>
          </>
        }
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              const hasViolations = violations.length > 0
              const defaultType = hasViolations ? 'Violation' : 'Incident'
              setFormError('')
              setSelectedFile(null)
              setSha256Hash('')
              setRelatedType(defaultType)
              setRelatedId(
                hasViolations
                  ? violations[0]?.violationId || ''
                  : incidents[0]?.incidentId || ''
              )
              setModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
            {tLabel('Register Evidence Hash')}
          </Button>
        }
      />

      <Alert variant="warning" title="Evidence Chain Scope & Storage Disclosure">
        {evidenceStorageService.getStoragePolicyNotice()} A SHA-256 hash verifies file
        integrity from upload time onward—it does <strong>not</strong> cryptographically
        prove pre-capture authenticity. Unrestricted public bucket URLs are never used.
      </Alert>

      <DataTable
        loading={loading}
        error={error}
        onRetry={onRetry}
        rows={records}
        rowKey="evidenceId"
        emptyTitle="No evidence vault records logged"
        emptyDescription="Register a violation or incident file checksum to record metadata and access audit logs."
        columns={[
          {
            key: 'evidenceId',
            label: 'Evidence ID',
            render: (r) => (
              <span className="font-mono text-xs font-semibold text-[#101B32]">
                {r.evidenceId}
              </span>
            ),
          },
          {
            key: 'relatedId',
            label: 'Linked Case',
            render: (r) => (
              <span className="font-mono text-xs">
                {r.relatedType}: {r.relatedId}
              </span>
            ),
          },
          {
            key: 'fileName',
            label: 'File Metadata',
            render: (r) => (
              <div className="text-xs">
                <p className="font-semibold text-[#17243A]">{r.fileName}</p>
                <p className="text-[#74839A]">
                  {r.fileType} • {(Number(r.fileSize || 0) / 1024).toFixed(1)} KB
                </p>
              </div>
            ),
          },
          {
            key: 'sha256Hash',
            label: 'SHA-256 Integrity Ref',
            render: (r) => (
              <span className="font-mono text-[11px] text-slate-600">
                {r.sha256Hash ? `${r.sha256Hash.slice(0, 16)}…` : '—'}
              </span>
            ),
          },
          {
            key: 'uploadedByName',
            label: 'Uploaded By',
            render: (r) => (
              <span className="text-xs">
                {r.uploadedByName} ({r.uploadedByRole})
              </span>
            ),
          },
          {
            key: 'accessCount',
            label: 'Audited Views',
            render: (r) => (
              <span className="font-mono text-xs font-semibold">{r.accessCount}</span>
            ),
          },
          {
            key: 'actions',
            label: 'Inspect',
            render: (r) => (
              <Button variant="secondary" size="sm" onClick={() => handleInspectRecord(r)}>
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Verify &amp; Timeline
              </Button>
            ),
          },
        ]}
      />

      {/* Register Hash Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title="Register Evidence Integrity Hash"
        size="md"
      >
        <form onSubmit={handleRecordSave} className="space-y-4">
          {formError && (
            <Alert variant="error" title="Validation Error">
              {formError}
            </Alert>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="evd-type" className="block text-sm font-medium text-slate-800">
                Related Record Type
              </label>
              <select
                id="evd-type"
                name="relatedType"
                value={relatedType}
                onChange={(e) => {
                  const nextType = e.target.value
                  setRelatedType(nextType)
                  setRelatedId(
                    nextType === 'Violation'
                      ? violations[0]?.violationId || ''
                      : incidents[0]?.incidentId || ''
                  )
                }}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="Violation">Violation</option>
                <option value="Incident">Incident</option>
              </select>
            </div>
            <InputField
              id="evd-related-id"
              label="Case ID (Violation / Incident) *"
              placeholder="VIO-... or INC-..."
              required
              value={relatedId}
              onChange={(e) => setRelatedId(e.target.value)}
            />
          </div>

          <div className="rounded-lg border border-dashed border-slate-300 bg-[#F5F7FB] p-4 space-y-2">
            <label
              htmlFor="evd-file"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#17243A] cursor-pointer"
            >
              <Upload className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
              Select Evidence File (JPG, PNG, WEBP, PDF • max 5 MB)
            </label>
            <input
              id="evd-file"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={handleFileChange}
              className="block w-full text-xs text-slate-600"
            />
            {sha256Hash && (
              <p className="font-mono text-[11px] text-emerald-700 break-all">
                SHA-256: {sha256Hash}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={saving || !sha256Hash}>
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'Logging...' : 'Save Metadata & Hash'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Details, Integrity Re-Verification & Auditable Timeline Modal */}
      <Modal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord ? `Evidence Chain — ${selectedRecord.evidenceId}` : 'Evidence'}
        size="lg"
      >
        {selectedRecord && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={selectedRecord.verificationStatus} />
              <Badge variant="navy">
                <Lock className="h-3 w-3" aria-hidden="true" />
                Restricted Role Access
              </Badge>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-4 space-y-1.5">
              <p><strong>Linked Entity:</strong> {selectedRecord.relatedType} ({selectedRecord.relatedId})</p>
              <p><strong>File Name:</strong> {selectedRecord.fileName}</p>
              <p><strong>MIME Type / Size:</strong> {selectedRecord.fileType} • {(selectedRecord.fileSize / 1024).toFixed(1)} KB</p>
              <p><strong>Uploaded By:</strong> {selectedRecord.uploadedByName}</p>
              <p><strong>Timestamp:</strong> {selectedRecord.createdAt || 'Recorded'}</p>
              <p><strong>Total Access Events:</strong> {selectedRecord.accessCount + 1}</p>
              <p className="font-mono break-all pt-1">
                <strong>Stored SHA-256 Digest:</strong> {selectedRecord.sha256Hash}
              </p>
            </div>

            {/* Client-side Integrity Re-Verification */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
              <p className="font-semibold uppercase tracking-wider text-[#17243A] flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
                Verify Local File Against Stored SHA-256 Digest
              </p>
              <input
                type="file"
                aria-label="Select local file to verify SHA-256 integrity"
                onChange={handleVerifyLocalFile}
                disabled={verifying}
                className="block w-full text-xs text-slate-600"
              />
              {verifying && <p className="text-slate-500">Computing SHA-256 digest...</p>}
              {verifyResult && (
                <div
                  className={`rounded-md border p-3 space-y-1 ${
                    verifyResult.matched
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                      : 'border-red-200 bg-red-50 text-red-950'
                  }`}
                >
                  <p className="font-semibold flex items-center gap-1.5">
                    {verifyResult.matched ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-600" aria-hidden="true" />
                    )}
                    {verifyResult.statusLabel} ({verifyResult.fileName})
                  </p>
                  <p className="text-[11px]">{verifyResult.scopeNote}</p>
                  {verifyResult.computedHash && (
                    <p className="font-mono text-[10px] break-all">
                      Computed: {verifyResult.computedHash}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Auditable Evidence Timeline */}
            <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
              <p className="font-semibold uppercase tracking-wider text-[#17243A] flex items-center gap-1.5">
                <GitBranch className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
                Auditable Evidence Timeline
              </p>
              <ol className="relative border-l border-slate-200 pl-4 space-y-2.5">
                {selectedTimeline.map((evt, idx) => (
                  <li key={`${evt.stage}-${idx}`}>
                    <span className="absolute -left-1.5 mt-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#101B2D]" />
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className="font-semibold text-[#101B2D]">{evt.stage}</span>
                      <span className="font-mono text-[10px] text-slate-500 flex items-center gap-1">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        {evt.timestamp}
                      </span>
                    </div>
                    <p className="text-slate-600">{evt.detail}</p>
                    <p className="text-[10px] text-slate-400">Actor: {evt.actor}</p>
                  </li>
                ))}
              </ol>
            </div>

            <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{selectedRecord.storageNote}</span>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
