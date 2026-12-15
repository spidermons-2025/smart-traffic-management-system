import { cn } from '../../utils/cn'

const STATUS_STYLE_MAP = {
  // Active / Success / Paid / Approved / Verified / Resolved / Completed
  Active: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Approved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  APPROVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  PUBLISHED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Approved - Waived': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Verified: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Paid: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Successful: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Resolved: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'NS-Green': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'EW-Green': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Paid (Sample)': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Valid (Sample)': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Exempt (EV)': 'bg-emerald-50 text-emerald-800 border-emerald-200',
  'Challan Issued': 'bg-emerald-50 text-emerald-800 border-emerald-200',

  // Pending / Review / Expiring / Maintenance / Submitted
  Pending: 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  Submitted: 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  Maintenance: 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  'Pending Payment': 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  'Pending Review': 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  'Pending Verification': 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  'Expiring Soon': 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  Medium: 'bg-[#FEF3D9] text-[#8F5A00] border-[#F5A623]/40',
  'On Leave': 'bg-slate-100 text-slate-700 border-slate-300',
  Inactive: 'bg-slate-100 text-slate-600 border-slate-300',
  Offline: 'bg-slate-100 text-slate-700 border-slate-300',
  Unpaid: 'bg-slate-100 text-slate-700 border-slate-300',
  Low: 'bg-slate-100 text-slate-700 border-slate-300',

  // Disputed / Assigned / Under Review / Initiated / Adaptive / In Progress
  Disputed: 'bg-sky-50 text-sky-800 border-sky-200',
  Assigned: 'bg-sky-50 text-sky-800 border-sky-200',
  Initiated: 'bg-sky-50 text-sky-800 border-sky-200',
  Adaptive: 'bg-cyan-50 text-cyan-800 border-cyan-200',
  'In Progress': 'bg-sky-50 text-sky-800 border-sky-200',
  'Under Review': 'bg-indigo-50 text-indigo-800 border-indigo-200',
  UNDER_REVIEW: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  DRAFT: 'bg-slate-100 text-slate-700 border-slate-300',
  ARCHIVED: 'bg-slate-100 text-slate-600 border-slate-300',
  'Emergency Priority': 'bg-purple-50 text-purple-800 border-purple-200',

  // Rejected / Suspended / Cancelled / Failed / Expired / High / Critical / All-Red
  Rejected: 'bg-red-50 text-red-800 border-red-200',
  Cancelled: 'bg-red-50 text-red-800 border-red-200',
  Failed: 'bg-red-50 text-red-800 border-red-200',
  Suspended: 'bg-red-50 text-red-800 border-red-200',
  'All-Red': 'bg-red-50 text-red-800 border-red-200',
  'Expired (Sample)': 'bg-red-50 text-red-800 border-red-200',
  High: 'bg-orange-50 text-orange-800 border-orange-200',
  Critical: 'bg-red-50 text-red-800 border-red-200',
}

/**
 * Semantic status pill distinguishing E-Challan, Payment, Violation, Vehicle, and Account states.
 */
export function StatusBadge({ status, className }) {
  const styles =
    STATUS_STYLE_MAP[status] || 'bg-slate-100 text-slate-700 border-slate-200'

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        styles,
        className
      )}
    >
      {status}
    </span>
  )
}
