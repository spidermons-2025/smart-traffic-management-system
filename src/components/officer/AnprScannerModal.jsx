import { useState } from 'react'
import { Camera, CheckCircle2, FilePlus2, ScanLine, Search, ShieldAlert } from 'lucide-react'
import { anprService } from '../../services/anprService'
import { dashboardDataService } from '../../services/dashboardDataService'
import { computeFileSha256 } from '../../utils/cryptoHash'
import { formatRegistrationNumber, normalizeRegistrationNumber } from '../../utils/validation'
import { StatusBadge } from '../dashboard/StatusBadge'
import { Alert } from '../ui/Alert'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'

/**
 * Modular ANPR (Automatic Number Plate Recognition) & Registry Lookup Assistant.
 * Never fabricates OCR plates when an external OCR engine is unconfigured; enforces
 * human verification and searches Cloud Firestore vehicle records cleanly.
 */
export function AnprScannerModal({ open, onClose, onSelectVerifiedVehicle }) {
  const [imageFile, setImageFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [fileHash, setFileHash] = useState('')
  const [plateInput, setPlateInput] = useState('')
  const [ocrState, setOcrState] = useState({ running: false, confidence: null, notice: '', error: '' })
  const [lookupResult, setLookupResult] = useState(null)
  const [lookupLoading, setLookupLoading] = useState(false)

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setLookupResult(null)
    try {
      const sha = await computeFileSha256(file)
      setFileHash(sha)
    } catch {
      setFileHash('')
    }

    setOcrState({ running: true, confidence: null, notice: '', error: '' })
    const res = await anprService.recognizePlate(file)
    if (res.success) {
      setPlateInput(res.plate)
      setOcrState({
        running: false,
        confidence: res.confidence,
        notice: 'ANPR candidate extracted. Verify and correct plate manually before enforcement.',
        error: '',
      })
    } else {
      setOcrState({
        running: false,
        confidence: null,
        notice: '',
        error: res.error,
      })
    }
  }

  const handleRegistryLookup = async (e) => {
    e.preventDefault()
    const norm = normalizeRegistrationNumber(plateInput)
    if (!norm) return
    setLookupLoading(true)
    const matches = await dashboardDataService.searchVehicles({ search: norm })
    setLookupLoading(false)
    const exact =
      matches.find((v) => v.normalizedRegistrationNumber === norm) || matches[0] || null
    setLookupResult({ searchedPlate: formatRegistrationNumber(norm), vehicle: exact })
  }

  return (
    <Modal open={open} onClose={onClose} title="Modular ANPR & Plate Verification" size="lg">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge variant={anprService.isConfigured() ? 'green' : 'amber'}>
            <ScanLine className="h-3 w-3" aria-hidden="true" />
            {anprService.isConfigured() ? 'External ANPR Endpoint Active' : 'Manual Plate Fallback Mode'}
          </Badge>
          <span className="text-xs text-[#74839A]">
            Human verification required before enforcement actions
          </span>
        </div>

        <p className="text-xs text-[#74839A]">{anprService.getStatusSummary()}</p>

        <div className="rounded-lg border border-dashed border-slate-300 bg-[#F5F7FB] p-4 space-y-2">
          <label
            htmlFor="anpr-file-input"
            className="inline-flex items-center gap-2 text-xs font-semibold text-[#17243A] cursor-pointer"
          >
            <Camera className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
            Select Vehicle / Plate Image (JPG, PNG, WEBP)
          </label>
          <input
            id="anpr-file-input"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="block w-full text-xs text-slate-600"
          />
          {previewUrl && (
            <div className="mt-2 flex flex-col sm:flex-row gap-3 items-start">
              <img
                src={previewUrl}
                alt="Selected ANPR evidence preview"
                className="h-28 w-44 rounded-md border border-slate-200 object-cover"
              />
              {fileHash && (
                <div className="text-[11px] font-mono text-slate-600 break-all space-y-1">
                  <p className="font-semibold text-[#17243A]">
                    File: {imageFile?.name}
                  </p>
                  <p>SHA-256: {fileHash}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {ocrState.running && (
          <Alert variant="info" title="Running OCR Extraction...">
            Sending image to configured ANPR endpoint...
          </Alert>
        )}
        {ocrState.error && (
          <Alert variant="warning" title="ANPR OCR Unavailable — Manual Verification Required">
            {ocrState.error}
          </Alert>
        )}
        {ocrState.notice && (
          <Alert variant="success" title="OCR Candidate Ready">
            {ocrState.notice}{' '}
            {ocrState.confidence != null && `(Confidence: ${(ocrState.confidence * 100).toFixed(1)}%)`}
          </Alert>
        )}

        <form onSubmit={handleRegistryLookup} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[200px]">
            <InputField
              id="anpr-plate-input"
              label="Human-Verified Registration Plate"
              placeholder="e.g. WB-99-QA-2026"
              value={plateInput}
              onChange={(e) => setPlateInput(e.target.value.toUpperCase())}
              className="font-mono uppercase"
            />
          </div>
          <Button type="submit" variant="primary" size="md" disabled={lookupLoading || !plateInput.trim()}>
            <Search className="h-4 w-4" aria-hidden="true" />
            {lookupLoading ? 'Searching...' : 'Search Registry'}
          </Button>
        </form>

        {lookupResult && (
          <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            {lookupResult.vehicle ? (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    <span className="font-mono text-sm font-bold text-[#101B32]">
                      {lookupResult.vehicle.registrationNumber}
                    </span>
                  </div>
                  <StatusBadge status={lookupResult.vehicle.status} />
                </div>
                <p className="text-xs text-slate-600">
                  {lookupResult.vehicle.manufacturer} {lookupResult.vehicle.model} •{' '}
                  {lookupResult.vehicle.vehicleType} • Owner: {lookupResult.vehicle.ownerName}
                </p>
                {onSelectVerifiedVehicle && lookupResult.vehicle.status === 'Verified' && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      onSelectVerifiedVehicle(lookupResult.vehicle, {
                        fileHash,
                        fileName: imageFile?.name || '',
                      })
                      onClose()
                    }}
                  >
                    <FilePlus2 className="h-3.5 w-3.5 text-[#FFB547]" aria-hidden="true" />
                    Pre-fill Violation Report
                  </Button>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs text-amber-800">
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  No vehicle registered under{' '}
                  <strong className="font-mono">{lookupResult.searchedPlate}</strong>.
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  )
}
