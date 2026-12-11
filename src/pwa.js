// ============================================================
//  pwa.js — МАНИФЕСТ И SERVICE WORKER БЕЗ ОШИБОК В КОНСОЛИ
//  Манифест подключается только после проверки: если статичный
//  файл отдаётся не JSON (404 / index.html), собираем манифест
//  на лету из Blob — браузер всегда получает валидный JSON.
//  Service worker регистрируется только если файл реально есть.
// ============================================================

const BASE = import.meta.env.BASE_URL || '/'
const ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#16280F"/><g stroke="#B6D98C" stroke-width="34" stroke-linecap="round"><path d="M256 128v256"/><path d="M145 192l222 128"/><path d="M367 192L145 320"/></g><circle cx="352" cy="160" r="26" fill="#C98FD3"/></svg>`
const ICON_URL = 'data:image/svg+xml,' + encodeURIComponent(ICON_SVG)

function buildManifest() {
  const start = new URL(BASE, location.origin).href
  return {
    name: 'sveta* — личный кабинет',
    short_name: 'sveta*',
    description: 'Личный журнал: фокус, привычки, план дня, Seonik, английский и идеи. Работает офлайн.',
    lang: 'ru',
    start_url: start,
    scope: start,
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: '#E8EBE4',
    theme_color: '#1F3A12',
    icons: [
      { src: ICON_URL, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: ICON_URL, sizes: 'any', type: 'image/svg+xml', purpose: 'maskable' }
    ]
  }
}

async function installManifest() {
  let href = null
  try {
    const res = await fetch(BASE + 'manifest.webmanifest', { cache: 'no-store' })
    if (res.ok) {
      const text = await res.text()
      JSON.parse(text)                       // упадёт, если вместо JSON пришёл HTML
      href = BASE + 'manifest.webmanifest'
    }
  } catch { /* файла нет или это не JSON — соберём сами */ }

  if (!href) {
    href = URL.createObjectURL(new Blob([JSON.stringify(buildManifest())], { type: 'application/manifest+json' }))
  }
  let link = document.querySelector('link[rel="manifest"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'manifest'
    document.head.appendChild(link)
  }
  link.href = href
}

async function installWorker() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  try {
    const res = await fetch(BASE + 'sw.js', { cache: 'no-store' })
    const type = res.headers.get('content-type') || ''
    if (!res.ok || !/javascript|ecmascript/i.test(type)) return   // файла нет — тихо пропускаем
    await navigator.serviceWorker.register(BASE + 'sw.js', { scope: BASE })
  } catch { /* офлайн-кэш недоступен, приложение работает как обычно */ }
}

installManifest()
window.addEventListener('load', installWorker)