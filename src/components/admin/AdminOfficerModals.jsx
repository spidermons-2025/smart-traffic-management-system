import { ShieldCheck } from 'lucide-react'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { InputField } from '../ui/InputField'
import { Modal } from '../ui/Modal'

/**
 * Extracted Admin Officer provisioning preview & details modals
 * backed by the keyboard-accessible Modal primitive.
 */
export function AdminOfficerModals({
  showAddOfficerPreview,
  onCloseAddPreview,
  onAcknowledgeAddPreview,
  managedOfficerPreview,
  onCloseManagedPreview,
}) {
  return (
    <>
      <Modal
        open={Boolean(showAddOfficerPreview)}
        onClose={onCloseAddPreview}
        icon={ShieldCheck}
        maxWidthClass="max-w-lg"
        subtitle="UI PREVIEW ONLY"
        title="Provision New Traffic Officer"
        bodyClassName="p-6 space-y-4"
        footer={
          <>
            <Button variant="secondary" size="sm" onClick={onCloseAddPreview}>
              Close Preview
            </Button>
            <Button variant="primary" size="sm" onClick={onAcknowledgeAddPreview}>
              Acknowledge Policy
            </Button>
          </>
        }
      >
        <Alert variant="warning" title="Trusted Provisioning Boundary">
          Privileged Officer accounts are never created directly from client-side
          browsers on Firebase Spark. Create new Officer Auth users in Firebase Console
          and assign role metadata safely.
        </Alert>
        <InputField
          id="prev-off-name"
          label="Officer Full Name"
          placeholder="e.g., Inspector Kavita Deshpande"
        />
        <InputField
          id="prev-off-badge"
          label="Department Badge Number"
          placeholder="e.g., TRF-MTR-209"
        />
        <InputField
          id="prev-off-zone"
          label="Assigned Enforcement Zone"
          placeholder="e.g., Zone A — MG Road"
        />
      </Modal>

      <Modal
        open={Boolean(managedOfficerPreview)}
        onClose={onCloseManagedPreview}
        icon={ShieldCheck}
        maxWidthClass="max-w-md"
        subtitle={
          managedOfficerPreview
            ? `${managedOfficerPreview.id} • ROSTER PROFILE`
            : ''
        }
        title={managedOfficerPreview?.name || 'Officer Profile'}
        bodyClassName="p-6 space-y-4 text-sm"
        footer={
          <Button variant="primary" size="sm" onClick={onCloseManagedPreview}>
            Done
          </Button>
        }
      >
        {managedOfficerPreview && (
          <>
            <div className="space-y-2 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] p-4 text-xs text-[#17243A]">
              <p>
                <strong>Badge:</strong>{' '}
                <span className="font-mono">{managedOfficerPreview.badgeNumber}</span>
              </p>
              <p>
                <strong>Zone:</strong> {managedOfficerPreview.assignedZone}
              </p>
              <p>
                <strong>Shift:</strong> {managedOfficerPreview.shift}
              </p>
              <p>
                <strong>Assigned Cases:</strong> {managedOfficerPreview.assignedCases}
              </p>
            </div>
            <p className="text-xs text-[#64748B]">
              Role mutations remain locked to Firebase Console to prevent client-side
              privilege escalation.
            </p>
          </>
        )}
      </Modal>
    </>
  )
}
