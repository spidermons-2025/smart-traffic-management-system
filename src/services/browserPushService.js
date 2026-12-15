/**
 * Browser Notification API & optional Firebase Cloud Messaging (FCM) Web Push helper.
 * Requests permission strictly after user interaction, handles denied/unsupported states
 * cleanly, and deduplicates foreground notifications by notificationId.
 */

const shownForegroundTags = new Set()

export function getBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported'
  }
  return Notification.permission
}

export async function requestBrowserNotificationPermission() {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, permission: 'unsupported', fcmToken: null }
  }
  try {
    const permission = await Notification.requestPermission()
    if (permission !== 'granted') {
      return { supported: true, permission, fcmToken: null }
    }

    // Optional FCM Web Push registration when public VAPID key is configured
    const vapidKey = String(import.meta.env?.VITE_FIREBASE_VAPID_KEY || '').trim()
    let fcmToken = null
    if (vapidKey && 'serviceWorker' in navigator) {
      try {
        const [{ getMessaging, getToken, isSupported }, { getFirebaseApp }] = await Promise.all([
          import('firebase/messaging'),
          import('../firebase/firebaseApp.js'),
        ])
        const supported = await isSupported()
        const app = getFirebaseApp()
        if (supported && app) {
          const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
          const messaging = getMessaging(app)
          fcmToken = await getToken(messaging, {
            vapidKey,
            serviceWorkerRegistration: registration,
          })
        }
      } catch {
        // FCM optional; foreground Notification API still works cleanly
        fcmToken = null
      }
    }

    return { supported: true, permission, fcmToken }
  } catch {
    return { supported: true, permission: getBrowserNotificationPermission(), fcmToken: null }
  }
}

export function showForegroundBrowserNotification({
  notificationId,
  title,
  message,
  targetPath = '/dashboard/admin/incidents',
  onNavigate,
} = {}) {
  if (getBrowserNotificationPermission() !== 'granted') {
    return { shown: false, reason: 'permission_not_granted' }
  }
  const tag = String(notificationId || '')
  if (tag && shownForegroundTags.has(tag)) {
    return { shown: false, reason: 'duplicate_tag' }
  }
  try {
    const notif = new Notification(title || 'SmartTraffic Alert', {
      body: message || '',
      tag: tag || undefined,
    })
    notif.onclick = () => {
      window.focus?.()
      if (onNavigate && targetPath) onNavigate(targetPath)
      notif.close()
    }
    if (tag) shownForegroundTags.add(tag)
    return { shown: true }
  } catch {
    return { shown: false, reason: 'notification_error' }
  }
}
