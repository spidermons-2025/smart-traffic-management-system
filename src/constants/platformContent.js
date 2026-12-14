/**
 * Structured copy and architectural specifications for SmartTraffic public pages.
 * Contains zero fabricated sample numbers, fake user records, or fake vehicle plates.
 */

export const NAVIGATION_ITEMS = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/#about' },
  { label: 'Features', to: '/#features' },
  { label: 'How It Works', to: '/#how-it-works' },
]

export const KEY_FEATURES = [
  {
    id: 'echallan',
    iconName: 'FileText',
    title: 'Digital E-Challan Management',
    tag: 'Implemented',
    mode: 'implemented',
    description:
      'Issues standardized digital citations linked to Cloud Firestore vehicle records with immutable fine snapshots, evidence references, and status tracking.',
    highlight: 'Active today — 1:1 generation on officer approval',
  },
  {
    id: 'online-payment',
    iconName: 'CreditCard',
    title: 'Test Settlement & Printable Receipts',
    tag: 'Test Mode',
    mode: 'test',
    description:
      'Allows vehicle owners to review pending notices, walk through test UPI/Card/Net Banking checkout flows, and print structured digital receipts.',
    highlight: 'Test simulation only — no real money transferred',
  },
  {
    id: 'analytics',
    iconName: 'BarChart3',
    title: 'Road Safety & Hotspot Analytics',
    tag: 'Implemented',
    mode: 'implemented',
    description:
      'Aggregates recorded violations, peak hour distributions, location frequencies, repeat offenses, and payment collection directly from Firestore.',
    highlight: 'Active today — role-scoped filters & CSV export',
  },
  {
    id: 'violation-detection',
    iconName: 'Camera',
    title: 'Automated Violation Detection (Planned)',
    tag: 'Planned AI',
    mode: 'planned',
    description:
      'Architecture reserved for future YOLO/OpenCV computer vision pipelines to detect signal breaches and speeding events from roadside cameras.',
    highlight: 'Planned stage — manual officer reporting active today',
  },
  {
    id: 'anpr',
    iconName: 'ScanLine',
    title: 'Automatic Number Plate Recognition (Planned)',
    tag: 'Planned AI',
    mode: 'planned',
    description:
      'Reserved plate localization and OCR extraction boundary designed to pre-fill officer lookup workflows without bypassing human verification.',
    highlight: 'Planned stage — normalized plate lookup active today',
  },
]

export const CITY_SAMPLE_HOTSPOTS = [
  {
    id: 'HS-01',
    shortLabel: 'North Stop-Line',
    location: 'North Corridor • Signal Junction 01',
    category: 'Red-Light Jumping (Sample)',
    status: 'Officer Review Queue',
    sampleCount: 'Sample Marker',
    note: 'Illustrates how stop-line signal events flow into Officer Review and 1:1 E-Challan issuance.',
    x: 215,
    y: 128,
  },
  {
    id: 'HS-02',
    shortLabel: 'East Arterial',
    location: 'Eastbound Express Lane • Node 04',
    category: 'Over-Speeding (Sample)',
    status: 'E-Challan Workflow',
    sampleCount: 'Sample Marker',
    note: 'Shows corridor speed-zone monitoring linked to citizen vehicle records and test settlement.',
    x: 376,
    y: 224,
  },
  {
    id: 'HS-03',
    shortLabel: 'West Crosswalk',
    location: 'West Pedestrian Crossing • Sensor 02',
    category: 'No Helmet / Lane Breach (Sample)',
    status: 'Safety Analytics',
    sampleCount: 'Sample Marker',
    note: 'Demonstrates location aggregation for Admin Road Safety & Hotspot Analytics.',
    x: 132,
    y: 256,
  },
]

export const SECURITY_PILLARS = [
  {
    id: 'rbac',
    iconName: 'Users',
    title: 'Role-Based Access Control',
    summary:
      'Strict isolation across Administrator, Traffic Officer, and Citizen workspaces so each user sees only authorized operations.',
  },
  {
    id: 'firebase-auth',
    iconName: 'KeyRound',
    title: 'Firebase Authentication',
    summary:
      'Supports verified Email/Password sign-in, password reset emails, and Google Sign-In with automatic Citizen role assignment.',
  },
  {
    id: 'firestore-rules',
    iconName: 'ShieldCheck',
    title: 'Firestore Security Rules',
    summary:
      'Server-enforced ownership, status, and creator validation guards every database read and write—never relying on UI hides alone.',
  },
  {
    id: 'private-notes',
    iconName: 'EyeOff',
    title: 'Private Officer Notes',
    summary:
      'Internal enforcement review notes are stored in an isolated sub-collection accessible only to Admins and case-authorized Officers.',
  },
  {
    id: 'transactions',
    iconName: 'Lock',
    title: 'Transaction Consistency',
    summary:
      'Approving a violation executes an atomic transaction guaranteeing at most one E-Challan per violation with an immutable fine snapshot.',
  },
]

export const ROLE_WORKSPACES = [
  {
    role: 'Administrator',
    badge: 'Command Center',
    summary:
      'Governs citizen and officer profiles, verifies registered vehicles, routes violation cases without self-approval conflicts, manages fine categories, and audits analytics.',
    capabilities: [
      'Approve, reject, or suspend vehicle registrations',
      'Assign pending violations to independent Traffic Officers',
      'Cancel unpaid challans with logged audit rationale',
      'Inspect system-wide trends, locations, and CSV exports',
    ],
  },
  {
    role: 'Traffic Officer',
    badge: 'Enforcement Workspace',
    summary:
      'Logs field violations, inspects assigned violation evidence in a split-pane workspace, records confidential internal notes separately from citizen notes, and finalizes decisions.',
    capabilities: [
      'Submit manual violation reports with metadata & previews',
      'Verify vehicle details via read-only plate lookup',
      'Approve (creating one Pending Payment E-Challan) or reject with reason',
      'Track individual review turnaround analytics',
    ],
  },
  {
    role: 'Citizen',
    badge: 'Self-Service Portal',
    summary:
      'Registers owned vehicles for verification, tracks violation outcomes without exposing internal officer notes, inspects digital E-Challans, and tests simulated settlement.',
    capabilities: [
      'Register & manage personal vehicle records',
      'Inspect issued E-Challans and linked violation status',
      'Complete test checkout flows & print digital receipts',
      'Review personal violation & payment insights',
    ],
  },
]

export const HOW_IT_WORKS_STEPS = [
  {
    step: '01',
    title: 'Vehicle Onboarding & Manual Reporting',
    description:
      'Citizens register vehicles for Administrator verification while Officers submit violation reports into Cloud Firestore (future camera ingestion will feed the same queue).',
    actor: 'Citizen & Traffic Officer',
  },
  {
    step: '02',
    title: 'Independent Officer Evidence Review',
    description:
      'Administrators assign cases to non-submitting Traffic Officers who inspect case details, separate internal vs citizen notes, and approve or reject in Firestore transactions.',
    actor: 'Traffic Officer Workspace',
  },
  {
    step: '03',
    title: 'Deterministic E-Challan & Test Settlement',
    description:
      'Approving a violation atomically creates at most one Pending Payment E-Challan locked to its snapshot fine. Vehicle owners can view notices and test receipt generation.',
    actor: 'Citizen Portal & Rules Engine',
  },
  {
    step: '04',
    title: 'Safety Analytics & Audit Reporting',
    description:
      'Administrators filter trends, peak hours, and repeat offenders calculated strictly from persisted Firestore records and export filtered CSV summaries.',
    actor: 'Admin Command Center',
  },
]

export const PLATFORM_SAFEGUARDS = [
  {
    id: 'guard-roles',
    value: '3',
    unit: 'Role Portals',
    label: 'Strict Firestore Isolation',
    note: 'Independent Admin, Traffic Officer, and Citizen workspaces enforced by Firebase Auth & Firestore Rules',
  },
  {
    id: 'guard-challan',
    value: '1 : 1',
    unit: 'Transaction Lock',
    label: 'Deterministic E-Challan Guard',
    note: 'At most one E-Challan (CHL-{violationId}) is created per approved violation inside a transaction',
  },
  {
    id: 'guard-privacy',
    value: 'Private',
    unit: 'Sub-Collection',
    label: 'Case-Scoped Officer Notes',
    note: 'Internal review notes live in violationPrivateNotes and stay inaccessible to Citizens and unrelated officers',
  },
  {
    id: 'guard-spark',
    value: 'Spark',
    unit: 'Zero-Cost Tier',
    label: 'Quota-Optimized Architecture',
    note: 'Cursor pagination, composite indexes, and session caching built cleanly within Firebase Spark plan limits',
  },
]

export const TECHNOLOGY_STACK = [
  {
    layer: 'Frontend Interface',
    stack: 'React 19 + Vite + Tailwind CSS v4',
    detail: 'Responsive civic-enterprise dashboard system with Inter & JetBrains Mono typography.',
  },
  {
    layer: 'Auth & Security Rules',
    stack: 'Firebase Auth + Cloud Firestore Rules',
    detail: 'Role-scoped document isolation, private officer notes collection, and Firebase Console privileged setup.',
  },
  {
    layer: 'Pagination & Analytics',
    stack: 'Firestore Standard + Cursor Pagination',
    detail: 'Server-filtered composite indexes, bounded Spark sampling notices, and CSV exports.',
  },
  {
    layer: 'Future AI Boundary',
    stack: 'YOLO / OpenCV / ANPR (Planned)',
    detail: 'Decoupled from the live portal; manual officer reporting operates directly on Firestore today.',
  },
]

export const ARCHITECTURE_PREVIEW_TABS = [
  {
    id: 'firestore-rules',
    tabLabel: 'Access Control',
    headerCode: 'FIRESTORE SECURITY RULES',
    badgeLabel: 'Role-Scoped Isolation',
    title: 'Independent Enforcement & Privacy Boundaries',
    description:
      'Every read and write passes strict Firestore Rules verification matching the signed-in user UID and role document.',
    highlights: [
      { label: 'Citizen Scope', value: 'ownerId == auth.uid only' },
      { label: 'Officer Scope', value: 'Assigned / Created / Reviewed' },
      { label: 'Private Notes', value: 'Withheld from Citizens' },
    ],
  },
  {
    id: 'transaction-flow',
    tabLabel: 'E-Challan Engine',
    headerCode: 'TRANSACTIONAL LEDGER',
    badgeLabel: 'Deterministic 1:1 Lock',
    title: 'Atomic Violation Approval & Challan Creation',
    description:
      'Approving a violation executes a Firestore transaction linking CHL-{violationId} to its immutable fineAmountSnapshot.',
    highlights: [
      { label: 'Duplicate Guard', value: 'exists(CHL-violationId) check' },
      { label: 'Self-Approval', value: 'Blocked in client & rules' },
      { label: 'Fine Amount', value: 'Immutable on issuance' },
    ],
  },
  {
    id: 'analytics-scope',
    tabLabel: 'Live Analytics',
    headerCode: 'QUERY-DRIVEN METRICS',
    badgeLabel: 'Zero Fabricated Baseline',
    title: 'Real-Record Analytics & Empty State Honesty',
    description:
      'Dashboards compute KPIs, hour distributions, and hotspot frequencies solely from stored Firestore documents.',
    highlights: [
      { label: 'Baseline Data', value: 'None — real records only' },
      { label: 'Cancelled Fees', value: 'Excluded from balances' },
      { label: 'Spark Quotas', value: 'Cursor paginated reads' },
    ],
  },
]

export const PLATFORM_MODULES = [
  {
    number: '01',
    name: 'Admin Command Center',
    statusLabel: 'Firebase Active',
    audience: 'System Administrators',
    description:
      'Governs citizen/officer directories, vehicle verification workflows, officer case assignments, fine categories, challan cancellations, and platform analytics.',
    capabilities: [
      'Approve, reject, or suspend citizen vehicle registrations',
      'Assign pending violations to non-submitting officers',
      'Manage active penalty categories & cancel unpaid challans with reason',
    ],
  },
  {
    number: '02',
    name: 'Traffic Officer Workspace',
    statusLabel: 'Firebase Active',
    audience: 'Traffic Enforcement Personnel',
    description:
      'Provides manual field reporting tools, read-only vehicle lookup, and a split-pane review desk distinguishing private internal notes from citizen notes.',
    capabilities: [
      'Log manual violations against verified Firestore vehicles',
      'Review assigned cases with separate internal & citizen notes',
      'Track individual turnaround metrics & issued challan records',
    ],
  },
  {
    number: '03',
    name: 'Citizen Self-Service Portal',
    statusLabel: 'Firebase Active',
    audience: 'Registered Vehicle Owners',
    description:
      'Enables Firebase account registration, vehicle onboarding, violation inspection (without private notes), test payment checkouts, and printable receipts.',
    capabilities: [
      'Register vehicles and monitor Administrator verification status',
      'Inspect digital E-Challans with clear academic notices',
      'Test checkout payment workflows & download printable PDF receipts',
    ],
  },
  {
    number: '04',
    name: 'Traffic Violation Detection & ANPR',
    statusLabel: 'Planned Future Module',
    audience: 'Automated Monitoring Pipeline',
    description:
      'Architecture boundary reserved for future computer vision (YOLO/OpenCV) and optical character recognition (ANPR) pipelines; not connected today.',
    capabilities: [
      'Automated violation event framing (future AI integration)',
      'License plate localization & OCR normalization (future ANPR)',
      'Structured handoff into the Officer verification queue',
    ],
  },
  {
    number: '05',
    name: 'E-Challan & Test Settlement Engine',
    statusLabel: 'Test Workflow Active',
    audience: 'Enforcement & Citizen Settlement',
    description:
      'Generates deterministic 1:1 digital E-Challans on officer approval, enforces exact fine snapshot locking, preserves transaction records, and renders receipts.',
    capabilities: [
      'Duplicate-safe CHL-{violationId} transactional generation',
      'Zero real money, bank APIs, or payment gateway credentials',
      'Full transaction status tracking inside Firestore',
    ],
  },
  {
    number: '06',
    name: 'Road Safety Analytics Suite',
    statusLabel: 'Firebase Active',
    audience: 'Safety Planners & Administrators',
    description:
      'Calculates KPIs, daily/weekly/monthly trends, 24-hour violation distributions, location frequencies, repeat offenders (approved only), and CSV exports from Firestore.',
    capabilities: [
      'Global filtering across date range, status, location, and offense',
      'Honest empty states when Firestore contains 0 records',
      'Role-scoped insights for Officers & individual Citizens',
    ],
  },
]

export const SYSTEM_NEEDS = [
  {
    title: 'Replacing Fragmented Manual Paper Workflows',
    description:
      'Paper-based traffic ticketing introduces manual transcription delays, inconsistent fee application, and slow notice delivery to vehicle owners.',
  },
  {
    title: 'Evidence-Backed Transparency & Accountability',
    description:
      'Separating internal officer notes from citizen-visible rationales and preserving immutable fine snapshots reduces ambiguity and prevents unauthorized overrides.',
  },
  {
    title: 'Structured Data for Corridor Safety Planning',
    description:
      'Aggregating recorded violations by corridor, hour of day, and repeat offenses from real records supports data-driven safety engineering.',
  },
]

export const EXPECTED_BENEFITS = [
  {
    stakeholder: 'For Citizens',
    points: [
      'Unified digital history of owned vehicles, notices, and test receipts',
      'Clear status visibility and citizen-safe rejection or approval rationales',
      'Self-service portal protected by ownership-scoped Firestore Security Rules',
    ],
  },
  {
    stakeholder: 'For Traffic Officers',
    points: [
      'Split-pane review workspace with separate internal & citizen-visible notes',
      'Conflict-of-interest rules preventing approval of self-reported violations',
      'Read-only challan & vehicle lookup alongside personal turnaround metrics',
    ],
  },
  {
    stakeholder: 'For Administrators',
    points: [
      'Full-lifecycle oversight from vehicle onboarding to challan settlement rates',
      'Configurable violation categories without mutating issued challan amounts',
      'Spark-compatible Cloud Firestore persistence with cursor pagination',
    ],
  },
]
