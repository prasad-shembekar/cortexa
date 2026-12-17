self.addEventListener("push", (event) => {
  let tag = "cortexa-workspace-activity";
  try {
    const topic = event.data?.json()?.topic;
    if (typeof topic === "string" && /^[A-Za-z0-9_-]{32}$/.test(topic)) tag = topic;
  } catch {
    // A non-JSON message can still display the generic notification.
  }
  event.waitUntil(self.registration.showNotification("New activity in Cortexa", {
    body: "Sign in to view your workspace inbox.",
    tag,
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL("/notifications", self.location.origin).href;
    const pages = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const inbox = pages.find((page) => page.url === url);
    if (inbox) await inbox.focus();
    else await self.clients.openWindow(url);
  })());
});
