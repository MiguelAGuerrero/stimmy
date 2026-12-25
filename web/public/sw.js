// stimmy's service worker: lets the page open without a network once it has
// been visited, and lets it be installed as an app.
//
// - The page itself: from the network first, so a new version arrives whenever
//   there is a connection; the stored copy when there is none, or when the
//   network has not answered in a second. What it then answers is kept, with
//   its files, for the next time.
// - Built files (assets/…): their names change with their content, so a stored
//   copy is always right: stored copy first.
// - After each page load from the network, built files no longer in the build
//   are removed, so old versions do not pile up.

const CACHE = "stimmy";
const SHELL = [
  "./",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];

/** Every file kept from the start: all but the images, each of them kept once a scene has asked for it. */
const atOnce = async () => [...(await builtFiles())].filter((file) => !file.endsWith(".webp"));

/** Every file the build produced, from Vite's build manifest. */
async function builtFiles() {
  const response = await fetch("./asset-manifest.json", { cache: "no-store" });
  const files = new Set();
  for (const entry of Object.values(await response.json())) {
    files.add(new URL(entry.file, self.registration.scope).href);
    for (const file of [...(entry.css ?? []), ...(entry.assets ?? [])]) files.add(new URL(file, self.registration.scope).href);
  }
  return files;
}

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    await cache.addAll(await atOnce());
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

/** How long the stored page waits for a newer one, in ms. */
const SOON = 1000;

/** A page that came too late to be shown: stored once every file it needs is. Nothing is removed, as the page showing is still the old one. */
async function keepForNext(response) {
  if (!response.ok) return;
  const cache = await caches.open(CACHE);
  for (const file of await atOnce()) if ((await cache.match(file)) === undefined) await cache.add(file);
  await cache.put("./", response);
}

async function prune() {
  const keep = await builtFiles();
  const cache = await caches.open(CACHE);
  for (const request of await cache.keys()) {
    if (request.url.includes("/assets/") && !keep.has(request.url)) await cache.delete(request);
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith((async () => {
      // Asked of the server every time: going back to a page, a browser would take its own copy of it, however old.
      const asked = fetch(request, { cache: "no-cache" });
      const late = Symbol();
      let response;
      try {
        response = await Promise.race([asked, new Promise((resolve) => setTimeout(resolve, SOON, late))]);
        if (response === late) {
          const stored = await caches.match("./");
          if (stored !== undefined) {
            event.waitUntil(asked.then(keepForNext).catch(() => {}));
            return stored;
          }
          response = await asked;
        }
      } catch {
        return (await caches.match("./")) ?? Response.error();
      }
      // Stored beside, never in the way: a device with no room left still gets the page that has just arrived, not the old copy.
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put("./", copy)).then(prune).catch(() => {}));
      }
      return response;
    })());
    return;
  }

  event.respondWith((async () => {
    const stored = await caches.match(request);
    if (stored) return stored;
    const response = await fetch(request);
    if (response.ok && request.url.includes("/assets/")) (await caches.open(CACHE)).put(request, response.clone());
    return response;
  })());
});
