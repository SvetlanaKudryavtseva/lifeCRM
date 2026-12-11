// ============================================================
//  timer.js — ТАЙМЕР ФОКУСА
//  Градиентная карточка «Глубокая работа»: кольцо, круглые
//  кнопки стоп/пауза, «+ Вручную», пресеты 25/45/60,
//  недельная статистика словами и вклад игр по английскому.
//  Категория «Английский язык» пополняется и вручную, и
//  автоматически из WORD SPRINT / PHRASAL PAIRS.
// ============================================================

import { state, saveState, dateKey } from './state.js'
import * as music from './music.js'
import './timer.css'

export const ENGLISH_CATEGORY = 'Английский язык'
const LEGACY_ENGLISH = ['Английский 20 мин', 'Английский', 'English']
const BAR_HUES = ['#B6D98C', '#E4A8E8', '#8FD4E8', '#F2C75C', '#F09A6E', '#9FE8C4', '#FF8FA3', '#C4B5FD']
const PRESETS = [
  { mins: 25, emoji: '🍏', cls: 'lime' },
  { mins: 45, emoji: '🎯', cls: 'lilac' },
  { mins: 60, emoji: '⏳', cls: 'deep' }
]

let intervalId = null
let totalSeconds = 25 * 60
let remainingSeconds = 25 * 60
let savedSeconds = 0
let running = false
let paused = false
let sessionEndTime = null
let pauseTimestamp = null
let saveTimer = null
let doneTimer = null
let els = {}

const pad = n => String(n).padStart(2, '0')
const mmss = s => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`
function plural(n, one, few, many) {
  const h = Math.abs(n) % 100
  const t = h % 10
  if (h > 10 && h < 20) return many
  if (t === 1) return one
  if (t >= 2 && t <= 4) return few
  return many
}
// «3 часа 41 минута 40 секунд» — как в макете
function fmtWords(sec) {
  sec = Math.max(0, Math.round(sec))
  if (!sec) return '0 секунд'
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  const parts = []
  if (h) parts.push(`${h} ${plural(h, 'час', 'часа', 'часов')}`)
  if (m) parts.push(`${m} ${plural(m, 'минута', 'минуты', 'минут')}`)
  if (s) parts.push(`${s} ${plural(s, 'секунда', 'секунды', 'секунд')}`)
  return parts.join(' ')
}
function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  const week = Math.ceil((((t - yearStart) / 86400000) + 1) / 7)
  return `${t.getUTCFullYear()}-W${pad(week)}`
}

// === СТРУКТУРА, МИГРАЦИЯ, СМЕНА ДНЯ И НЕДЕЛИ ===
export function ensureFocus() {
  if (!state.focus) state.focus = {}
  const f = state.focus
  let changed = false
  if (!f.categories) {
    f.categories = {
      [ENGLISH_CATEGORY]: { today: 0, week: 0 },
      'Python / PyQt6': { today: 0, week: 0 },
      'Отчёт для приюта': { today: 0, week: 0 },
      'Чтение (право)': { today: 0, week: 0 },
      'Вязание': { today: 0, week: 0 },
      'Seonik': { today: 0, week: 0 },
      'Другое': { today: 0, week: 0 }
    }
    changed = true
  }
  if (!f.categories[ENGLISH_CATEGORY]) { f.categories[ENGLISH_CATEGORY] = { today: 0, week: 0 }; changed = true }
  if (!f.englishMerged) {
    LEGACY_ENGLISH.forEach(name => {
      const legacy = f.categories[name]
      if (!legacy) return
      f.categories[ENGLISH_CATEGORY].today += legacy.today || 0
      f.categories[ENGLISH_CATEGORY].week += legacy.week || 0
      delete f.categories[name]
      if (f.currentCategory === name) f.currentCategory = ENGLISH_CATEGORY
    })
    f.englishMerged = true
    changed = true
  }
  if (!f.currentCategory || !f.categories[f.currentCategory]) { f.currentCategory = ENGLISH_CATEGORY; changed = true }
  if (typeof f.todaySeconds !== 'number') { f.todaySeconds = 0; changed = true }
  if (typeof f.weeklySeconds !== 'number') { f.weeklySeconds = 0; changed = true }
  if (!f.englishGames) { f.englishGames = { words: { today: 0, total: 0 }, phrasal: { today: 0, total: 0 }, sessions: 0, lastAt: null }; changed = true }
  if (!f.englishGames.words) { f.englishGames.words = { today: 0, total: 0 }; changed = true }
  if (!f.englishGames.phrasal) { f.englishGames.phrasal = { today: 0, total: 0 }; changed = true }

  const today = dateKey(new Date())
  const wk = weekKey()
  if (!f.dayKey) { f.dayKey = today; changed = true }
  if (!f.weekKey) { f.weekKey = wk; changed = true }
  if (f.dayKey !== today) {
    Object.values(f.categories).forEach(c => { c.today = 0 })
    f.todaySeconds = 0
    f.englishGames.words.today = 0
    f.englishGames.phrasal.today = 0
    f.dayKey = today
    changed = true
  }
  if (f.weekKey !== wk) {
    Object.values(f.categories).forEach(c => { c.week = 0 })
    f.weeklySeconds = 0
    f.weekKey = wk
    changed = true
  }
  if (changed) saveState()
  return f
}

function scheduleSave() {
  if (saveTimer) return
  saveTimer = setTimeout(() => { saveTimer = null; saveState() }, 15000)
}
export function flushFocus() {
  if (saveTimer) { clearTimeout(saveTimer); saveTimer = null }
  saveState()
}

// === ЕДИНАЯ ТОЧКА ПОПОЛНЕНИЯ ФОКУСА ===
// source: null — сессия таймера или ручной ввод; 'words' | 'phrasal' — игра
export function addFocusSeconds(seconds, source = null) {
  seconds = Math.max(0, Math.round(seconds))
  if (!seconds) return 0
  const f = ensureFocus()
  const cat = source ? ENGLISH_CATEGORY : (f.currentCategory || ENGLISH_CATEGORY)
  if (!f.categories[cat]) f.categories[cat] = { today: 0, week: 0 }
  f.categories[cat].today += seconds
  f.categories[cat].week += seconds
  f.todaySeconds += seconds
  f.weeklySeconds += seconds

  if (source && f.englishGames[source]) {
    f.englishGames[source].today += seconds
    f.englishGames[source].total += seconds
    f.englishGames.lastAt = Date.now()
  }

  if (!source && cat === 'Seonik') {
    if (!state.seonik) state.seonik = { eveningTarget: 60, dayTarget: 60, daySplit: 30, history: {} }
    if (!state.seonik.history) state.seonik.history = {}
    const key = dateKey(new Date())
    if (!state.seonik.history[key]) state.seonik.history[key] = { evening: 0, day: 0 }
    const slot = new Date().getHours() >= 17 ? 'evening' : 'day'
    state.seonik.history[key][slot] += Math.round(seconds / 60)
  }

  scheduleSave()
  refreshFocusStats()
  return seconds
}

function bankElapsed() {
  if (!running) return
  const elapsed = totalSeconds - remainingSeconds
  const delta = elapsed - savedSeconds
  if (delta > 0) {
    savedSeconds = elapsed
    addFocusSeconds(delta, null)
  }
}

// === ИКОНКИ КРУГЛЫХ КНОПОК ===
const ICON_STOP = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="3" width="10" height="10" rx="1.5" fill="#16280F"/></svg>'
const ICON_PAUSE = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="3.5" y="2.5" width="3.4" height="11" rx="1.2" fill="#16280F"/><rect x="9.1" y="2.5" width="3.4" height="11" rx="1.2" fill="#16280F"/></svg>'
const ICON_PLAY = '<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.6 13 8l-9 5.4Z" fill="#16280F"/></svg>'

// === РЕНДЕР КАРТОЧКИ ===
export function renderTimer() {
  const root = document.getElementById('timer-container')
  if (!root) return
  ensureFocus()
  const f = state.focus

  root.innerHTML = `
    <section class="tf-card">
      <div class="tf-top">
        <div class="tf-heads">
          <div class="tf-kicker">02 · Таймер фокуса</div>
          <h2 class="tf-title">Глубокая работа</h2>
        </div>
        <div class="tf-today" id="tfToday">сегодня: 0 секунд</div>
      </div>

      <select class="tf-select" id="focusCategory" aria-label="Категория фокуса">
        ${Object.keys(f.categories).map(c => `<option value="${c}" ${c === f.currentCategory ? 'selected' : ''}>${c}</option>`).join('')}
      </select>

      <div class="tf-ringwrap">
        <svg class="tf-ring" viewBox="0 0 220 220" aria-hidden="true">
          <circle class="tf-ring-bg" cx="110" cy="110" r="96"></circle>
          <circle class="tf-ring-fg" id="tfRing" cx="110" cy="110" r="96"
            stroke-dasharray="${2 * Math.PI * 96}" stroke-dashoffset="0"></circle>
        </svg>
        <div class="tf-ringtext">
          <div class="tf-time" id="tfTime">25:00</div>
          <div class="tf-timelabel" id="tfLabel">минут идёт</div>
        </div>
      </div>

      <div class="tf-controls">
        <button class="tf-round" id="tfStop" title="Остановить и записать время" aria-label="Остановить">${ICON_STOP}</button>
        <button class="tf-round" id="tfPause" title="Начать сессию 25 минут" aria-label="Начать">${ICON_PLAY}</button>
        <button class="tf-manual" id="tfManualBtn" aria-expanded="false">+ Вручную</button>
      </div>

      <div class="tf-presets">
        ${PRESETS.map(p => `<button class="tf-preset ${p.cls}" data-mins="${p.mins}"><span class="tf-preset-emoji">${p.emoji}</span>${p.mins} мин</button>`).join('')}
      </div>

      <div class="tf-manualpanel" id="tfManualPanel" hidden>
        <div class="tf-manual-head">Добавить время в категорию «<b id="tfManualCat">${f.currentCategory}</b>»</div>
        <div class="tf-manual-quick">
          ${[5, 10, 15, 25, 45].map(m => `<button class="tf-chip" data-add="${m}">+${m} мин</button>`).join('')}
        </div>
        <div class="tf-manual-row">
          <input class="tf-input" id="tfManualInput" type="number" min="1" max="600" step="1" placeholder="свои минуты" aria-label="Минуты вручную">
          <button class="tf-addbtn" id="tfManualAdd">Добавить</button>
        </div>
      </div>

      <div class="tf-done" id="tfDone" hidden></div>

      <div class="tf-divider"></div>
      <div class="tf-stats" id="tfStats"></div>
      <div class="tf-games" id="tfGames"></div>
    </section>`

  els = {
    today: root.querySelector('#tfToday'),
    select: root.querySelector('#focusCategory'),
    ring: root.querySelector('#tfRing'),
    time: root.querySelector('#tfTime'),
    label: root.querySelector('#tfLabel'),
    pause: root.querySelector('#tfPause'),
    stop: root.querySelector('#tfStop'),
    manualBtn: root.querySelector('#tfManualBtn'),
    manualPanel: root.querySelector('#tfManualPanel'),
    manualCat: root.querySelector('#tfManualCat'),
    manualInput: root.querySelector('#tfManualInput'),
    done: root.querySelector('#tfDone'),
    stats: root.querySelector('#tfStats'),
    games: root.querySelector('#tfGames'),
    presets: [...root.querySelectorAll('[data-mins]')]
  }

  els.select.addEventListener('change', () => {
    state.focus.currentCategory = els.select.value
    if (els.manualCat) els.manualCat.textContent = els.select.value
    saveState()
    refreshFocusStats()
  })
  els.presets.forEach(b => b.addEventListener('click', () => startTimer(+b.dataset.mins)))
  els.pause.addEventListener('click', () => { if (!running) startTimer(totalSeconds / 60 || 25); else togglePause() })
  els.stop.addEventListener('click', stopTimer)

  els.manualBtn.addEventListener('click', () => {
    const open = els.manualPanel.hidden
    els.manualPanel.hidden = !open
    els.manualBtn.classList.toggle('active', open)
    els.manualBtn.setAttribute('aria-expanded', String(open))
    if (open) els.manualInput.focus()
  })
  root.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => addManual(+b.dataset.add)))
  root.querySelector('#tfManualAdd').addEventListener('click', () => addManual(Number(els.manualInput.value)))
  els.manualInput.addEventListener('keydown', e => { if (e.key === 'Enter') addManual(Number(els.manualInput.value)) })

  updateDisplay()
  updateButtons()
  refreshFocusStats()
}

function addManual(mins) {
  mins = Math.round(Number(mins) || 0)
  if (mins < 1) {
    els.manualInput.classList.add('bad')
    setTimeout(() => els.manualInput?.classList.remove('bad'), 600)
    showDone('Укажи хотя бы одну минуту')
    return
  }
  mins = Math.min(600, mins)
  const cat = state.focus.currentCategory
  addFocusSeconds(mins * 60, null)
  flushFocus()
  if (els.manualInput) els.manualInput.value = ''
  showDone(`Добавлено ${fmtWords(mins * 60)} в «${cat}»`)
}

// === СТАТИСТИКА ===
export function refreshFocusStats() {
  const root = document.getElementById('timer-container')
  if (!root) return
  const f = ensureFocus()
  const today = root.querySelector('#tfToday')
  const stats = root.querySelector('#tfStats')
  const games = root.querySelector('#tfGames')
  const select = root.querySelector('#focusCategory')
  const manualCat = root.querySelector('#tfManualCat')

  if (today) today.textContent = `сегодня: ${fmtWords(f.todaySeconds)}`
  if (manualCat) manualCat.textContent = f.currentCategory
  if (select && !select.matches(':focus')) {
    const keys = Object.keys(f.categories)
    if (keys.length !== select.options.length || keys.some((k, i) => select.options[i]?.value !== k)) {
      select.innerHTML = keys.map(c => `<option value="${c}">${c}</option>`).join('')
    }
    select.value = f.currentCategory
  }

  if (stats) {
    const rows = Object.entries(f.categories)
      .map(([name, v], i) => ({
        name,
        week: v.week || 0,
        hue: name === ENGLISH_CATEGORY ? BAR_HUES[1] : BAR_HUES[i % BAR_HUES.length]
      }))
      .filter(r => r.week > 0 || r.name === ENGLISH_CATEGORY || r.name === f.currentCategory)
      .sort((a, b) => b.week - a.week)
    const max = Math.max(60, ...rows.map(r => r.week))
    stats.innerHTML = `
      <div class="tf-stats-kicker">Время в фокусе · эта неделя</div>
      <div class="tf-weektotal">${fmtWords(f.weeklySeconds)}</div>
      ${rows.length ? `
        <ul class="tf-bars">
          ${rows.map(r => `
            <li class="tf-bar ${r.name === ENGLISH_CATEGORY ? 'english' : ''}">
              <span class="tf-bar-name">${r.name}${r.name === ENGLISH_CATEGORY ? '<i class="tf-bar-tag">+ игры</i>' : ''}</span>
              <span class="tf-bar-track"><i style="width:${Math.max(r.week ? 2 : 0, Math.round((r.week / max) * 100))}%;background:${r.hue}"></i></span>
              <span class="tf-bar-val">${fmtWords(r.week)}</span>
            </li>`).join('')}
        </ul>` : '<div class="tf-empty">Пока пусто — запусти сессию или сыграй в игру по английскому.</div>'}`
  }

  if (games) {
    const g = f.englishGames
    const totalToday = (g.words.today || 0) + (g.phrasal.today || 0)
    const totalAll = (g.words.total || 0) + (g.phrasal.total || 0)
    games.innerHTML = `
      <div class="tf-games-head">
        <span class="tf-games-title">🎮 Из игр по английскому</span>
        <span class="tf-games-sum">сегодня ${fmtWords(totalToday)} · всего ${fmtWords(totalAll)}</span>
      </div>
      <div class="tf-games-rows">
        <div class="tf-games-row">
          <span class="tf-games-ico">⚡</span>
          <span class="tf-games-name">WORD SPRINT</span>
          <span class="tf-games-val">${fmtWords(g.words.today || 0)}</span>
          <span class="tf-games-all">всего ${fmtWords(g.words.total || 0)}</span>
        </div>
        <div class="tf-games-row">
          <span class="tf-games-ico">🤝</span>
          <span class="tf-games-name">PHRASAL PAIRS</span>
          <span class="tf-games-val">${fmtWords(g.phrasal.today || 0)}</span>
          <span class="tf-games-all">всего ${fmtWords(g.phrasal.total || 0)}</span>
        </div>
      </div>
      <div class="tf-games-note">Время боя считается само и попадает в «${ENGLISH_CATEGORY}». Начальный экран и разбор ошибок не считаются.</div>`
  }

  if (els.presets) {
    els.presets.forEach(b => b.classList.toggle('active', running && +b.dataset.mins * 60 === totalSeconds))
  }
}

// === ОТОБРАЖЕНИЕ ===
function updateDisplay() {
  if (!els.time || !els.time.isConnected) return
  const shown = running ? remainingSeconds : totalSeconds
  els.time.textContent = mmss(shown)
  els.label.textContent = paused ? 'на паузе' : 'минут идёт'
  const frac = running ? Math.max(0, Math.min(1, remainingSeconds / (totalSeconds || 1))) : 1
  els.ring.style.strokeDashoffset = String(2 * Math.PI * 96 * (1 - frac))
  els.ring.classList.toggle('paused', paused)
}
function updateButtons() {
  if (!els.pause || !els.pause.isConnected) return
  const showPause = running && !paused
  els.pause.innerHTML = showPause ? ICON_PAUSE : ICON_PLAY
  els.pause.title = showPause ? 'Пауза' : (running ? 'Продолжить' : `Начать сессию ${Math.round(totalSeconds / 60)} минут`)
  els.pause.setAttribute('aria-label', showPause ? 'Пауза' : 'Начать')
  els.stop.classList.toggle('idle', !running)
}
function showDone(text) {
  if (!els.done || !els.done.isConnected) return
  els.done.textContent = text
  els.done.hidden = false
  clearTimeout(doneTimer)
  doneTimer = setTimeout(() => { if (els.done?.isConnected) els.done.hidden = true }, 7000)
}

// === УПРАВЛЕНИЕ ===
export function startTimer(mins) {
  ensureFocus()
  bankElapsed()
  clearInterval(intervalId)
  totalSeconds = Math.max(1, Math.round(mins)) * 60
  remainingSeconds = totalSeconds
  savedSeconds = 0
  running = true
  paused = false
  sessionEndTime = Date.now() + totalSeconds * 1000
  pauseTimestamp = null
  updateDisplay()
  updateButtons()
  refreshFocusStats()
  intervalId = setInterval(tick, 1000)
  music.musicSetTimerActive?.(true)
  music.musicStart?.()
}

function tick() {
  if (!sessionEndTime) return
  remainingSeconds = Math.max(0, Math.round((sessionEndTime - Date.now()) / 1000))
  updateDisplay()
  if (remainingSeconds <= 0) completeTimer()
}

export function togglePause() {
  if (!running) return
  paused = !paused
  if (paused) {
    clearInterval(intervalId)
    bankElapsed()
    pauseTimestamp = Date.now()
    music.musicPause?.()
  } else {
    if (pauseTimestamp && sessionEndTime) sessionEndTime += Date.now() - pauseTimestamp
    pauseTimestamp = null
    intervalId = setInterval(tick, 1000)
    music.musicResume?.()
  }
  updateDisplay()
  updateButtons()
}

export function stopTimer() {
  bankElapsed()
  clearInterval(intervalId)
  intervalId = null
  const earned = savedSeconds
  const cat = state.focus.currentCategory
  running = false
  paused = false
  totalSeconds = 25 * 60
  remainingSeconds = totalSeconds
  savedSeconds = 0
  sessionEndTime = null
  pauseTimestamp = null
  updateDisplay()
  updateButtons()
  flushFocus()
  refreshFocusStats()
  music.musicSetTimerActive?.(false)
  music.musicStop?.()
  showDone(earned ? `Записано ${fmtWords(earned)} в «${cat}»` : 'Таймер сброшен на 25:00')
}

function completeTimer() {
  bankElapsed()
  clearInterval(intervalId)
  intervalId = null
  const done = totalSeconds
  const cat = state.focus.currentCategory
  running = false
  paused = false
  totalSeconds = 25 * 60
  remainingSeconds = totalSeconds
  savedSeconds = 0
  sessionEndTime = null
  pauseTimestamp = null
  updateDisplay()
  updateButtons()
  flushFocus()
  refreshFocusStats()
  music.musicSetTimerActive?.(false)
  music.musicStop?.()
  showDone(`✨ Сессия закрыта: +${fmtWords(done)} в «${cat}»`)
}

// Запуск из других разделов (Seonik и т.п.)
export function startTimerAs(category, mins) {
  ensureFocus()
  if (!state.focus.categories[category]) state.focus.categories[category] = { today: 0, week: 0 }
  state.focus.currentCategory = category
  const sel = document.getElementById('focusCategory')
  if (sel) {
    if (![...sel.options].some(o => o.value === category)) {
      sel.innerHTML = Object.keys(state.focus.categories).map(c => `<option value="${c}">${c}</option>`).join('')
    }
    sel.value = category
  }
  saveState()
  startTimer(mins)
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && running && !paused) bankElapsed()
})
window.addEventListener('pagehide', () => { if (running) bankElapsed(); flushFocus() })