// Service Worker para Bfour Studio
// Maneja eventos push y muestra notificaciones nativas.

self.addEventListener('install', (event) => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  let payload = {
    title: 'Bfour',
    body: 'Tienes una nueva actualización',
    url: '/dashboard',
    tag: 'bfour-notification',
  }

  if (event.data) {
    try {
      payload = { ...payload, ...event.data.json() }
    } catch (err) {
      payload.body = event.data.text() || payload.body
    }
  }

  const options = {
    body: payload.body,
    icon: '/bfour-logo.png',
    badge: '/bfour-logo.png',
    tag: payload.tag,
    renotify: true,
    data: { url: payload.url },
    vibrate: [120, 60, 120],
    requireInteraction: false,
  }

  event.waitUntil(self.registration.showNotification(payload.title, options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = (event.notification.data && event.notification.data.url) || '/dashboard'

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // Si hay una ventana abierta del mismo origen, foco + navegar
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus()
          if ('navigate' in client) client.navigate(url)
          return
        }
      }
      // Si no hay ventana, abrir una nueva
      if (self.clients.openWindow) return self.clients.openWindow(url)
    }),
  )
})
