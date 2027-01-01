// Admin app: shows the order notifications. No caching, so the panel is always the newest version.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch {}
  e.waitUntil(self.registration.showNotification(d.title || "Naya order", { body: d.body || "", icon: "/brand/icon-192.png", badge: "/brand/icon-192.png" }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    const open = list[0];
    if (open) return open.navigate("/all-orders?from=push").then((c) => (c || open).focus());
    return self.clients.openWindow("/all-orders?from=push");
  }));
});
