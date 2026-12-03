import { state, saveState, defaultState, setCurrentUserId } from './state.js'

// === СОСТОЯНИЕ ТАЙМЕРА ===
let intervalId = null
let totalSeconds = 0
let remainingSeconds = 0
let savedSeconds = 0
let running = false
let paused = false

// === ПРИВОДИМ ДАННЫЕ К СЕКУНДАМ (защита от старого формата) ===
function ensureSeconds() {
  const f = state.focus
  if (!f.categories) f.categories = JSON.parse(JSON.stringify(defaultState.focus.categories))
  if (f.todaySeconds === undefined) {
    f.todaySeconds = (f.todayMinutes || 0) * 60
    f.weeklySeconds = (f.weeklyMinutes || 0) * 60
    delete f.todayMinutes
    delete f.weeklyMinutes
    Object.values(f.categories).forEach(c => {
      c.today = (c.today || 0) * 60
      c.week = (c.week || 0) * 60
    })
  }
  if (!f.currentCategory) f.currentCategory = Object.keys(f.categories)[0]
}

// === ФОРМАТИРОВАНИЕ СО СКЛОНЕНИЯМИ ===
function pluralize(n, one, few, many) {
  const m100 = n % 100
  const m10 = n % 10
  if (m100 >= 11 && m100 <= 14) return many
  if (m10 === 1) return one
  if (m10 >= 2 && m10 <= 4) return few
  return many
}

export function formatTime(totalSeconds) {
  const t = Math.max(0, Math.round(Number(totalSeconds) || 0))
  if (t === 0) return '0 секунд'
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const s = t % 60
  const parts = []
  if (h > 0) parts.push(`${h} ${pluralize(h, 'час', 'часа', 'часов')}`)
  if (m > 0) parts.push(`${m} ${pluralize(m, 'минута', 'минуты', 'минут')}`)
  if (s > 0) parts.push(`${s} ${pluralize(s, 'секунда', 'секунды', 'секунд')}`)
  return parts.join(' ')
}

// === ДОБАВЛЯЕМ ВРЕМЯ В STATE ===
function bankSeconds(delta) {
  if (delta <= 0) return
  ensureSeconds()
  const cat = state.focus.currentCategory || 'Другое'
  if (!state.focus.categories[cat]) state.focus.categories[cat] = { today: 0, week: 0 }
  state.focus.categories[cat].today += delta
  state.focus.categories[cat].week += delta
  state.focus.todaySeconds += delta
  state.focus.weeklySeconds += delta
  saveState()
  updateStatsUI()
}

// Фиксируем прошедшее время без двойного учёта
function bankElapsed() {
  const elapsed = totalSeconds - remainingSeconds
  const delta = elapsed - savedSeconds
  if (delta > 0) {
    bankSeconds(delta)
    savedSeconds = elapsed
    console.log(`💾 Сохранено ${formatTime(delta)} (${state.focus.currentCategory})`)
  }
}

// === СТАТИСТИКА ===
function renderCategories() {
  ensureSeconds()
  const total = state.focus.weeklySeconds || 1
  const cats = Object.entries(state.focus.categories)
    .filter(([, v]) => v.week > 0)
    .sort((a, b) => b[1].week - a[1].week)
  if (cats.length === 0) {
    return '<div style="opacity:.7;font-size:13px;">На этой неделе пока нет записей. Запусти таймер!</div>'
  }
  const colors = ['#B6D98C', '#C98FD3', '#E8D5B7', '#8FB8C9', '#D4A5A5', '#A5B4D4']
  return cats.map(([name, val], i) => {
    const pct = Math.round((val.week / total) * 100)
    return `
      <div class="cat-stat-row">
        <div class="cat-stat-name">${name}</div>
        <div class="cat-stat-bar"><div class="cat-stat-fill" style="width:${pct}%;background:${colors[i % colors.length]}"></div></div>
        <div class="cat-stat-time" style="min-width:120px;text-align:right;white-space:nowrap;font-weight:700;font-size:12px;">${formatTime(val.week)}</div>
      </div>`
  }).join('')
}

function updateStatsUI() {
  ensureSeconds()
  const today = document.getElementById('focusToday')
  const week = document.getElementById('focusWeekTotal')
  const cats = document.getElementById('focusCategoriesStats')
  if (today) today.innerText = `сегодня: ${formatTime(state.focus.todaySeconds)}`
  if (week) week.innerText = formatTime(state.focus.weeklySeconds)
  if (cats) cats.innerHTML = renderCategories()
}

// === ОТОБРАЖЕНИЕ ТАЙМЕРА ===
function updateDisplay() {
  const secs = totalSeconds > 0 ? remainingSeconds : 1500
  const m = Math.floor(secs / 60)
  const s = secs % 60
  const timeEl = document.getElementById('timerTime')
  const ring = document.getElementById('timerProgress')
  if (timeEl) timeEl.innerText = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  if (ring) {
    const c = 2 * Math.PI * 90
    ring.style.strokeDashoffset = totalSeconds > 0 ? c * (1 - remainingSeconds / totalSeconds) : 0
  }
  const label = document.getElementById('timerLabel')
  if (label) label.innerText = paused ? 'ПАУЗА' : 'МИНУТ ИДЁТ'
}

function updatePauseButton() {
  const btn = document.getElementById('pauseBtn')
  if (!btn) return
  btn.innerHTML = paused
    ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
  btn.title = paused ? 'Продолжить' : 'Пауза'
}

// === УПРАВЛЕНИЕ ===
export function startTimer(mins) {
  bankElapsed()
  clearInterval(intervalId)
  totalSeconds = mins * 60
  remainingSeconds = totalSeconds
  savedSeconds = 0
  running = true
  paused = false
  updateDisplay()
  updatePauseButton()
  intervalId = setInterval(tick, 1000)
}

function tick() {
  remainingSeconds--
  updateDisplay()
  if (remainingSeconds <= 0) completeTimer()
}

export function togglePause() {
  if (!running) return
  paused = !paused
  if (paused) {
    clearInterval(intervalId)
    bankElapsed()
  } else {
    intervalId = setInterval(tick, 1000)
  }
  updateDisplay()
  updatePauseButton()
}

export function stopTimer() {
  bankElapsed()
  clearInterval(intervalId)
  intervalId = null
  running = false
  paused = false
  totalSeconds = 0
  remainingSeconds = 0
  savedSeconds = 0
  updateDisplay()
  updatePauseButton()
  updateStatsUI()
}

function completeTimer() {
  bankElapsed()
  clearInterval(intervalId)
  intervalId = null
  const done = totalSeconds
  running = false
  paused = false
  totalSeconds = 0
  remainingSeconds = 0
  savedSeconds = 0
  updateDisplay()
  updatePauseButton()
  updateStatsUI()
  alert(`✨ Отлично! +${formatTime(done)} в фокусе (${state.focus.currentCategory})`)
}

// === ВРУЧНУЮ ===
export function openManualModal() {
  const m = document.getElementById('manualModal')
  if (m) m.classList.add('active')
}
export function closeManualModal(e) {
  if (!e || e.target.id === 'manualModal') {
    const m = document.getElementById('manualModal')
    if (m) m.classList.remove('active')
  }
}
export function addManualTime(mins) {
  bankSeconds(mins * 60)
  closeManualModal()
}
export function addCustomManualTime() {
  const input = document.getElementById('manualMinutes')
  const mins = parseInt(input.value, 10)
  if (mins > 0) {
    addManualTime(mins)
    input.value = ''
  }
}

// === РЕНДЕР КАРТОЧКИ ===
export function renderTimer() {
  ensureSeconds()
  const container = document.getElementById('timer-container')
  if (!container) return
  const categories = Object.keys(state.focus.categories)
  const current = state.focus.currentCategory

  container.innerHTML = `
    <div class="focus-card">
      <div class="card-header">
        <div>
          <div class="card-label">02 · Таймер фокуса</div>
          <div class="card-title">Глубокая работа</div>
        </div>
        <div class="card-subtitle" id="focusToday"></div>
      </div>

      <div style="margin-bottom:20px;">
        <select id="focusCategory" class="focus-select">
          ${categories.map(c => `<option value="${c}" ${c === current ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>

      <div class="timer-circle-wrap">
        <svg class="timer-svg" viewBox="0 0 200 200">
          <circle class="timer-bg" cx="100" cy="100" r="90"/>
          <circle class="timer-progress" id="timerProgress" cx="100" cy="100" r="90" stroke-dasharray="565.48" stroke-dashoffset="0"/>
        </svg>
        <div class="timer-content">
          <div class="timer-time" id="timerTime">25:00</div>
          <div class="timer-label" id="timerLabel">МИНУТ ИДЁТ</div>
        </div>
      </div>

      <div class="timer-controls">
        <button class="timer-btn timer-btn-stop" id="btnStop" title="Стоп">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
        </button>
        <button class="timer-btn timer-btn-pause" id="pauseBtn" title="Пауза"></button>
        <button class="timer-btn timer-btn-add" id="btnManual">+ Вручную</button>
      </div>

      <div class="timer-music-link">
        <span id="musicStatus">🎵 Музыка выключена</span>
        <a href="https://www.youtube.com/watch?v=jfKfPfyJRdk" target="_blank" class="yt-link">YouTube ↗</a>
      </div>

      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;justify-content:center;">
        <button class="btn btn-light btn-small" data-start="25">🍅 25 мин</button>
        <button class="btn btn-accent btn-small" data-start="45">🎯 45 мин</button>
        <button class="btn btn-small" data-start="60">⏳ 60 мин</button>
      </div>

      <div style="margin-top:24px;padding-top:20px;border-top:1px solid rgba(255,255,255,.2);">
        <div class="card-label" style="margin-bottom:12px;">ВРЕМЯ В ФОКУСЕ · ЭТА НЕДЕЛЯ</div>
        <div class="card-title" style="font-size:32px;margin-bottom:14px;" id="focusWeekTotal"></div>
        <div id="focusCategoriesStats"></div>
      </div>
    </div>

    <div id="manualModal" class="modal-overlay">
      <div class="modal-card">
        <div class="card-label" style="margin-bottom:10px;color:#5A6B55;">Добавить время вручную</div>
        <div class="card-title" style="margin-bottom:16px;color:#1F3A12;">Сколько минут ты работала?</div>
        <div style="display:flex;gap:10px;margin-bottom:16px;flex-wrap:wrap;justify-content:center;">
          <button class="btn btn-small btn-light" data-add="5">+5 мин</button>
          <button class="btn btn-small btn-light" data-add="10">+10 мин</button>
          <button class="btn btn-small btn-light" data-add="15">+15 мин</button>
          <button class="btn btn-small btn-light" data-add="20">+20 мин</button>
          <button class="btn btn-small btn-light" data-add="30">+30 мин</button>
        </div>
        <input type="number" id="manualMinutes" placeholder="или введи своё число..." min="1" max="480">
        <div style="display:flex;gap:10px;margin-top:14px;">
          <button class="btn" id="btnCustomAdd" style="flex:1;">Добавить</button>
          <button class="btn btn-small" id="btnCancel" style="background:#D4D9CF;color:#1F3A12;">Отмена</button>
        </div>
      </div>
    </div>
  `

  document.getElementById('focusCategory').addEventListener('change', e => {
    state.focus.currentCategory = e.target.value
    saveState()
  })
  document.getElementById('btnStop').addEventListener('click', stopTimer)
  document.getElementById('pauseBtn').addEventListener('click', togglePause)
  document.getElementById('btnManual').addEventListener('click', openManualModal)
  document.getElementById('btnCancel').addEventListener('click', () => closeManualModal())
  document.getElementById('btnCustomAdd').addEventListener('click', addCustomManualTime)
  document.getElementById('manualModal').addEventListener('click', closeManualModal)
  container.querySelectorAll('[data-start]').forEach(b =>
    b.addEventListener('click', () => startTimer(parseInt(b.dataset.start, 10))))
  container.querySelectorAll('[data-add]').forEach(b =>
    b.addEventListener('click', () => addManualTime(parseInt(b.dataset.add, 10))))

  updateStatsUI()
  updateDisplay()
  updatePauseButton()
}

// Совместимость со старым импортом в main.js
export function setCurrentUser(user) {
  if (user) setCurrentUserId(user.id)
}