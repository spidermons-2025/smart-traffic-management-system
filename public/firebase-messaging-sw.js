/* eslint-disable no-undef */
self.addEventListener('push', (event) => {
  let payload = {}
  try {
    payload = event.data ? event.data.json() : {}
  } catch {
    payload = { notification: { title: 'SmartTraffic Emergency Alert', body: event.data?.text() || '' } }
  }

  const title = payload?.notification?.title || payload?.data?.title || 'SmartTraffic Emergency Alert'
  const body = payload?.notification?.body || payload?.data?.body || 'Open dashboard for details.'
  const tag = payload?.data?.notificationId || 'stms-emergency'
  const targetPath = payload?.data?.targetPath || '/dashboard/admin/incidents'

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/app-icon.jpg',
      tag,
      data: { targetPath },
    })
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetPath = event.notification?.data?.targetPath || '/dashboard/admin/incidents'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) {
          client.focus()
          client.navigate?.(targetPath)
          return
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetPath)
      }
      return undefined
    })
  )
})
