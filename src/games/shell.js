// ============================================================
//  games/shell.js — ОБЩАЯ ОБОЛОЧКА ВСЕХ ИГР
//  Оверлей, верхняя панель: домик, кнопка Games со списком игр
//  (галочка = игра по умолчанию и сразу активный экран), звук.
//  Открытие списка больше не перерисовывает экран — бой не сбивается.
// ============================================================

import { state, saveState } from '../state.js'
import './games.css'

let overlay = null
let keyFn = null
let rerenderFn = null
let hubFn = null
let audioCtx = null
let toast = null
let toastTimer = null
let lastPhrase = -1
let menu = null
let menuOpen = false

const RETRY_PHRASES = [
  { en: 'Try again!', ru: 'Попробуй ещё!' },
  { en: 'Not quite — have another go!', ru: 'Не совсем — попробуй ещё раз!' },
  { en: 'Almost! Try once more!', ru: 'Почти! Попробуй ещё разок!' },
  { en: 'Give it another shot!', ru: 'Сделай ещё одну попытку!' },
  { en: 'Oops! Try again!', ru: 'Упс! Попробуй ещё!' },
  { en: 'You can do it — try again!', ru: 'Ты сможешь — попробуй ещё!' },
  { en: 'So close! One more try!', ru: 'Так близко! Ещё одна попытка!' },
  { en: 'Keep going — try again!', ru: 'Продолжай — попробуй ещё!' }
]

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[r[i], r[j]] = [r[j], r[i]] } return r }

export function ensureAudioMeta() {
  if (!state.language) state.language = {}
  if (!state.language.wordsGame) state.language.wordsGame = { streak: 0, lastPlayed: null, bestSeconds: null, totalGames: 0, muted: false }
}
export const muted = () => !!state.language.wordsGame?.muted

// === ОВЕРЛЕЙ ===
export function show() {
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.id = 'games-overlay'
    document.body.appendChild(overlay)
  }
  overlay.style.display = 'block'
  document.body.classList.add('gm-lock')
}
export function hide() {
  stopSpeech()
  keyFn = null
  rerenderFn = null
  menuOpen = false
  if (overlay) { overlay.style.display = 'none'; overlay.innerHTML = '' }
  document.body.classList.remove('gm-lock')
}
export function setHubFn(fn) { hubFn = fn }
export function hub() { hubFn?.() }
export function setGamesMenu(registry) { menu = registry }
export const isMenuOpen = () => menuOpen

// Открытие/закрытие списка — только DOM, без перерисовки экрана
function setMenuOpen(open) {
  menuOpen = open
  const panel = overlay?.querySelector('#gmMenu')
  const btn = overlay?.querySelector('#gmGames')
  if (panel) panel.hidden = !open
  if (btn) {
    btn.classList.toggle('open', open)
    btn.setAttribute('aria-expanded', String(open))
  }
}

function menuHtml() {
  if (!menu) return ''
  return `
    <div class="gm-games-wrap">
      <button class="gm-games-btn ${menuOpen ? 'open' : ''}" id="gmGames" aria-haspopup="true" aria-expanded="${menuOpen}">
        <span class="gm-games-ico">🎮</span> Games <span class="gm-caret">▾</span>
      </button>
      <div class="gm-menu" id="gmMenu" ${menuOpen ? '' : 'hidden'} role="menu">
        <div class="gm-menu-head">Выбери игру · галочка = открывается первой</div>
        ${menu.items.map(g => `
          <div class="gm-menu-row ${menu.current === g.id ? 'current' : ''}" data-pick="${g.id}" role="menuitem" tabindex="0">
            <span class="gm-menu-ico">${g.icon}</span>
            <div class="gm-menu-names">
              <b>${esc(g.title)}</b>
              <i>${esc(g.ru)}</i>
            </div>
            <label class="gm-menu-def" title="Открывать эту игру первой на начальном экране" data-stop="1">
              <input type="checkbox" data-def="${g.id}" ${menu.defaultId === g.id ? 'checked' : ''}>
              <span>дефолт</span>
            </label>
            <button class="gm-menu-play" data-play="${g.id}" title="Играть сразу" data-stop="1">▶</button>
          </div>`).join('')}
        <div class="gm-menu-foot">клик по строке или галочке — экран игры сразу · ▶ — сразу в бой</div>
      </div>
    </div>`
}

function bindMenu(root) {
  const btn = root.querySelector('#gmGames')
  if (!btn) return
  btn.addEventListener('click', e => {
    e.stopPropagation()
    setMenuOpen(!menuOpen)
  })
  root.querySelectorAll('[data-pick]').forEach(row => {
    const pick = () => { setMenuOpen(false); menu?.onPick?.(row.dataset.pick) }
    row.addEventListener('click', e => {
      if (e.target.closest('[data-stop]')) return
      pick()
    })
    row.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } })
  })
  root.querySelectorAll('[data-def]').forEach(cb => cb.addEventListener('change', e => {
    e.stopPropagation()
    if (!e.target.checked) {
      e.target.checked = true
      toastMsg('Одна игра всегда остаётся стартовой — поставь галочку на другой')
      return
    }
    // галочка сразу делает игру активной на начальном экране
    menu?.onDefault?.(cb.dataset.def)
  }))
  root.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation()
    setMenuOpen(false)
    menu?.onPlay?.(b.dataset.play)
  }))
}

document.addEventListener('click', e => {
  if (menuOpen && !e.target.closest?.('.gm-games-wrap')) setMenuOpen(false)
})
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && menuOpen) { setMenuOpen(false); return }
  if (overlay && overlay.style.display !== 'none' && keyFn && !menuOpen) keyFn(e)
})

export function mount(html, bind, keys, rerender) {
  show()
  stopSpeech()
  keyFn = keys || null
  rerenderFn = rerender || null
  overlay.innerHTML = topbar() + html
  overlay.querySelector('#gmHome').addEventListener('click', hide)
  overlay.querySelector('#gmSound').addEventListener('click', () => {
    ensureAudioMeta()
    state.language.wordsGame.muted = !state.language.wordsGame.muted
    saveState()
    stopSpeech()
    rerenderFn?.()
  })
  bindMenu(overlay)
  setMenuOpen(menuOpen)
  bind?.(overlay)
  overlay.scrollTo(0, 0)
}

function topbar() {
  const m = muted()
  return `
    <div class="gm-topbar">
      <div class="gm-topbar-left">
        <button class="gm-home" id="gmHome" title="Пропустить игру и войти в кабинет">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 12 3l9 6.5V20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20Z"/><path d="M9 21.5V12h6v9.5"/></svg>
          Кабинет Светы
        </button>
        ${menuHtml()}
      </div>
      <div class="gm-topbar-right">
        <button class="gm-sound" id="gmSound" aria-pressed="${!m}" title="${m ? 'Включить звук' : 'Выключить звук'}">${m ? '🔇' : '🔊'}</button>
        <button class="gm-chip-btn" disabled>✳️ Общаться</button>
        <button class="gm-chip-btn" disabled>📤 Поделиться</button>
        <span class="gm-avatar">С</span>
      </div>
    </div>`
}

// === ЗВУК ===
export function beep(kind) {
  if (muted()) return
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
    const t = audioCtx.currentTime
    const seq = kind === 'ok' ? [[660, 0, .09], [880, .09, .12]] : kind === 'no' ? [[180, 0, .16]] : kind === 'step' ? [[520, 0, .07], [700, .08, .09]] : [[520, 0, .06]]
    seq.forEach(([f, at, dur]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain()
      o.type = kind === 'no' ? 'sawtooth' : 'sine'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + at)
      g.gain.exponentialRampToValueAtTime(kind === 'no' ? .12 : .18, t + at + .015)
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur)
      o.connect(g).connect(audioCtx.destination)
      o.start(t + at); o.stop(t + at + dur + .02)
    })
  } catch { /* без звука игра продолжается */ }
}
export function stopSpeech() { if ('speechSynthesis' in window) window.speechSynthesis.cancel() }
export function speak(text, btn = null, onend = null) {
  if (muted() || !('speechSynthesis' in window)) { onend?.(); return }
  stopSpeech()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'; u.rate = .92
  const v = window.speechSynthesis.getVoices().find(x => x.lang.startsWith('en'))
  if (v) u.voice = v
  if (btn) btn.classList.add('speaking')
  u.onend = u.onerror = () => { if (btn) btn.classList.remove('speaking'); onend?.() }
  window.speechSynthesis.speak(u)
}
export function pickPhrase() {
  let i = Math.floor(Math.random() * RETRY_PHRASES.length)
  if (i === lastPhrase) i = (i + 1) % RETRY_PHRASES.length
  lastPhrase = i
  return RETRY_PHRASES[i]
}

// === КОРОТКОЕ СООБЩЕНИЕ ===
export function toastMsg(text) {
  if (!toast) {
    toast = document.createElement('div')
    toast.className = 'gm-toast'
    document.body.appendChild(toast)
  }
  toast.textContent = text
  toast.classList.add('show')
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => toast.classList.remove('show'), 4200)
}