import { useState } from 'react'
import { AlertOctagon, PhoneCall, ShieldAlert, Siren } from 'lucide-react'
import {
  CITIZEN_EMERGENCY_SAFETY_NOTICE,
  OFFICIAL_EMERGENCY_HELPLINES,
} from '../../constants/emergencyConstants'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'

/**
 * Prominent Citizen Emergency SOS trigger with a mandatory two-step confirmation
 * modal so accidental dashboard clicks never initiate an emergency submission.
 */
export function CitizenSosButton({
  onConfirm,
  variant = 'banner',
  className = '',
}) {
  const [confirmOpen, setConfirmOpen] = useState(false)

  const handleProceed = () => {
    setConfirmOpen(false)
    if (onConfirm) onConfirm()
  }

  return (
    <>
      {variant === 'banner' ? (
        <div
          className={`rounded-2xl border-2 border-red-200 bg-gradient-to-r from-red-50 via-white to-red-50/70 p-4 sm:p-5 shadow-sm ${className}`}
          role="region"
          aria-label="Emergency SOS Quick Access"
        >
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-600 text-white shadow-md shadow-red-600/25">
                <Siren className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm sm:text-base font-bold text-red-950">
                    Emergency SOS &amp; Road Hazard Reporting
                  </h2>
                  <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-800 border border-red-200">
                    24/7 Intake
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-slate-700 max-w-2xl">
                  Report road accidents, medical emergencies, fires, floods, or active road
                  hazards directly to Traffic Command. For immediate life-threatening danger,
                  call{' '}
                  <a
                    href="tel:112"
                    className="font-bold text-red-800 underline hover:text-red-900"
                  >
                    112
                  </a>{' '}
                  directly.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              aria-label="Open Emergency SOS confirmation dialog"
              className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-red-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-red-600/25 hover:bg-red-700 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 transition-all cursor-pointer"
            >
              <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Emergency SOS</span>
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          aria-label="Open Emergency SOS confirmation dialog"
          className={`inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-xs sm:text-sm font-bold text-white shadow-sm shadow-red-600/25 hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 transition-colors cursor-pointer ${className}`}
        >
          <Siren className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Emergency SOS</span>
        </button>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        icon={AlertOctagon}
        title="Confirm Emergency SOS Reporting"
        subtitle="Step 1 of 2 • Safety Verification"
        maxWidthClass="max-w-lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <button
              type="button"
              onClick={handleProceed}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 cursor-pointer transition-colors"
            >
              <Siren className="h-4 w-4" aria-hidden="true" />
              Proceed to Emergency Report Form
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 space-y-2">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="h-4 w-4 shrink-0 text-red-700 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-red-900">
                  Important Emergency Safety Notice
                </p>
                <p className="text-xs leading-relaxed text-red-800">
                  {CITIZEN_EMERGENCY_SAFETY_NOTICE}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[#101B2D] flex items-center gap-1.5">
              <PhoneCall className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
              Official Emergency Helplines (Immediate Danger)
            </p>
            <div className="grid grid-cols-2 gap-2">
              {OFFICIAL_EMERGENCY_HELPLINES.map((item) => (
                <a
                  key={item.number}
                  href={`tel:${item.number}`}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs hover:border-red-300 hover:bg-red-50/40 transition-colors"
                >
                  <span className="font-medium text-slate-700">{item.label}</span>
                  <span className="font-mono font-bold text-red-700">{item.number}</span>
                </a>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Continuing opens the dedicated Emergency Reporting form where you can select
            an emergency category, share your GPS or manual location, and submit an alert
            to Traffic Command. No emergency alert has been sent yet.
          </p>
        </div>
      </Modal>
    </>
  )
}
