/* EMORPHOSIS PWA Service Worker v1
 * - HTML & PHP APIs: Network-First (sempre atualizado quando online, fallback offline limpo)
 * - CSS/JS/JSON/Imagens leves: Stale-While-Revalidate (carregamento instantâneo + atualização em segundo plano)
 * - Vídeos (.mp4) / Range requests / POST: sempre direto da rede (nunca quebra streaming 206)
 */
const CACHE_NAME = "emorphosis-pwa-v20";
const PRECACHE_URLS = [
  "/offline.html",
  "/manifest.webmanifest",
  "/assets/img/logo.png",
  "/assets/img/favicon.png",
  "/assets/img/pwa/icon-192.png?v=20261203i",
  "/assets/img/pwa/icon-512.png?v=20261203i"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  const msg = event.data || {};
  if (msg.type === "FLUSH_GAME_CACHE") {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys.map((k) =>
            caches.open(k).then((cache) =>
              cache.keys().then((reqs) =>
                Promise.all(
                  reqs
                    .filter((r) => /\.(js|css|html|php)(\?|$)/i.test(new URL(r.url).pathname) || new URL(r.url).pathname === "/")
                    .map((r) => cache.delete(r))
                )
              )
            )
          )
        )
      ).catch(() => {})
    );
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  if (req.headers.has("range")) return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Nunca interceptar vídeos ou streaming pesado
  if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(url.pathname)) return;

  // Navegação HTML: Network-First com fallback para cache da página ou /offline.html
  if (req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match("/offline.html"))
        )
    );
    return;
  }

  // API PHP (calendário, etc.): Network-First com fallback para último JSON em cache
  if (url.pathname.startsWith("/api/")) {
    if (url.pathname.includes("get_calendar_drops.php")) {
      event.respondWith(
        fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => caches.match(req))
      );
    }
    return;
  }

  // Scripts JS & CSS: Network-First para refletir mutações e atualizações na hora!
  if (/\.(js|css)(\?|$)/i.test(url.pathname)) {
    event.respondWith(
      fetch(req, { cache: "no-store" })
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Imagens / JSON / fontes: Stale-While-Revalidate
  if (/\.(json|png|jpg|jpeg|webp|svg|woff2?)(\?|$)/i.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkFetch = fetch(req)
          .then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
            }
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
  }
});
