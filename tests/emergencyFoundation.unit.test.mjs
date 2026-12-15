import assert from 'node:assert/strict'
import test from 'node:test'
import {
  EMERGENCY_COMMAND_SECTIONS,
  EMERGENCY_OVERVIEW_METRIC_SPECS,
  EMERGENCY_PRIORITY_LEVELS,
  EMERGENCY_PRIORITY_MAP,
} from '../src/constants/emergencyConstants.js'

test('Emergency Command Center defines all 8 required sections in order', () => {
  const labels = EMERGENCY_COMMAND_SECTIONS.map((section) => section.label)
  assert.deepEqual(labels, [
    'Emergency Overview',
    'Incoming Emergency Requests',
    'Active Incidents',
    'Incident Management',
    'Emergency Dispatch Center',
    'Officer Availability',
    'Emergency Map',
    'Response History',
  ])
})

test('Emergency Overview defines all 6 required summary cards with empty-state subtext', () => {
  const labels = EMERGENCY_OVERVIEW_METRIC_SPECS.map((metric) => metric.label)
  assert.deepEqual(labels, [
    'Total Active Incidents',
    'Incoming Reports',
    'Critical Emergencies',
    'Pending Assignments',
    'Available Officers',
    'Resolved Incidents',
  ])
  for (const metric of EMERGENCY_OVERVIEW_METRIC_SPECS) {
    assert.ok(metric.emptySubtext && metric.emptySubtext.length > 0)
    assert.ok(
      EMERGENCY_COMMAND_SECTIONS.some((section) => section.key === metric.targetTab),
      `Metric ${metric.key} should point to a valid command center tab`
    )
  }
})

test('Emergency Priority Classification covers Critical, High, Medium, and Low', () => {
  const labels = EMERGENCY_PRIORITY_LEVELS.map((tier) => tier.label)
  assert.deepEqual(labels, ['Critical', 'High', 'Medium', 'Low'])
  for (const key of ['critical', 'high', 'medium', 'low']) {
    assert.ok(EMERGENCY_PRIORITY_MAP[key])
    assert.ok(EMERGENCY_PRIORITY_MAP[key].badgeClass.includes('bg-'))
  }
})
