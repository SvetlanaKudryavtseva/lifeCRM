/* ============================================================
   sw.js — кэш оболочки lifeCRM для офлайн-запуска (Версия 3)
   ============================================================ */

// ВАЖНО: Меняем версию, чтобы браузер гарантированно скачал новый SW!
const VERSION = 'lifecrm-shell-v3'
const BASE = self.registration.scope

// Добавили manifest.webmanifest в список обязательных файлов
const CORE = [
  BASE,
  BASE + 'index.html',
  BASE + 'manifest.webmanifest', 
  BASE + 'favicon.svg' // Или icon.svg, в зависимости от того, как у вас называется иконка
]

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.allSettled(CORE.map(u => c.add(u).catch(() => {}))))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  
  // Не кэшируем запросы к Supabase и другим внешним доменам
  if (url.origin !== self.location.origin) return

  // 1. Обработка навигации (переходов по страницам)
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then(res => {
          const copy = res.clone()
          caches.open(VERSION).then(c => c.put(BASE + 'index.html', copy))
          return res
        })
        .catch(() => {
          // Если сети нет, отдаем закэшированный index.html
          return caches.match(BASE + 'index.html').then(r => r || new Response('Offline', { status: 503 }))
        })
    )
    return
  }

  // 2. Обработка статических файлов (CSS, JS, картинки, манифест)
  e.respondWith(
    caches.match(req).then(cached => {
      // ЕСЛИ ЕСТЬ В КЭШЕ: сразу отдаем его (идеально для оффлайна!)
      if (cached) return cached;

      // ЕСЛИ НЕТ В КЭШЕ: пробуем сеть
      return fetch(req)
        .then(res => {
          if (res && res.status === 200) {
            const copy = res.clone()
            caches.open(VERSION).then(c => c.put(req, copy))
          }
          return res
        })
        .catch(() => {
          // КРИТИЧЕСКИ ВАЖНО: Никогда не возвращайте undefined!
          // Возвращаем валидный (хоть и пустой) Response, чтобы браузер не упал с TypeError
          return new Response('Resource not available offline', { 
            status: 503, 
            statusText: 'Service Unavailable' 
          })
        })
    })
  )
})