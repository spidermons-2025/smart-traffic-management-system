/**
 * Structured mock data for Phase 1 frontend presentation.
 * All statistics and visual samples are explicitly illustrative fixtures
 * representing projected design goals rather than live operational telemetry.
 */

export const NAVIGATION_ITEMS = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/#about' },
  { label: 'Features', to: '/#features' },
  { label: 'How It Works', to: '/#how-it-works' },
]

export const KEY_FEATURES = [
  {
    id: 'violation-detection',
    iconName: 'Camera',
    title: 'Automated Traffic Violation Detection',
    tag: 'Detection Module (Planned)',
    description:
      'Designed to analyze junction camera feeds in future phases to flag signal jumping, helmet non-compliance, wrong-way entry, and speed threshold breaches.',
    highlight: 'Structured evidence logging workflow',
  },
  {
    id: 'anpr',
    iconName: 'ScanLine',
    title: 'Automatic Number Plate Recognition (ANPR)',
    tag: 'Identification (Planned)',
    description:
      'Extracts and normalizes vehicle registration plates from violation snapshots so officers can verify vehicle ownership records accurately.',
    highlight: 'Officer-verified plate matching',
  },
  {
    id: 'echallan',
    iconName: 'FileText',
    title: 'Digital E-Challan Management',
    tag: 'Enforcement Core',
    description:
      'Replaces paper citations with standardized, timestamped digital notices containing violation codes, location metadata, and review status.',
    highlight: 'End-to-end citation lifecycle tracking',
  },
  {
    id: 'online-payment',
    iconName: 'CreditCard',
    title: 'Secure Online Fine Payment',
    tag: 'Citizen Settlement',
    description:
      'Provides citizens a unified portal to inspect issued notices, review violation evidence, and settle applicable fines with downloadable receipts.',
    highlight: 'Transparent fee breakdown & receipts',
  },
  {
    id: 'analytics',
    iconName: 'BarChart3',
    title: 'Road Safety Analytics',
    tag: 'Command Insights',
    description:
      'Aggregates violation trends by corridor, time window, and offense category to help municipal authorities plan targeted safety interventions.',
    highlight: 'Corridor hotspot & trend reporting',
  },
]

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Incident Capture & Plate Read',
    description:
      'Roadside monitoring nodes flag candidate traffic violations and capture timestamped frames alongside ANPR registration plate extraction.',
    actor: 'Detection & ANPR Pipeline (Future Phase)',
  },
  {
    step: '02',
    title: 'Officer Verification & E-Challan Issuance',
    description:
      'Authorized traffic officers review flagged evidence, confirm vehicle details, and issue a standardized digital E-Challan to the registry.',
    actor: 'Traffic Officer Console',
  },
  {
    step: '03',
    title: 'Citizen Notification & Online Resolution',
    description:
      'Registered vehicle owners inspect violation details in the Citizen portal, verify records, and complete fine settlement online.',
    actor: 'Citizen Self-Service Portal',
  },
  {
    step: '04',
    title: 'Safety Insights & Corridor Planning',
    description:
      'Administrators examine aggregated compliance metrics to optimize signal timing, deploy patrols effectively, and reduce repeat incidents.',
    actor: 'Admin & Analytics Suite',
  },
]

export const ILLUSTRATIVE_STATISTICS = [
  {
    id: 'stat-corridors',
    value: '24',
    unit: 'Corridors',
    label: 'Target Pilot Intersections',
    note: 'Illustrative design benchmark for city deployment modeling',
  },
  {
    id: 'stat-processing',
    value: '< 4 min',
    unit: 'Target SLA',
    label: 'Notice Review Turnaround',
    note: 'Illustrative target vs. multi-day paper citation workflows',
  },
  {
    id: 'stat-modules',
    value: '6',
    unit: 'Core Modules',
    label: 'Unified Role & Data Architecture',
    note: 'Admin, Officer, Citizen, Detection, E-Challan, and Analytics',
  },
  {
    id: 'stat-transparency',
    value: '100%',
    unit: 'Traceable',
    label: 'Digital Audit Trail Coverage',
    note: 'Every citation state transition logged in planned backend',
  },
]

export const VISUAL_PREVIEW_SCENARIOS = [
  {
    id: 'corridor-feed',
    tabLabel: 'Corridor Workflow',
    corridorCode: 'SEC-14 / MG ROAD JUNCTION',
    statusLabel: 'Phase 1 Conceptual Preview',
    plateSample: 'MH-12-TR-4821',
    violationType: 'Signal Breach — Lane 02',
    timestamp: 'Illustrative Sample • 09:42:18 IST',
    workflowStage: 'Pending Officer Verification',
    summaryMetrics: [
      { label: 'Evidence Frame', value: 'Snapshot + Metadata' },
      { label: 'Plate Confidence', value: 'Sample Format Check' },
      { label: 'Challan Draft', value: 'ECH-2026-00419' },
    ],
  },
  {
    id: 'echallan-record',
    tabLabel: 'E-Challan Record',
    corridorCode: 'DIGITAL NOTICE REGISTRY',
    statusLabel: 'Sample Schema View',
    plateSample: 'DL-04-AB-9104',
    violationType: 'No-Helmet Compliance Notice',
    timestamp: 'Illustrative Sample • Notice #ECH-2026-00382',
    workflowStage: 'Ready for Citizen Settlement',
    summaryMetrics: [
      { label: 'Issuing Authority', value: 'Metro Traffic Unit' },
      { label: 'Scheduled Penalty', value: 'Standard Statutory Tier' },
      { label: 'Receipt Ledger', value: 'Awaiting Settlement' },
    ],
  },
  {
    id: 'safety-summary',
    tabLabel: 'Safety Analytics',
    corridorCode: 'CORRIDOR COMPLIANCE INDEX',
    statusLabel: 'Illustrative Benchmark',
    plateSample: 'ZONE-NORTH-04',
    violationType: 'Peak-Hour Speed & Signal Audit',
    timestamp: 'Illustrative Sample • Weekly Summary',
    workflowStage: 'Aggregated Reporting View',
    summaryMetrics: [
      { label: 'Primary Hotspot', value: 'Ring Road Sector 7' },
      { label: 'Peak Window', value: '08:30 – 10:30 Hrs' },
      { label: 'Data Source', value: 'Mock Dataset (Phase 1)' },
    ],
  },
]

export const PLATFORM_MODULES = [
  {
    number: '01',
    name: 'Admin Module',
    phaseStatus: 'Planned — Phase 2/3',
    audience: 'System Administrators & Department Heads',
    description:
      'Governs system configuration, authorized officer onboarding, violation penalty schedules, jurisdiction zones, and role-based access policies.',
    capabilities: [
      'Provision & manage verified Traffic Officer accounts',
      'Configure statutory violation codes and penalty rules',
      'Audit system-wide activity logs and compliance metrics',
    ],
  },
  {
    number: '02',
    name: 'Officer Module',
    phaseStatus: 'Planned — Phase 2/3',
    audience: 'Authorized Traffic Enforcement Personnel',
    description:
      'Equips field and command-center officers with tools to verify flagged violations, validate ANPR outputs, and issue or review E-Challans.',
    capabilities: [
      'Inspect captured violation evidence and timestamps',
      'Approve, amend, or dismiss candidate violation records',
      'Track corridor enforcement queues in real time',
    ],
  },
  {
    number: '03',
    name: 'Citizen Module',
    phaseStatus: 'Phase 1 Auth Preview',
    audience: 'Vehicle Owners & Everyday Commuters',
    description:
      'Gives citizens transparent self-service access to check notices tied to their profile, inspect violation details, and manage fine settlements.',
    capabilities: [
      'Public citizen account registration (simulated in Phase 1)',
      'View E-Challan status, evidence, and payment history',
      'Submit dispute inquiries or download payment receipts',
    ],
  },
  {
    number: '04',
    name: 'Traffic Violation Detection',
    phaseStatus: 'Planned — Future AI Phase',
    audience: 'Automated Monitoring Pipeline',
    description:
      'Computer vision and ANPR pipeline designed to detect road rule infractions from traffic camera feeds and extract vehicle registration numbers.',
    capabilities: [
      'Automated violation event framing (future YOLO/OpenCV integration)',
      'License plate localization and OCR normalization (ANPR)',
      'Structured evidence packaging for officer review',
    ],
  },
  {
    number: '05',
    name: 'E-Challan & Payment',
    phaseStatus: 'Planned — Future Phase',
    audience: 'Enforcement & Citizen Settlement',
    description:
      'Manages digital citation generation, statutory due-date tracking, fine calculation, and secure online payment workflows with verifiable receipts.',
    capabilities: [
      'Unique E-Challan ID generation and status lifecycle',
      'Payment gateway integration in future deployment phase',
      'Tamper-evident digital receipt archive',
    ],
  },
  {
    number: '06',
    name: 'Analytics Module',
    phaseStatus: 'Planned — Future Phase',
    audience: 'Urban Planners & Safety Analysts',
    description:
      'Transforms enforcement records into actionable road safety insights to pinpoint high-risk intersections and measure policy effectiveness.',
    capabilities: [
      'Corridor-level violation frequency & time-of-day trends',
      'Repeat-offense and compliance improvement tracking',
      'Exportable summary reports for municipal reviews',
    ],
  },
]

export const SYSTEM_NEEDS = [
  {
    title: 'Eliminating Manual Enforcement Bottlenecks',
    description:
      'Paper-based traffic ticketing creates data entry backlogs, inconsistent records, and delayed notifications to vehicle owners.',
  },
  {
    title: 'Improving Transparency & Citizen Trust',
    description:
      'Timestamped visual evidence and standardized digital notices reduce disputes and make fine calculation clear and verifiable.',
  },
  {
    title: 'Data-Driven Road Safety Governance',
    description:
      'Without centralized analytics, municipalities struggle to identify accident-prone corridors or measure whether interventions work.',
  },
]

export const EXPECTED_BENEFITS = [
  {
    stakeholder: 'For Citizens',
    points: [
      'Clear digital notice history without relying on lost paper slips',
      'Transparent evidence review and convenient online settlement',
      'Faster dispute resolution through traceable status updates',
    ],
  },
  {
    stakeholder: 'For Traffic Officers',
    points: [
      'Streamlined verification queue with pre-structured vehicle records',
      'Reduced roadside paperwork and manual data transcription errors',
      'Consistent statutory violation codes across all precincts',
    ],
  },
  {
    stakeholder: 'For City Administrators',
    points: [
      'Centralized governance with strict role-based account provisioning',
      'Actionable visibility into violation hotspots and peak risk windows',
      'Scalable cloud-ready foundation prepared for Firebase integration',
    ],
  },
]
