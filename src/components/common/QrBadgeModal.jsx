import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { ExternalLink, QrCode, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

/**
 * Generates an ISO-18004 QR code containing ONLY a safe SmartTraffic verification
 * path (never personal contact info or private officer notes).
 */
export function QrBadgeModal({
  open,
  onClose,
  kind = 'vehicle',
  recordId = '',
  displayTitle = '',
  subtitle = '',
}) {
  const [dataUrl, setDataUrl] = useState('')
  const [qrError, setQrError] = useState('')

  const verifyPath = `/verify/${kind}/${encodeURIComponent(recordId)}`
  const fullUrl =
    typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${verifyPath}`
      : verifyPath

  useEffect(() => {
    let active = true
    if (!open || !recordId) return undefined
    QRCode.toDataURL(fullUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#101B32', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url)
          setQrError('')
        }
      })
      .catch((err) => {
        if (active) setQrError(err?.message || 'Unable to generate QR SVG')
      })
    return () => {
      active = false
    }
  }, [open, recordId, fullUrl])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={displayTitle || 'SmartTraffic QR Verification'}
      size="sm"
    >
      <div className="space-y-4 text-center">
        <div className="flex justify-center gap-2">
          <Badge variant="navy">
            <QrCode className="h-3 w-3 text-[#20C6D7]" aria-hidden="true" />
            Reference Only (Zero PII)
          </Badge>
        </div>

        {subtitle && <p className="text-xs text-[#74839A]">{subtitle}</p>}

        <div className="mx-auto inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          {qrError ? (
            <p className="text-xs text-red-600">{qrError}</p>
          ) : dataUrl ? (
            <img
              src={dataUrl}
              alt={`Verification QR for ${recordId}`}
              className="h-48 w-48"
            />
          ) : (
            <div className="h-48 w-48 animate-pulse rounded bg-slate-100" />
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-[#F5F7FB] p-3 text-left text-xs space-y-1">
          <p className="font-semibold text-[#17243A] flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#37D6A0]" aria-hidden="true" />
            Privacy &amp; Access Guarantee
          </p>
          <p className="text-[#74839A]">
            This QR code encodes only the verification URL (<span className="font-mono">{verifyPath}</span>).
            Citizen phone numbers, addresses, and private officer notes are never embedded.
          </p>
        </div>

        <div className="flex justify-center gap-2">
          <Link to={verifyPath} onClick={onClose}>
            <Button variant="primary" size="sm">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open Verification View
            </Button>
          </Link>
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </Modal>
  )
}
