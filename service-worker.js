const CACHE_NAME = 'baan-krong-nok-v1';

self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

// รับข้อความแจ้งเตือนจากร้าน
self.addEventListener('push', event => {
  let data = {};

  try {
    data = event.data ? event.data.json() : {};
  } catch (error) {
    data = {
      title: 'บ้านกรงนก',
      body: event.data ? event.data.text() : 'มีข้อความใหม่จากร้าน'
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
    tag: data.tag || 'baan-krong-nok-message'
  };

  event.waitUntil(
    self.registration.showNotification(title, options)
  );
});

// เมื่อลูกค้ากดการแจ้งเตือน
self.addEventListener('notificationclick', event => {
  event.notification.close();

  const targetUrl = new URL(
    event.notification.data?.url || './account.html',
    self.location.origin
  ).href;

  event.waitUntil(
    clients.matchAll({
      type: 'window',
      includeUncontrolled: true
    }).then(windowClients => {
      for (const client of windowClients) {
        if (client.url.startsWith(self.location.origin)) {
          return client.navigate(targetUrl).then(
            navigatedClient => navigatedClient.focus()
          );
        }
      }

      return clients.openWindow(targetUrl);
    })
  );
});
