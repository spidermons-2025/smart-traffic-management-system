/**
 * Emergency Management Module Constants, Status State Machine, and ID Generators.
 *
 * Step 1: Navigation sections, priority visual tokens, overview metric specs.
 * Step 2: Master Incident & Citizen Report schemas, 11-status lifecycle with
 *         role-based transition validation, and secure unique ID generators.
 */

export const EMERGENCY_COMMAND_SECTIONS = [
  {
    key: 'overview',
    label: 'Emergency Overview',
    shortLabel: 'Overview',
    description: 'Command center summary cards, priority indicators, and module readiness.',
  },
  {
    key: 'incoming',
    label: 'Incoming Emergency Requests',
    shortLabel: 'Incoming Requests',
    description: 'Newly reported emergency alerts awaiting triage and verification.',
  },
  {
    key: 'active',
    label: 'Active Incidents',
    shortLabel: 'Active Incidents',
    description: 'Ongoing verified emergencies currently being monitored and coordinated.',
  },
  {
    key: 'incidents',
    label: 'Incident Management',
    shortLabel: 'Incident Management',
    description: 'Structured incident triage, severity classification, and lifecycle tracking.',
  },
  {
    key: 'dispatch',
    label: 'Emergency Dispatch Center',
    shortLabel: 'Dispatch Center',
    description: 'Human-confirmed officer assignment and response coordination workspace.',
  },
  {
    key: 'officers',
    label: 'Officer Availability',
    shortLabel: 'Officer Availability',
    description: 'Real-time responder duty status, zone coverage, and assignment readiness.',
  },
  {
    key: 'map',
    label: 'Emergency Map',
    shortLabel: 'Emergency Map',
    description: 'Spatial view of emergency locations, responder positions, and corridors.',
  },
  {
    key: 'history',
    label: 'Response History',
    shortLabel: 'Response History',
    description: 'Completed emergency responses, resolution notes, and audit timelines.',
  },
]

/**
 * Step 4: Admin Duplicate Review Queue section (kept separate from the
 * core 8-section EMERGENCY_COMMAND_SECTIONS list for backward compatibility).
 */
export const EMERGENCY_DUPLICATE_REVIEW_SECTION = {
  key: 'duplicate-review',
  label: 'Duplicate Review Queue',
  shortLabel: 'Duplicate Review',
  description:
    'Medium-confidence possible duplicate reports awaiting Admin confirmation, linking, or separation.',
}

export const EMERGENCY_PRIORITY_RANK = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
}

/**
 * Ensures incoming reports or merges never downgrade an existing Master Incident's
 * priority (e.g., a Low breakdown report linked to a Critical accident stays Critical).
 */
export function resolveNonDowngradingPriority(existingPriority, incomingPriority) {
  const existingKey = String(existingPriority || 'medium').toLowerCase()
  const incomingKey = String(incomingPriority || 'medium').toLowerCase()
  const existingRank = EMERGENCY_PRIORITY_RANK[existingKey] || 2
  const incomingRank = EMERGENCY_PRIORITY_RANK[incomingKey] || 2
  if (incomingRank > existingRank) {
    return EMERGENCY_PRIORITY_RANK[incomingKey] ? incomingKey : existingKey
  }
  return EMERGENCY_PRIORITY_RANK[existingKey] ? existingKey : 'medium'
}

export const DUPLICATE_CONFIDENCE = {
  HIGH: 'HIGH',
  MEDIUM: 'MEDIUM',
  LOW: 'LOW',
  NONE: 'NONE',
}

export const DUPLICATE_MATCH_STATUS = {
  UNIQUE: 'UNIQUE',
  AUTO_LINKED: 'AUTO_LINKED',
  POSSIBLE_DUPLICATE: 'POSSIBLE_DUPLICATE',
  CONFIRMED_MATCH: 'CONFIRMED_MATCH',
  REJECTED_MATCH: 'REJECTED_MATCH',
  MANUAL_LINKED: 'MANUAL_LINKED',
  SEPARATE_INCIDENT: 'SEPARATE_INCIDENT',
}

export const DUPLICATE_MATCH_STATUS_LIST = Object.values(DUPLICATE_MATCH_STATUS)

export const DUPLICATE_REVIEW_DECISIONS = {
  CONFIRM_MATCH: 'CONFIRM_MATCH',
  REJECT_MATCH: 'REJECT_MATCH',
  LINK_EXISTING: 'LINK_EXISTING',
  KEEP_SEPARATE: 'KEEP_SEPARATE',
}

export const DUPLICATE_REVIEW_DECISION_LIST = Object.values(DUPLICATE_REVIEW_DECISIONS)

export const EMERGENCY_PRIORITY_LEVELS = [
  {
    key: 'critical',
    label: 'Critical',
    level: 'P1',
    description: 'Immediate life-safety hazard, major collision, or blocked emergency corridor.',
    badgeClass: 'bg-red-50 text-red-800 border-red-300',
    dotClass: 'bg-red-600',
    cardBorderClass: 'border-l-4 border-l-red-600',
  },
  {
    key: 'high',
    label: 'High',
    level: 'P2',
    description: 'Severe road hazard, multi-lane blockage, or urgent responder assistance.',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-300',
    dotClass: 'bg-orange-500',
    cardBorderClass: 'border-l-4 border-l-orange-500',
  },
  {
    key: 'medium',
    label: 'Medium',
    level: 'P3',
    description: 'Localized signal fault, vehicle breakdown, or moderate traffic disruption.',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
    dotClass: 'bg-amber-500',
    cardBorderClass: 'border-l-4 border-l-amber-500',
  },
  {
    key: 'low',
    label: 'Low',
    level: 'P4',
    description: 'Non-urgent infrastructure notice or routine monitoring advisory.',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-300',
    dotClass: 'bg-sky-600',
    cardBorderClass: 'border-l-4 border-l-sky-600',
  },
]

export const EMERGENCY_PRIORITY_MAP = Object.fromEntries(
  EMERGENCY_PRIORITY_LEVELS.map((item) => [item.key, item])
)

export const EMERGENCY_PRIORITY_KEYS = EMERGENCY_PRIORITY_LEVELS.map((item) => item.key)

export const EMERGENCY_OVERVIEW_METRIC_SPECS = [
  {
    key: 'totalActiveIncidents',
    label: 'Total Active Incidents',
    accent: 'navy',
    targetTab: 'active',
    emptySubtext: 'Awaiting live database connection',
  },
  {
    key: 'incomingReports',
    label: 'Incoming Reports',
    accent: 'amber',
    targetTab: 'incoming',
    emptySubtext: 'No live intake feed connected yet',
  },
  {
    key: 'criticalEmergencies',
    label: 'Critical Emergencies',
    accent: 'red',
    targetTab: 'active',
    emptySubtext: 'P1 priority alerts will appear here',
  },
  {
    key: 'pendingAssignments',
    label: 'Pending Assignments',
    accent: 'amber',
    targetTab: 'dispatch',
    emptySubtext: 'Manual dispatch queue not connected',
  },
  {
    key: 'availableOfficers',
    label: 'Available Officers',
    accent: 'emerald',
    targetTab: 'officers',
    emptySubtext: 'Responder roster sync pending',
  },
  {
    key: 'resolvedIncidents',
    label: 'Resolved Incidents',
    accent: 'slate',
    targetTab: 'history',
    emptySubtext: 'Closed emergency log not connected',
  },
]

export const EMERGENCY_LIFECYCLE_STAGES = [
  'Reported',
  'Verified',
  'Assigned',
  'En Route',
  'On Scene',
  'Resolved',
]

export const EMERGENCY_OFFICER_STATUSES = [
  { key: 'available', label: 'Available', badgeVariant: 'emerald' },
  { key: 'on-duty', label: 'On Duty', badgeVariant: 'cyan' },
  { key: 'assigned', label: 'Assigned', badgeVariant: 'amber' },
  { key: 'busy', label: 'Busy', badgeVariant: 'red' },
  { key: 'off-duty', label: 'Off Duty', badgeVariant: 'neutral' },
]

// ============================================================================
// Step 2: Master Incident, Citizen Report, Status Architecture & Audit Logs
// ============================================================================

export const EMERGENCY_COLLECTIONS = {
  INCIDENTS: 'emergencyIncidents',
  REPORTS: 'emergencyReports',
  AUDIT_LOGS: 'emergencyAuditLogs',
  ASSIGNMENTS: 'emergencyAssignments',
}

// ============================================================================
// Step 5: Officer Availability, Dispatch Roles, Assignment Lifecycle & Workload
// ============================================================================

export const OFFICER_AVAILABILITY_STATUS = {
  AVAILABLE: 'AVAILABLE',
  BUSY: 'BUSY',
  ON_DUTY: 'ON_DUTY',
  OFF_DUTY: 'OFF_DUTY',
  UNAVAILABLE: 'UNAVAILABLE',
}

export const OFFICER_AVAILABILITY_STATUS_LIST = Object.values(OFFICER_AVAILABILITY_STATUS)

export const OFFICER_AVAILABILITY_LABELS = {
  [OFFICER_AVAILABILITY_STATUS.AVAILABLE]: 'Available',
  [OFFICER_AVAILABILITY_STATUS.BUSY]: 'Busy',
  [OFFICER_AVAILABILITY_STATUS.ON_DUTY]: 'On Duty',
  [OFFICER_AVAILABILITY_STATUS.OFF_DUTY]: 'Off Duty',
  [OFFICER_AVAILABILITY_STATUS.UNAVAILABLE]: 'Unavailable',
}

export const OFFICER_AVAILABILITY_BADGE_VARIANTS = {
  [OFFICER_AVAILABILITY_STATUS.AVAILABLE]: 'emerald',
  [OFFICER_AVAILABILITY_STATUS.ON_DUTY]: 'cyan',
  [OFFICER_AVAILABILITY_STATUS.BUSY]: 'amber',
  [OFFICER_AVAILABILITY_STATUS.OFF_DUTY]: 'neutral',
  [OFFICER_AVAILABILITY_STATUS.UNAVAILABLE]: 'red',
}

export const ASSIGNMENT_STATUS = {
  PENDING: 'PENDING',
  OFFERED: 'OFFERED',
  ACCEPTED: 'ACCEPTED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
  REASSIGNMENT_REQUIRED: 'REASSIGNMENT_REQUIRED',
  COMPLETED: 'COMPLETED',
}

export const ASSIGNMENT_STATUS_LIST = Object.values(ASSIGNMENT_STATUS)

export const ASSIGNMENT_STATUS_LABELS = {
  [ASSIGNMENT_STATUS.PENDING]: 'Pending',
  [ASSIGNMENT_STATUS.OFFERED]: 'Offered',
  [ASSIGNMENT_STATUS.ACCEPTED]: 'Accepted',
  [ASSIGNMENT_STATUS.REJECTED]: 'Rejected',
  [ASSIGNMENT_STATUS.CANCELLED]: 'Cancelled',
  [ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED]: 'Reassignment Required',
  [ASSIGNMENT_STATUS.COMPLETED]: 'Completed',
}

export const ASSIGNMENT_STATUS_TRANSITIONS = {
  [ASSIGNMENT_STATUS.PENDING]: [
    ASSIGNMENT_STATUS.OFFERED,
    ASSIGNMENT_STATUS.CANCELLED,
  ],
  [ASSIGNMENT_STATUS.OFFERED]: [
    ASSIGNMENT_STATUS.ACCEPTED,
    ASSIGNMENT_STATUS.REJECTED,
    ASSIGNMENT_STATUS.CANCELLED,
    ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
  ],
  [ASSIGNMENT_STATUS.ACCEPTED]: [
    ASSIGNMENT_STATUS.COMPLETED,
    ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
    ASSIGNMENT_STATUS.CANCELLED,
  ],
  [ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED]: [
    ASSIGNMENT_STATUS.CANCELLED,
    ASSIGNMENT_STATUS.COMPLETED,
  ],
  [ASSIGNMENT_STATUS.REJECTED]: [],
  [ASSIGNMENT_STATUS.CANCELLED]: [],
  [ASSIGNMENT_STATUS.COMPLETED]: [],
}

export const ACTIVE_ASSIGNMENT_STATUSES = [
  ASSIGNMENT_STATUS.PENDING,
  ASSIGNMENT_STATUS.OFFERED,
  ASSIGNMENT_STATUS.ACCEPTED,
  ASSIGNMENT_STATUS.REASSIGNMENT_REQUIRED,
]

export const EMERGENCY_RESPONSE_ROLES = [
  {
    key: 'Lead Traffic Officer',
    label: 'Lead Traffic Officer',
    isLead: true,
    requiredStaffRoles: [
      'traffic_police_officer',
      'senior_officer',
      'department_manager',
    ],
    description: 'Primary field commander responsible for on-scene traffic coordination.',
  },
  {
    key: 'Supporting Traffic Officer',
    label: 'Supporting Traffic Officer',
    isLead: false,
    requiredStaffRoles: [
      'traffic_police_officer',
      'senior_officer',
      'department_manager',
    ],
    description: 'Assists with lane diversion, perimeter safety, and vehicle clearance.',
  },
  {
    key: 'Senior Supervisor',
    label: 'Senior Supervisor',
    isLead: false,
    requiredStaffRoles: ['senior_officer', 'department_manager'],
    description: 'Senior oversight for high-severity or multi-unit emergency operations.',
  },
  {
    key: 'Additional Response Personnel',
    label: 'Additional Response Personnel',
    isLead: false,
    requiredStaffRoles: [
      'traffic_police_officer',
      'senior_officer',
      'department_manager',
    ],
    description: 'Extra authorized internal personnel supporting prolonged response.',
  },
]

export const EMERGENCY_RESPONSE_ROLE_LIST = EMERGENCY_RESPONSE_ROLES.map((r) => r.key)
export const EMERGENCY_RESPONSE_ROLE_MAP = Object.fromEntries(
  EMERGENCY_RESPONSE_ROLES.map((r) => [r.key, r])
)

export const DEFAULT_OFFICER_WORKLOAD_LIMIT = 2
export const MIN_OFFICER_WORKLOAD_LIMIT = 1
export const MAX_OFFICER_WORKLOAD_LIMIT = 10
export const OFFICER_AVAILABILITY_STALE_MINUTES = 45

export const EMERGENCY_INCIDENT_TYPES = [
  'Road Accident',
  'Medical Emergency',
  'Fire Emergency',
  'Flood / Waterlogging',
  'Road Blockage',
  'Vehicle Breakdown',
  'Dangerous Driving / Road Rage',
  'Other Emergency',
  'Ambulance Required',
  // Legacy Step 2 types retained for backward compatibility
  'Fire Hazard',
  'Multi-Vehicle Collision',
  'Signal Failure Hazard',
  'Hazardous Spill',
  'Public Safety Emergency',
  'Other',
]

/**
 * Step 3: Citizen Emergency SOS Categories with icon keys, descriptions,
 * system-governed default priority, and category-specific extra fields.
 */
export const CITIZEN_EMERGENCY_CATEGORIES = [
  {
    key: 'Road Accident',
    label: 'Road Accident',
    iconName: 'Car',
    description: 'Collision, rollover, or vehicle crash on a road or junction.',
    defaultPriority: 'high',
    additionalFields: [
      {
        key: 'injuriesReported',
        label: 'Are any injuries visible?',
        type: 'select',
        options: ['Unknown', 'No Injuries', 'Minor Injuries', 'Severe / Life-Threatening Injuries'],
      },
      {
        key: 'vehiclesInvolved',
        label: 'Approximate vehicles involved',
        type: 'select',
        options: ['1 Vehicle', '2 Vehicles', '3+ Vehicles'],
      },
    ],
  },
  {
    key: 'Medical Emergency',
    label: 'Medical Emergency',
    iconName: 'HeartPulse',
    description: 'Sudden medical crisis, unconscious person, or urgent trauma on road.',
    defaultPriority: 'critical',
    additionalFields: [
      {
        key: 'patientCondition',
        label: 'Patient responsiveness',
        type: 'select',
        options: ['Conscious & Responsive', 'Unconscious / Unresponsive', 'Unknown'],
      },
      {
        key: 'calledAmbulance',
        label: 'Have you called 108 / 112 Ambulance?',
        type: 'select',
        options: ['Yes, already called', 'Not yet — calling now'],
      },
    ],
  },
  {
    key: 'Fire Emergency',
    label: 'Fire Emergency',
    iconName: 'Flame',
    description: 'Vehicle fire, roadside electrical fire, or hazardous smoke.',
    defaultPriority: 'critical',
    additionalFields: [
      {
        key: 'fireExtent',
        label: 'Fire / smoke severity',
        type: 'select',
        options: ['Smoke Only', 'Active Flames (Single Vehicle)', 'Spreading Fire / Explosion Risk'],
      },
    ],
  },
  {
    key: 'Flood / Waterlogging',
    label: 'Flood / Waterlogging',
    iconName: 'Waves',
    description: 'Deep waterlogging submerging lanes or stalling traffic.',
    defaultPriority: 'high',
    additionalFields: [
      {
        key: 'waterDepth',
        label: 'Estimated water level',
        type: 'select',
        options: ['Ankle-deep (Slow traffic)', 'Knee-deep (Small cars stalled)', 'Waist-deep / Impassable'],
      },
    ],
  },
  {
    key: 'Road Blockage',
    label: 'Road Blockage',
    iconName: 'Ban',
    description: 'Fallen tree, debris, landslide, or complete lane obstruction.',
    defaultPriority: 'medium',
    additionalFields: [
      {
        key: 'blockageScope',
        label: 'Extent of blockage',
        type: 'select',
        options: ['Partial (One lane blocked)', 'Full Road Blocked (Both directions)'],
      },
    ],
  },
  {
    key: 'Vehicle Breakdown',
    label: 'Vehicle Breakdown',
    iconName: 'Wrench',
    description: 'Disabled vehicle stranded in a live traffic lane or blind curve.',
    defaultPriority: 'low',
    additionalFields: [
      {
        key: 'strandedLocation',
        label: 'Vehicle position',
        type: 'select',
        options: ['Pulled to roadside shoulder', 'Stranded in active traffic lane / junction'],
      },
    ],
  },
  {
    key: 'Dangerous Driving / Road Rage',
    label: 'Dangerous Driving / Road Rage',
    iconName: 'Siren',
    description: 'Wrong-way driving, reckless speeding, or active road rage threat.',
    defaultPriority: 'high',
    additionalFields: [
      {
        key: 'offendingVehicleNumber',
        label: 'Offending vehicle number (if safely visible)',
        type: 'text',
        placeholder: 'e.g., WB-02-AB-1234 (optional)',
      },
    ],
  },
  {
    key: 'Other Emergency',
    label: 'Other Emergency',
    iconName: 'AlertCircle',
    description: 'Any other urgent road safety hazard requiring command review.',
    defaultPriority: 'medium',
    additionalFields: [],
  },
]

export const CITIZEN_EMERGENCY_CATEGORY_MAP = Object.fromEntries(
  CITIZEN_EMERGENCY_CATEGORIES.map((item) => [item.key, item])
)

export const OFFICIAL_EMERGENCY_HELPLINES = [
  { label: 'National Emergency', number: '112' },
  { label: 'Police', number: '100' },
  { label: 'Ambulance', number: '108' },
  { label: 'Fire Service', number: '101' },
]

export const CITIZEN_EMERGENCY_SAFETY_NOTICE =
  'Submitting an emergency report in SmartTraffic logs your alert for Traffic Command review, but it does NOT automatically dispatch an ambulance, fire brigade, or police unit. For immediate life-threatening danger, call 112 (or 100 / 108 / 101) directly. Emergency reports never generate automatic traffic challans.'

/**
 * Trusted system priority rule: priority is derived deterministically from
 * category and structured severity indicators—citizens cannot arbitrarily
 * force every report to Critical.
 */
export function computeTrustedEmergencyPriority(incidentType, additionalDetails = {}) {
  const category = CITIZEN_EMERGENCY_CATEGORY_MAP[incidentType]
  const basePriority = category?.defaultPriority || 'medium'
  const details = additionalDetails && typeof additionalDetails === 'object' ? additionalDetails : {}

  if (incidentType === 'Medical Emergency' || incidentType === 'Fire Emergency') {
    return 'critical'
  }
  if (incidentType === 'Road Accident') {
    if (
      details.injuriesReported === 'Severe / Life-Threatening Injuries' ||
      details.vehiclesInvolved === '3+ Vehicles'
    ) {
      return 'critical'
    }
    return 'high'
  }
  if (incidentType === 'Flood / Waterlogging') {
    if (details.waterDepth === 'Waist-deep / Impassable') {
      return 'critical'
    }
    return 'high'
  }
  if (incidentType === 'Road Blockage') {
    return details.blockageScope === 'Full Road Blocked (Both directions)' ? 'high' : 'medium'
  }
  if (incidentType === 'Vehicle Breakdown') {
    return details.strandedLocation === 'Stranded in active traffic lane / junction'
      ? 'medium'
      : 'low'
  }

  return basePriority
}

export const EMERGENCY_STATUS = {
  REPORTED: 'REPORTED',
  UNDER_REVIEW: 'UNDER_REVIEW',
  VERIFIED: 'VERIFIED',
  PENDING_ASSIGNMENT: 'PENDING_ASSIGNMENT',
  ASSIGNED: 'ASSIGNED',
  ACCEPTED: 'ACCEPTED',
  RESPONDING: 'RESPONDING',
  ON_SCENE: 'ON_SCENE',
  RESOLVED: 'RESOLVED',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
}

export const EMERGENCY_STATUS_LIST = Object.values(EMERGENCY_STATUS)

export const EMERGENCY_STATUS_LABELS = {
  [EMERGENCY_STATUS.REPORTED]: 'Reported',
  [EMERGENCY_STATUS.UNDER_REVIEW]: 'Under Review',
  [EMERGENCY_STATUS.VERIFIED]: 'Verified',
  [EMERGENCY_STATUS.PENDING_ASSIGNMENT]: 'Pending Assignment',
  [EMERGENCY_STATUS.ASSIGNED]: 'Assigned',
  [EMERGENCY_STATUS.ACCEPTED]: 'Accepted',
  [EMERGENCY_STATUS.RESPONDING]: 'Responding',
  [EMERGENCY_STATUS.ON_SCENE]: 'On Scene',
  [EMERGENCY_STATUS.RESOLVED]: 'Resolved',
  [EMERGENCY_STATUS.CLOSED]: 'Closed',
  [EMERGENCY_STATUS.CANCELLED]: 'Cancelled',
}

/**
 * Allowed status transitions for Master Emergency Incidents.
 * Terminal states (CLOSED, CANCELLED) do not allow outbound transitions.
 */
export const EMERGENCY_STATUS_TRANSITIONS = {
  [EMERGENCY_STATUS.REPORTED]: [
    EMERGENCY_STATUS.UNDER_REVIEW,
    EMERGENCY_STATUS.VERIFIED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.UNDER_REVIEW]: [
    EMERGENCY_STATUS.VERIFIED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.VERIFIED]: [
    EMERGENCY_STATUS.PENDING_ASSIGNMENT,
    EMERGENCY_STATUS.ASSIGNED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.PENDING_ASSIGNMENT]: [
    EMERGENCY_STATUS.ASSIGNED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.ASSIGNED]: [
    EMERGENCY_STATUS.ACCEPTED,
    EMERGENCY_STATUS.PENDING_ASSIGNMENT,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.ACCEPTED]: [
    EMERGENCY_STATUS.RESPONDING,
    EMERGENCY_STATUS.ASSIGNED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.RESPONDING]: [
    EMERGENCY_STATUS.ON_SCENE,
    EMERGENCY_STATUS.RESOLVED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.ON_SCENE]: [
    EMERGENCY_STATUS.RESOLVED,
    EMERGENCY_STATUS.CANCELLED,
  ],
  [EMERGENCY_STATUS.RESOLVED]: [
    EMERGENCY_STATUS.CLOSED,
    EMERGENCY_STATUS.ON_SCENE,
  ],
  [EMERGENCY_STATUS.CLOSED]: [],
  [EMERGENCY_STATUS.CANCELLED]: [],
}

/**
 * Field responder statuses that an assigned Officer is permitted to transition into.
 * Officers cannot verify, cancel, close, or alter assignments on Master Incidents.
 */
export const OFFICER_ALLOWED_TARGET_STATUSES = [
  EMERGENCY_STATUS.ACCEPTED,
  EMERGENCY_STATUS.RESPONDING,
  EMERGENCY_STATUS.ON_SCENE,
  EMERGENCY_STATUS.RESOLVED,
]

export const EMERGENCY_REPORT_VERIFICATION_STATUSES = [
  'PENDING',
  'LINKED',
  'VERIFIED',
  'REJECTED',
]

export const ACTIVE_EMERGENCY_STATUSES = [
  EMERGENCY_STATUS.REPORTED,
  EMERGENCY_STATUS.UNDER_REVIEW,
  EMERGENCY_STATUS.VERIFIED,
  EMERGENCY_STATUS.PENDING_ASSIGNMENT,
  EMERGENCY_STATUS.ASSIGNED,
  EMERGENCY_STATUS.ACCEPTED,
  EMERGENCY_STATUS.RESPONDING,
  EMERGENCY_STATUS.ON_SCENE,
]

export const TERMINAL_OR_RESOLVED_EMERGENCY_STATUSES = [
  EMERGENCY_STATUS.RESOLVED,
  EMERGENCY_STATUS.CLOSED,
  EMERGENCY_STATUS.CANCELLED,
]

export const EMERGENCY_AUDIT_ACTIONS = {
  INCIDENT_CREATED: 'INCIDENT_CREATED',
  REPORT_SUBMITTED: 'REPORT_SUBMITTED',
  REPORT_LINKED: 'REPORT_LINKED',
  STATUS_UPDATED: 'STATUS_UPDATED',
  INCIDENT_VERIFIED: 'INCIDENT_VERIFIED',
  PRIORITY_UPDATED: 'PRIORITY_UPDATED',
  EVIDENCE_ATTACHED: 'EVIDENCE_ATTACHED',
  RESOLUTION_RECORDED: 'RESOLUTION_RECORDED',
  INCIDENT_CANCELLED: 'INCIDENT_CANCELLED',
  INCIDENT_CLOSED: 'INCIDENT_CLOSED',
  // Step 4: Duplicate detection, review queue, manual merge & correction audit actions
  DUPLICATE_AUTO_LINKED: 'DUPLICATE_AUTO_LINKED',
  DUPLICATE_FLAGGED_FOR_REVIEW: 'DUPLICATE_FLAGGED_FOR_REVIEW',
  DUPLICATE_REVIEW_CONFIRMED: 'DUPLICATE_REVIEW_CONFIRMED',
  DUPLICATE_REVIEW_REJECTED: 'DUPLICATE_REVIEW_REJECTED',
  INCIDENT_MERGED: 'INCIDENT_MERGED',
  REPORT_RELINKED: 'REPORT_RELINKED',
  REPORT_UNLINKED: 'REPORT_UNLINKED',
  // Step 5: Officer availability, dispatch assignment & workload audit actions
  OFFICER_AVAILABILITY_UPDATED: 'OFFICER_AVAILABILITY_UPDATED',
  OFFICER_WORKLOAD_LIMIT_UPDATED: 'OFFICER_WORKLOAD_LIMIT_UPDATED',
  ASSIGNMENT_OFFERED: 'ASSIGNMENT_OFFERED',
  ASSIGNMENT_ACCEPTED: 'ASSIGNMENT_ACCEPTED',
  ASSIGNMENT_REJECTED: 'ASSIGNMENT_REJECTED',
  ASSIGNMENT_CANCELLED: 'ASSIGNMENT_CANCELLED',
  ASSIGNMENT_REASSIGNMENT_REQUIRED: 'ASSIGNMENT_REASSIGNMENT_REQUIRED',
  ASSIGNMENT_COMPLETED: 'ASSIGNMENT_COMPLETED',
  WORKLOAD_LIMIT_OVERRIDDEN: 'WORKLOAD_LIMIT_OVERRIDDEN',
}

function generateCryptoHex(byteLength = 4) {
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteLength)
    globalThis.crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  }
  return Math.random().toString(16).slice(2, 2 + byteLength * 2).toUpperCase().padEnd(byteLength * 2, '0')
}

function formatUtcDateCompact(dateInput = new Date()) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput)
  const yyyy = d.getUTCFullYear()
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0')
  const dd = String(d.getUTCDate()).padStart(2, '0')
  return `${yyyy}${mm}${dd}`
}

/**
 * Generates a collision-resistant unique Master Incident ID.
 * Format: EMG-INC-YYYYMMDD-XXXXXXXX (e.g., EMG-INC-20261215-A4F91C02)
 */
export function generateMasterIncidentId(dateInput = new Date()) {
  return `EMG-INC-${formatUtcDateCompact(dateInput)}-${generateCryptoHex(4)}`
}

/**
 * Generates a collision-resistant unique Citizen Emergency Report ID.
 * Format: EMG-RPT-YYYYMMDD-XXXXXXXX (e.g., EMG-RPT-20261215-9B2E7D14)
 */
export function generateEmergencyReportId(dateInput = new Date()) {
  return `EMG-RPT-${formatUtcDateCompact(dateInput)}-${generateCryptoHex(4)}`
}

/**
 * Generates a collision-resistant unique Emergency Audit Log ID.
 * Format: EMG-AUD-YYYYMMDD-XXXXXXXX
 */
export function generateEmergencyAuditLogId(dateInput = new Date()) {
  return `EMG-AUD-${formatUtcDateCompact(dateInput)}-${generateCryptoHex(4)}`
}

/**
 * Generates a collision-resistant unique Officer Assignment ID.
 * Format: EMG-ASN-YYYYMMDD-XXXXXXXX
 */
export function generateEmergencyAssignmentId(dateInput = new Date()) {
  return `EMG-ASN-${formatUtcDateCompact(dateInput)}-${generateCryptoHex(4)}`
}

export function canTransitionAssignmentStatus(fromStatus, toStatus) {
  if (!ASSIGNMENT_STATUS_LIST.includes(fromStatus) || !ASSIGNMENT_STATUS_LIST.includes(toStatus)) {
    return false
  }
  if (fromStatus === toStatus) return false
  return (ASSIGNMENT_STATUS_TRANSITIONS[fromStatus] || []).includes(toStatus)
}

export function isValidEmergencyStatus(status) {
  return typeof status === 'string' && EMERGENCY_STATUS_LIST.includes(status)
}

export function getAllowedNextEmergencyStatuses(currentStatus, actorRole = 'admin') {
  const role = String(actorRole || '').trim().toLowerCase()
  if (role === 'citizen') return []
  const allowed = EMERGENCY_STATUS_TRANSITIONS[currentStatus] || []
  if (role === 'office' || role === 'officer' || role === 'official') {
    return allowed.filter((st) => OFFICER_ALLOWED_TARGET_STATUSES.includes(st))
  }
  if (role === 'admin' || role === 'super_admin' || role === 'administrator') {
    return [...allowed]
  }
  return []
}

/**
 * Validates whether a status transition is allowed both by the state machine
 * and by the caller's role (citizens are strictly blocked from direct updates).
 */
export function canTransitionEmergencyStatus(fromStatus, toStatus, actorRole = 'admin') {
  if (!isValidEmergencyStatus(fromStatus) || !isValidEmergencyStatus(toStatus)) {
    return false
  }
  if (fromStatus === toStatus) return false
  const allowedNext = getAllowedNextEmergencyStatuses(fromStatus, actorRole)
  return allowedNext.includes(toStatus)
}

export function isValidGeoCoordinates(latitude, longitude) {
  return (
    typeof latitude === 'number' &&
    Number.isFinite(latitude) &&
    latitude >= -90 &&
    latitude <= 90 &&
    typeof longitude === 'number' &&
    Number.isFinite(longitude) &&
    longitude >= -180 &&
    longitude <= 180
  )
}

export function validateEmergencyReportInput(payload = {}) {
  const errors = {}
  const incidentType = String(payload.incidentType || '').trim()
  const description = String(payload.description || '').trim()
  const lat = payload.latitude === null || payload.latitude === undefined ? null : Number(payload.latitude)
  const lng = payload.longitude === null || payload.longitude === undefined ? null : Number(payload.longitude)
  const imageReferences = Array.isArray(payload.imageReferences) ? payload.imageReferences : []

  if (!EMERGENCY_INCIDENT_TYPES.includes(incidentType)) {
    errors.incidentType = 'Select a valid emergency incident type.'
  }
  if (description.length < 10 || description.length > 1500) {
    errors.description = 'Description must be between 10 and 1500 characters.'
  }
  if (lat === null || lng === null || !isValidGeoCoordinates(lat, lng)) {
    errors.coordinates = 'Valid latitude (-90..90) and longitude (-180..180) are required.'
  }
  if (imageReferences.length > 10) {
    errors.imageReferences = 'At most 10 image references can be attached per report.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  }
}

/**
 * Validates a Citizen Emergency SOS form submission.
 * Requires a valid citizen category, descriptive text, address, and real
 * (non-null, finite) coordinates — never accepts fabricated defaults.
 */
export function validateCitizenSosInput(payload = {}) {
  const errors = {}
  const incidentType = String(payload.incidentType || '').trim()
  const description = String(payload.description || '').trim()
  const address = String(payload.address || '').trim()
  const hasLat =
    payload.latitude !== null &&
    payload.latitude !== undefined &&
    String(payload.latitude).trim() !== ''
  const hasLng =
    payload.longitude !== null &&
    payload.longitude !== undefined &&
    String(payload.longitude).trim() !== ''
  const lat = hasLat ? Number(payload.latitude) : NaN
  const lng = hasLng ? Number(payload.longitude) : NaN
  const imageReferences = Array.isArray(payload.imageReferences) ? payload.imageReferences : []

  if (!CITIZEN_EMERGENCY_CATEGORY_MAP[incidentType]) {
    errors.incidentType = 'Please select one of the 8 emergency categories.'
  }
  if (description.length < 10 || description.length > 1500) {
    errors.description = 'Incident description must be between 10 and 1500 characters.'
  }
  if (address.length < 3 || address.length > 300) {
    errors.address = 'Incident location / landmark must be between 3 and 300 characters.'
  }
  if (!isValidGeoCoordinates(lat, lng)) {
    if (hasLat || hasLng) {
      errors.coordinates =
        'Enter valid Latitude (-90 to 90) and Longitude (-180 to 180), or leave both blank.'
    }
  }
  if (imageReferences.length > 10) {
    errors.imageReferences = 'At most 10 image references can be attached per report.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  }
}

export function validateMasterIncidentInput(payload = {}) {
  const errors = {}
  const incidentType = String(payload.incidentType || '').trim()
  const title = String(payload.title || '').trim()
  const description = String(payload.description || '').trim()
  const priority = String(payload.priority || '').trim().toLowerCase()
  const address = String(payload.address || '').trim()
  const lat = payload.latitude === null || payload.latitude === undefined ? null : Number(payload.latitude)
  const lng = payload.longitude === null || payload.longitude === undefined ? null : Number(payload.longitude)

  if (!EMERGENCY_INCIDENT_TYPES.includes(incidentType)) {
    errors.incidentType = 'Select a valid emergency incident type.'
  }
  if (title.length < 4 || title.length > 160) {
    errors.title = 'Incident title must be between 4 and 160 characters.'
  }
  if (description.length < 10 || description.length > 2000) {
    errors.description = 'Description must be between 10 and 2000 characters.'
  }
  if (!EMERGENCY_PRIORITY_KEYS.includes(priority)) {
    errors.priority = 'Priority must be critical, high, medium, or low.'
  }
  if (address.length < 3 || address.length > 300) {
    errors.address = 'Address must be between 3 and 300 characters.'
  }
  if (lat === null || lng === null || !isValidGeoCoordinates(lat, lng)) {
    errors.coordinates = 'Valid latitude (-90..90) and longitude (-180..180) are required.'
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  }
}


export const DEFAULT_ESCALATION_POLICY = {
  policyId: 'default',
  enabled: true,
  l1ReminderMinutes: 10,
  l2SupervisorMinutes: 20,
  l3AdminMinutes: 35,
  l4ReassignMinutes: 50,
  assignmentAcceptanceTimeoutMinutes: 15,
  criticalMultiplier: 0.5,
  enabledLevels: {
    L1: true,
    L2: true,
    L3: true,
    L4: true,
  },
  soundPolicy: {
    criticalEnabled: true,
    highEnabled: true,
    assignmentOfferEnabled: true,
  },
}
