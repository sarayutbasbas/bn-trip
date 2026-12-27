/* global shell,version */
const fallbackKey = "/__routerao_recovery";
async function previousShell() {
  const names = (await caches.keys())
    .filter((name) => name.startsWith("routerao-shell-") && name !== version)
    .reverse();
  for (const name of names) {
    const cache = await caches.open(name);
    if (await cache.match(fallbackKey)) continue;
    if (await cache.match("/index.html")) return name;
  }
}
async function openApp(request) {
  const current = await caches.open(version);
  const recovery = await current.match(fallbackKey);
  const page = await current.match("/index.html");
  if (!recovery && page) return page;
  const previous = await previousShell();
  if (previous) {
    const saved = await (await caches.open(previous)).match("/index.html");
    if (saved) return saved;
  }
  return page || fetch(request);
}
const documents = "bn-trip-private-documents-v1";
self.addEventListener("message", (event) => {
  if (event.data === "CLEAN_UNUSED")
    event.waitUntil(
      (async () => {
        if (self.registration.installing || self.registration.waiting) return;
        const names = await caches.keys();
        const previous = await previousShell();
        let count = 0;
        for (const name of names) {
          if (name === version || name === previous) continue;
          if (
            name.startsWith("routerao-static-") ||
            name.startsWith("routerao-shell-")
          ) {
            if (await caches.delete(name)) count++;
          }
        }
        event.ports[0]?.postMessage(count);
      })(),
    );
  if (event.data === "RECOVER_SHELL")
    event.waitUntil(
      (async () => {
        const previous = await previousShell();
        if (previous)
          await (
            await caches.open(version)
          ).put(fallbackKey, new Response(previous));
        event.ports[0]?.postMessage(Boolean(previous));
      })(),
    );
  if (event.data === "CLAIM_APP") event.waitUntil(self.clients.claim());
});
// Vite fingerprints bundle URLs. Copy matching entries from the old shell
// without fetching again. Public assets without a hash always revalidate.
async function installShell() {
  const cache = await caches.open(version);
  const prior = await previousShell();
  const previous = prior ? await caches.open(prior) : undefined;
  const missing = [];
  for (const path of shell) {
    if (previous && path.startsWith("/bundle/")) {
      const saved = await previous.match(path, { ignoreVary: true });
      if (saved?.ok) {
        await cache.put(path, saved);
        continue;
      }
    }
    missing.push(
      new Request(path, {
        cache: path.startsWith("/bundle/") ? "default" : "no-cache",
      }),
    );
  }
  await cache.addAll(missing);
  const html = await (await cache.match("/index.html")).text();
  const entry = shell.find(
    (path) => /^\/bundle\/index-[\w-]+\.js$/.test(path) && html.includes(path),
  );
  if (
    !entry ||
    !(await cache.match(entry))?.headers
      .get("Content-Type")
      ?.includes("javascript")
  )
    throw Error("Invalid app shell");
  await cache.delete(fallbackKey);
  await self.skipWaiting();
}
self.addEventListener("install", (event) =>
  event.waitUntil(
    installShell().catch(async (error) => {
      await caches.delete(version);
      throw error;
    }),
  ),
);
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      const previous = await previousShell();
      for (const name of names) {
        if (
          (name.startsWith("routerao-shell-") &&
            name !== version &&
            name !== previous) ||
          name.startsWith("routerao-static-") ||
          name === "bn-trip-private-data-v1"
        )
          await caches.delete(name);
      }
      await self.clients.claim();
    })(),
  );
});
// A new WebKit tab may not see the staged CacheStorage entry yet.
// Only look up files belonging to the account that opened this app.
async function queuedFile(path) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open("routerao-reader");
    req.onupgradeneeded = () => req.transaction.abort();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  try {
    const read = (store, key) =>
      new Promise((resolve, reject) => {
        const request = db.transaction(store).objectStore(store).get(key);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    const session = await read("reads", "session");
    if (!session) return;
    const queue = await read("outbox", JSON.parse(session.body).id);
    for (const change of (queue || []).reverse()) {
      const doc =
        change.entity === "document" &&
        path ===
          "/api/trips/" + change.trip + "/documents/" + change.id + "/file";
      if (doc && change.method === "DELETE")
        return new Response(null, { status: 404 });
      const file = doc ? change.attachment : change.images?.[path];
      if (file)
        return new Response(file.bytes, {
          headers: {
            "Content-Type": file.type,
            "Content-Length": String(file.bytes.byteLength),
            "X-Content-Type-Options": "nosniff",
          },
        });
    }
  } finally {
    db.close();
  }
}
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== location.origin || request.method !== "GET") return;
  if (url.pathname.startsWith("/api/")) {
    if (
      url.pathname.startsWith("/api/uploads/") ||
      /^\/api\/trips\/[^/]+\/documents\/[^/]+\/file$/.test(url.pathname)
    ) {
      if (url.searchParams.has("offline-refresh")) return;
      event.respondWith(
        (async () => {
          const staged = await caches.open("bn-trip-private-staged-v1");
          const saved = await caches.open(documents);
          const options = { ignoreSearch: true, ignoreVary: true };
          return (
            (await staged.match(request, options)) ||
            // Only offline uploads and documents can have pending replacements.
            ((url.pathname.startsWith("/api/uploads/offline-") ||
              url.pathname.startsWith("/api/trips/")) &&
              (await queuedFile(url.pathname).catch(() => undefined))) ||
            (await saved.match(request, options)) ||
            fetch(request)
          );
        })(),
      );
    }
    return;
  }
  if (request.mode === "navigate") {
    event.respondWith(openApp(request));
  } else if (
    shell.includes(url.pathname) ||
    url.pathname.startsWith("/bundle/") ||
    /^\/(images|maps|flags|assets|card-brands|booking-platforms)\//.test(
      url.pathname,
    )
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(version);
        // Static bundles are identical across the same-origin module and install requests.
        const saved = await cache.match(request, {
          ignoreVary: true,
        });
        if (saved) return saved;
        if (url.pathname.startsWith("/bundle/")) {
          const old = await caches.match(request, { ignoreVary: true });
          if (old) return old;
        }
        const fresh = await fetch(request);
        if (fresh.ok && !fresh.redirected)
          await cache.put(request, fresh.clone()).catch(() => {});
        return fresh;
      })(),
    );
  }
});
