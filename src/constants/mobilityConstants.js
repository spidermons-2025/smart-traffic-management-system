/**
 * Shared SmartTraffic Urban Mobility, Junction, Incident, Emergency & Appeal constants.
 * Simulated map corridors are explicitly separated and flagged as SIMULATED DATA.
 */

export const INCIDENT_CATEGORIES = [
  'Road Accident',
  'Traffic Congestion',
  'Broken Traffic Signal',
  'Road Damage',
  'Road Blockage',
  'Public Safety Hazard',
  'Emergency Situation',
  'Other',
]

export const INCIDENT_SEVERITIES = ['Low', 'Medium', 'High', 'Critical']

export const INCIDENT_STATUSES = [
  'Submitted',
  'Under Review',
  'Assigned',
  'In Progress',
  'Resolved',
  'Rejected',
]

export const TRAFFIC_DENSITY_LEVELS = {
  Low: {
    label: 'Low',
    color: '#37D6A0',
    badgeVariant: 'green',
    description: 'Free-flowing traffic corridor',
  },
  Moderate: {
    label: 'Moderate',
    color: '#FFB547',
    badgeVariant: 'amber',
    description: 'Balanced urban queue load',
  },
  Heavy: {
    label: 'Heavy',
    color: '#F97316',
    badgeVariant: 'amber',
    description: 'Slow-moving approaches requiring signal balance',
  },
  Severe: {
    label: 'Severe',
    color: '#F46B78',
    badgeVariant: 'red',
    description: 'Severe congestion or lane disruption',
  },
}

export const JUNCTION_SIGNAL_STATES = [
  'Adaptive',
  'NS-Green',
  'EW-Green',
  'Emergency Priority',
  'All-Red',
]

export const JUNCTION_OPERATIONAL_STATUSES = ['Active', 'Maintenance', 'Offline']

export const DEFAULT_CITY_CENTER = {
  lat: 22.5726,
  lng: 88.3639,
  label: 'Metro Traffic Command Grid (Sample Center)',
}

/**
 * Simulated road corridor segments shown ONLY when the user keeps the
 * Traffic Density / Road Closures simulation layers enabled on the GIS map.
 * Explicitly badged "SIMULATED DATA" so it is never mistaken for live sensor telemetry.
 */
export const SIMULATED_CORRIDOR_SEGMENTS = [
  {
    id: 'COR-SIM-01',
    name: 'Park Street – Chowringhee Corridor (Simulated)',
    density: 'Heavy',
    closureStatus: 'Open',
    dataSourceType: 'SIMULATED DATA',
    avgSpeedKmph: 21,
    coords: [
      [22.5515, 88.3502],
      [22.5542, 88.3532],
      [22.5582, 88.3568],
    ],
    note: 'Simulated peak corridor profile; not connected to physical inductive loop counters.',
  },
  {
    id: 'COR-SIM-02',
    name: 'Esplanade – BBD Bagh Central Loop (Simulated)',
    density: 'Moderate',
    closureStatus: 'Open',
    dataSourceType: 'SIMULATED DATA',
    avgSpeedKmph: 32,
    coords: [
      [22.5648, 88.3518],
      [22.5698, 88.3512],
      [22.5738, 88.3501],
    ],
    note: 'Simulated mid-day transit flow corridor.',
  },
  {
    id: 'COR-SIM-03',
    name: 'EM Bypass – Science City Arterial (Simulated)',
    density: 'Low',
    closureStatus: 'Open',
    dataSourceType: 'SIMULATED DATA',
    avgSpeedKmph: 44,
    coords: [
      [22.5396, 88.3976],
      [22.5488, 88.3992],
      [22.5612, 88.4018],
    ],
    note: 'Simulated arterial corridor.',
  },
  {
    id: 'COR-SIM-04',
    name: 'Sealdah Utility Maintenance Detour (Simulated Closure)',
    density: 'Severe',
    closureStatus: 'Partial Closure',
    dataSourceType: 'SIMULATED DATA',
    avgSpeedKmph: 11,
    coords: [
      [22.5655, 88.3698],
      [22.5688, 88.3712],
      [22.5724, 88.3728],
    ],
    note: 'Simulated lane-closure advisory for routing demonstration.',
  },
]

export const APPEAL_STATUSES = [
  'Submitted',
  'Under Review',
  'Approved - Waived',
  'Rejected',
]

export const EMERGENCY_VEHICLE_CATEGORIES = [
  'Ambulance',
  'Fire Service',
  'Emergency Response Unit',
]

export const EMERGENCY_STATUSES = ['Active', 'Completed', 'Cancelled']
