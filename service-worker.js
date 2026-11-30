// ======================================
// BAAN KRONG NOK - SERVICE WORKER
// Push Notification
// ======================================
self.addEventListener('install', event => {
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});
// ======================================
// รับข้อความแจ้งเตือนจากร้าน
// ======================================
self.addEventListener('push', event => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {
      title: 'บ้านกรงนก',
      body: event.data
        ? event.data.text()
        : 'มีข้อความใหม่จากร้านบ้านกรงนก'
    };
  }
  const title = data.title || '🐦 บ้านกรงนก';
  const options = {
    body: data.body || 'มีข้อความใหม่จากร้านบ้านกรงนก',
    icon: './Logo.JPG',
    badge: './Logo.JPG',
    data: {
      url: data.url || './account.html'
    },
    tag: data.tag || 'baan-krong-nok-message',
    renotify: true
  };
  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});
// ======================================
// เมื่อลูกค้ากดการแจ้งเตือน
// ======================================
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    let targetUrl;
    try {
      const requestedUrl = new URL(
        event.notification.data?.url || './account.html',
        self.registration.scope
      );
      const allowedOrigin = new URL(self.registration.scope).origin;
      if (requestedUrl.origin !== allowedOrigin) {
        targetUrl = new URL('./account.html', self.registration.scope);
      } else {
        targetUrl = requestedUrl;
      }
    } catch (error) {
      targetUrl = new URL('./account.html', self.registration.scope);
    }
    const windowClients = await self.clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    });
    for (const client of windowClients) {
      if (client.url.startsWith(self.registration.scope)) {
        await client.navigate(targetUrl.href);
        return client.focus();
      }
    }
    return self.clients.openWindow(targetUrl.href);
  })());
});
