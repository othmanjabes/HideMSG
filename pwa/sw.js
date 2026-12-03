// عامل الخدمة: يحفظ ملفات التطبيق ليعمل بلا إنترنت.
// قائمة الملفات ورقم الإصدار يملؤهما vite.config.ts عند البناء.
const PRECACHE = __PRECACHE__
const CACHE = 'hidemsg-' + __VERSION__

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hidemsg-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return

  // الصفحة: من الشبكة أولاً لتصل التحديثات، ومن المخزن إن لم يوجد إنترنت.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('./', copy))
          return res
        })
        .catch(() => caches.match('./', { ignoreSearch: true, ignoreVary: true })),
    )
    return
  }

  // الملفات (أسماؤها تتغير مع كل إصدار): من المخزن أولاً.
  // ignoreVary: بعض الخوادم ترسل «Vary: Origin»، وطلبات السكربتات تحمل Origin فلا تطابق المخزن.
  event.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
