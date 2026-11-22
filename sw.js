/* School Office service worker: makes the app open with no internet.
   Strategy: try the network first (so a new deploy reaches everyone automatically),
   fall back to the saved copy when offline. Supabase requests are never touched here;
   offline changes are kept in the app's own database and uploaded by sync.js. */
const CACHE = "school-office-v1";
const SHELL = [
  "./", "index.html", "config.js", "manifest.json",
  "css/app.css", "css/print.css",
  "js/util.js", "js/model.js", "js/store.js", "js/sync.js", "js/excel.js", "js/ui.js", "js/setup.js",
  "js/students.js", "js/profile.js", "js/challans.js", "js/finance.js", "js/payroll.js",
  "js/attendance.js", "js/exams.js", "js/certificates.js", "js/home.js", "js/main.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/apple-touch-icon.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(
    SHELL.map(u => c.add(new Request(u, { cache: "reload" })).catch(() => {}))   // one missing file must not break install
  )).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

function networkFirst(req, timeoutMs) {
  return new Promise(resolve => {
    let done = false;
    const fromCache = () => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match("index.html"));
    const timer = setTimeout(() => { if (!done) fromCache().then(r => { if (r && !done) { done = true; resolve(r); } }); }, timeoutMs);
    fetch(req).then(res => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      if (!done) { done = true; clearTimeout(timer); resolve(res); }
    }).catch(() => {
      clearTimeout(timer);
      if (!done) fromCache().then(r => { done = true; resolve(r || Response.error()); });
    });
  });
}

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;     // Supabase etc.: leave alone
  if (url.pathname.endsWith("/sw.js")) return;
  e.respondWith(networkFirst(req, 4000));
});
