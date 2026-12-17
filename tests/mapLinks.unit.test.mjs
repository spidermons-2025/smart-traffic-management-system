import test from 'node:test'
import assert from 'node:assert/strict'

import {
  buildGoogleMapsUrl,
  extractCoordinatesFromRecord,
  hasExactCoordinates,
} from '../src/utils/mapLinks.js'
import {
  mergeNotificationsWithBroadcasts,
  resolveNotificationTargetPath,
} from '../src/services/emergencyNotificationService.js'

test('mapLinks: resolves explicit coordinates, embedded GPS text, address fallback, and invalid guards', () => {
  assert.equal(
    buildGoogleMapsUrl({ latitude: 22.72254, longitude: 88.49464 }),
    'https://www.google.com/maps?q=22.72254,88.49464'
  )

  assert.equal(
    buildGoogleMapsUrl({
      record: { incidentAddress: 'GPS Location (22.72254, 88.49464)' },
      address: 'GPS Location (22.72254, 88.49464)',
    }),
    'https://www.google.com/maps?q=22.72254,88.49464'
  )

  assert.deepEqual(
    extractCoordinatesFromRecord({
      incidentLatitude: '22.5726',
      incidentLongitude: '88.3639',
    }),
    { lat: 22.5726, lng: 88.3639 }
  )

  assert.equal(
    hasExactCoordinates({
      text: 'Road Accident at GPS Location (22.5726, 88.3639).',
    }),
    true
  )

  assert.equal(
    buildGoogleMapsUrl({ address: 'Park Street Crossing, Kolkata' }),
    'https://www.google.com/maps/search/?api=1&query=Park%20Street%20Crossing%2C%20Kolkata'
  )
  assert.equal(
    hasExactCoordinates({ address: 'Park Street Crossing, Kolkata' }),
    false
  )

  // Reject invalid / placeholder inputs cleanly
  assert.equal(buildGoogleMapsUrl({ latitude: 0, longitude: 0 }), '')
  assert.equal(buildGoogleMapsUrl({ latitude: '', longitude: 88.4 }), '')
  assert.equal(buildGoogleMapsUrl({ latitude: 120, longitude: 88.4 }), '')
  assert.equal(buildGoogleMapsUrl({ address: 'Citizen Location' }), '')
  assert.equal(buildGoogleMapsUrl({ address: 'Not specified' }), '')
  assert.equal(
    buildGoogleMapsUrl({ text: 'Citizen urgent alert without coordinates.' }),
    ''
  )
})

test('notifications: resolveNotificationTargetPath & mergeNotificationsWithBroadcasts', () => {
  assert.equal(
    resolveNotificationTargetPath({
      isBroadcast: true,
      targetPath: '/dashboard/office/emergency-dispatch',
    }),
    '/dashboard/office/emergency-dispatch#active-citizen-alerts'
  )
  assert.equal(
    resolveNotificationTargetPath({
      isBroadcast: true,
      targetPath: '/dashboard/admin/emergency-management#active-citizen-alerts',
    }),
    '/dashboard/admin/emergency-management#active-citizen-alerts'
  )
  assert.equal(
    resolveNotificationTargetPath({
      isBroadcast: false,
      targetPath: '/dashboard/office/incidents',
    }),
    '/dashboard/office/incidents'
  )
  assert.equal(resolveNotificationTargetPath({ targetPath: '' }), '')

  const merged = mergeNotificationsWithBroadcasts(
    [{ id: 'BRD:1', createdAt: { seconds: 100 } }],
    [{ id: 'NTF:1', createdAt: { seconds: 250 } }, { id: 'NTF:2', createdAt: { seconds: 50 } }]
  )
  assert.deepEqual(
    merged.map((m) => m.id),
    ['NTF:1', 'BRD:1', 'NTF:2']
  )
})
