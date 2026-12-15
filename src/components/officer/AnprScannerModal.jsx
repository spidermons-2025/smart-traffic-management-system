import { useEffect, useState } from 'react'
import { Camera, Car, CheckCircle2, FilePlus2, Globe, ScanLine, Search, ShieldAlert } from 'lucide-react'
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
  const [regionHint, setRegionHint] = useState('auto')
  const [proxyStatus, setProxyStatus] = useState({
    checked: anprService.isStatusChecked(),
    configured: anprService.isConfigured(),
  })
  const [ocrState, setOcrState] = useState({
    running: false,
    confidence: null,
    detectionScore: null,
    region: null,
    vehicle: null,
    candidates: [],
    processingTimeMs: null,
    notice: '',
    error: '',
  })
  const [lookupResult, setLookupResult] = useState(null)
  const [lookupLoading, setLookupLoading] = useState(false)

  useEffect(() => {
    if (!open) return undefined
    let active = true
    anprService.checkStatus().then((status) => {
      if (!active) return
      setProxyStatus({ checked: true, configured: Boolean(status.configured) })
    })
    return () => {
      active = false
    }
  }, [open])

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageFile(file)
    setPreviewUrl(URL.createObjectURL(file))
    setLookupResult(null)
    try {
      const sha = await computeFileSha256(file)
      setFileHash(sha)
    } catch {
      setFileHash('')
    }

    setOcrState({
      running: true,
      confidence: null,
      detectionScore: null,
      region: null,
      vehicle: null,
      candidates: [],
      processingTimeMs: null,
      notice: '',
      error: '',
    })
    const res = await anprService.recognizePlate(file, { regions: regionHint })
    setProxyStatus({ checked: true, configured: Boolean(res.available) })
    if (res.success) {
      setPlateInput(res.plate)
      setOcrState({
        running: false,
        confidence: res.confidence,
        detectionScore: res.detectionScore ?? null,
        region: res.region || null,
        vehicle: res.vehicle || null,
        candidates: res.candidates || [],
        processingTimeMs: res.processingTimeMs ?? null,
        notice: 'Plate Recognizer Snapshot candidate extracted. Human verification required — no challan is auto-issued.',
        error: '',
      })
    } else {
      setOcrState({
        running: false,
        confidence: null,
        detectionScore: null,
        region: null,
        vehicle: null,
        candidates: [],
        processingTimeMs: null,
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
          <Badge variant={proxyStatus.configured ? 'green' : 'amber'}>
            <ScanLine className="h-3 w-3" aria-hidden="true" />
            {proxyStatus.configured
              ? 'Plate Recognizer Cloud Proxy Active'
              : proxyStatus.checked
                ? 'Manual Plate Fallback Mode'
                : 'Checking ANPR Proxy...'}
          </Badge>
          <span className="text-xs text-[#74839A]">
            Verification assistant only — never auto-issues E-Challans
          </span>
        </div>

        <p className="text-xs text-[#74839A]">{anprService.getStatusSummary()}</p>

        <div className="rounded-lg border border-dashed border-slate-300 bg-[#F5F7FB] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label
              htmlFor="anpr-file-input"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#17243A] cursor-pointer"
            >
              <Camera className="h-4 w-4 text-[#20C6D7]" aria-hidden="true" />
              Select Vehicle / Plate Image (JPG, PNG, WEBP, max 3 MB)
            </label>
            <div className="flex items-center gap-2">
              <label
                htmlFor="anpr-region-hint"
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600"
              >
                <Globe className="h-3 w-3 text-[#20C6D7]" aria-hidden="true" />
                Region:
              </label>
              <select
                id="anpr-region-hint"
                name="anprRegionHint"
                value={regionHint}
                onChange={(e) => setRegionHint(e.target.value)}
                className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-[#17243A]"
              >
                <option value="auto">Auto-Detect (Global)</option>
                <option value="in">India (in)</option>
                <option value="us">United States (us)</option>
                <option value="gb">United Kingdom (gb)</option>
              </select>
            </div>
          </div>
          <input
            id="anpr-file-input"
            name="anprUploadFile"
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
          <div className="space-y-3">
            <Alert variant="success" title="Plate Recognizer Result Ready (Manual Verification Required)">
              <div className="space-y-1">
                <p>{ocrState.notice}</p>
                <div className="flex flex-wrap gap-3 pt-1 font-mono text-xs text-emerald-950">
                  {ocrState.confidence != null && (
                    <span>Plate Confidence: {(ocrState.confidence * 100).toFixed(1)}%</span>
                  )}
                  {ocrState.region?.code && (
                    <span>Region: {ocrState.region.code}</span>
                  )}
                  {ocrState.processingTimeMs != null && (
                    <span>Latency: {ocrState.processingTimeMs.toFixed(0)} ms</span>
                  )}
                </div>
              </div>
            </Alert>

            {ocrState.vehicle && (
              <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-[#17243A] space-y-1.5">
                <p className="flex items-center gap-1.5 font-semibold text-[#101B32]">
                  <Car className="h-3.5 w-3.5 text-[#20C6D7]" aria-hidden="true" />
                  Detected Vehicle Metadata
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-600">
                  {ocrState.vehicle.type && (
                    <span>Type: <strong className="text-[#101B32] capitalize">{ocrState.vehicle.type}</strong></span>
                  )}
                  {(ocrState.vehicle.make || ocrState.vehicle.model) && (
                    <span>
                      Make / Model:{' '}
                      <strong className="text-[#101B32] capitalize">
                        {[ocrState.vehicle.make, ocrState.vehicle.model].filter(Boolean).join(' ')}
                      </strong>
                    </span>
                  )}
                  {ocrState.vehicle.color && (
                    <span>Color: <strong className="text-[#101B32] capitalize">{ocrState.vehicle.color}</strong></span>
                  )}
                  {ocrState.vehicle.orientation && (
                    <span>View: <strong className="text-[#101B32] capitalize">{ocrState.vehicle.orientation}</strong></span>
                  )}
                </div>
              </div>
            )}

            {ocrState.candidates?.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-600">
                <span className="font-semibold">OCR Candidates:</span>
                {ocrState.candidates.map((cand) => (
                  <button
                    key={cand.plate}
                    type="button"
                    onClick={() => setPlateInput(cand.plate)}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono font-semibold text-[#101B32] hover:border-[#087BFF] cursor-pointer"
                  >
                    {cand.plate}
                    {cand.score != null ? ` (${Math.round(cand.score * 100)}%)` : ''}
                  </button>
                ))}
              </div>
            )}
          </div>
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
