/**
 * Sample Violation Categories (Phase 4 Demonstration Configuration).
 * Fine amounts and legal references are illustrative configurable values
 * for academic demonstration and must not be treated as authoritative law.
 */
export const VIOLATION_SEVERITIES = ['Low', 'Medium', 'High', 'Critical']

export const VIOLATION_VEHICLE_CATEGORIES = [
  'All Vehicles',
  'Two-Wheeler',
  'Four-Wheeler',
  'Heavy Vehicle',
]

export const MOCK_VIOLATION_TYPES = [
  {
    typeId: 'VTP-001',
    name: 'No Helmet',
    description:
      'Rider or pillion observed operating a two-wheeler without a fastened protective helmet.',
    vehicleCategory: 'Two-Wheeler',
    defaultFineAmount: 500,
    legalReference: 'Sample Ref: Sec. 129 / 194D (Demo)',
    severity: 'Medium',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-002',
    name: 'Red-Light Jumping',
    description:
      'Vehicle crossing the marked stop line while the intersection signal phase is red.',
    vehicleCategory: 'All Vehicles',
    defaultFineAmount: 1000,
    legalReference: 'Sample Ref: Sec. 119 / 184 (Demo)',
    severity: 'High',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-003',
    name: 'Over-Speeding',
    description:
      'Vehicle speed recorded above the posted corridor speed limit.',
    vehicleCategory: 'All Vehicles',
    defaultFineAmount: 1500,
    legalReference: 'Sample Ref: Sec. 112 / 183 (Demo)',
    severity: 'High',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-004',
    name: 'No Seat Belt',
    description:
      'Driver or front passenger observed traveling in a four-wheeler without a fastened seat belt.',
    vehicleCategory: 'Four-Wheeler',
    defaultFineAmount: 1000,
    legalReference: 'Sample Ref: Sec. 194B (Demo)',
    severity: 'Medium',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-005',
    name: 'Triple Riding',
    description:
      'More than two persons riding on a single two-wheeler on a public roadway.',
    vehicleCategory: 'Two-Wheeler',
    defaultFineAmount: 1000,
    legalReference: 'Sample Ref: Sec. 128 / 194C (Demo)',
    severity: 'Medium',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-006',
    name: 'Mobile Phone Usage',
    description:
      'Use of a handheld mobile communication device while driving in motion.',
    vehicleCategory: 'All Vehicles',
    defaultFineAmount: 1500,
    legalReference: 'Sample Ref: Sec. 184(c) (Demo)',
    severity: 'High',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-007',
    name: 'Wrong-Side Driving',
    description:
      'Operating a vehicle against designated one-way or divided carriageway flow.',
    vehicleCategory: 'All Vehicles',
    defaultFineAmount: 1500,
    legalReference: 'Sample Ref: Sec. 184 (Demo)',
    severity: 'Critical',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
  {
    typeId: 'VTP-008',
    name: 'Parking Violation',
    description:
      'Stopping or parking in a marked no-parking zone, crosswalk, or emergency lane.',
    vehicleCategory: 'All Vehicles',
    defaultFineAmount: 500,
    legalReference: 'Sample Ref: Sec. 122 / 177 (Demo)',
    severity: 'Low',
    status: 'Active',
    createdAt: '2026-08-01 09:00',
    updatedAt: '2026-08-01 09:00',
  },
]
