import { useState } from 'react'
import { Eye, FileCheck2, Lock, Plus, ShieldAlert, Upload } from 'lucide-react'
import { dashboardDataService } from '../../services/dashboardDataService'
import { computeFileSha256 } from '../../utils/cryptoHash'
import { DataTable } from '../dashboard/DataTable'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'
import { PageHeader } from '../ui/PageHeader'

/**
 * Digital Evidence Vault (Admin & Officer Portal).
 * Computes SHA-256 cryptographic checksums client-side and logs metadata & access
 * history in Cloud Firestore while respecting Firebase Spark Storage restrictions.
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
  const [modalOpen, setModalOpen] = useState(false)
  const [relatedType, setRelatedType] = useState('Violation')
  const [relatedId, setRelatedId] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [sha256Hash, setSha256Hash] = useState('')
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')
  const [selectedRecord, setSelectedRecord] = useState(null)

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setSelectedFile(file)
    setFormError('')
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
      setFormError('Select a linked Violation/Incident ID and a local file first.')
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
    await dashboardDataService.logEvidenceAccess(rec.evidenceId, currentUser)
    onChanged?.()
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Chain-of-Custody Metadata"
        title="Digital Evidence Vault"
        description="Maintain SHA-256 upload integrity hashes, file metadata, and audited access counts linked to Violations and Incidents."
        badges={
          <>
            <Badge variant="green">SHA-256 Web Crypto Active</Badge>
            <Badge variant="amber">Spark Tier: Local Binary / Metadata Sync</Badge>
          </>
        }
        actions={
          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setFormError('')
              setSelectedFile(null)
              setSha256Hash('')
              setRelatedId(violations[0]?.violationId || incidents[0]?.incidentId || '')
              setModalOpen(true)
            }}
          >
            <Plus className="h-4 w-4 text-[#FFB547]" aria-hidden="true" />
            Register Evidence Hash
          </Button>
        }
      />

      <Alert variant="warning" title="Integrity Checksum Scope & Spark Storage Limitation">
        Cloud binary file storage is disabled under the Firebase Spark plan, so raw media
        remains on the operator device instead of unrestricted public URLs. A SHA-256 hash
        verifies file consistency from upload time onward—it does <strong>not</strong>{' '}
        cryptographically prove whether media was modified before capture.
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
                Audit &amp; Details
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
                value={relatedType}
                onChange={(e) => setRelatedType(e.target.value)}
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
              Select Evidence File to Compute SHA-256
            </label>
            <input
              id="evd-file"
              type="file"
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

      {/* Details Modal */}
      <Modal
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord ? `Evidence Record ${selectedRecord.evidenceId}` : 'Evidence'}
        size="md"
      >
        {selectedRecord && (
          <div className="space-y-3 text-xs">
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
                <strong>SHA-256 Digest:</strong> {selectedRecord.sha256Hash}
              </p>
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
