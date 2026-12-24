// Guarda solo archivos estáticos y la página sin conexión.
// Nunca guarda páginas con sesión ni respuestas de Supabase.
const CACHE = 'finanzas-v1'
const SIN_CONEXION = '/sin-conexion.html'

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(SIN_CONEXION))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (evento) => {
  const { request } = evento
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  if (request.mode === 'navigate') {
    evento.respondWith(fetch(request).catch(() => caches.match(SIN_CONEXION)))
    return
  }

  if (url.pathname.startsWith('/_next/static/')) {
    evento.respondWith(
      caches.match(request).then(
        (guardada) =>
          guardada ??
          fetch(request).then((respuesta) => {
            if (respuesta.ok) {
              const copia = respuesta.clone()
              evento.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copia)))
            }
            return respuesta
          }),
      ),
    )
  }
})
