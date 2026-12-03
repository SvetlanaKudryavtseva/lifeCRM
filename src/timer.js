import { state, saveState } from './state.js'

// === СОСТОЯНИЕ ТАЙМЕРА ===
let timerInterval = null
let timerRemaining = 0  // секунд осталось
let timerTotal = 0      // секунд всего (для прогресса)
let timerPaused = false
let timerRunning = false

// === РЕНДЕР КАРТОЧКИ ТАЙМЕРА ===
export function renderTimer() {
  const container = document.getElementById('timer-container')
  if (!container) return

  // Получаем список категорий из state.habits.list или из focus.categories
  const categories = Object.keys(state.focus.categories)
  const currentCat = state.focus.currentCategory || categories[0]

  container.innerHTML = `
    <div class="focus-card">
      <div class="card-header">
        <div>
          <div class="card-label">02 · Таймер фокуса</div>
          <div class="card-title">Глубокая работа</div>
        </div>
        <div class="card-subtitle" id="focusToday">сегодня: ${state.focus.todayMinutes} мин</div>
      </div>

      <!-- Выбор категории -->
      <div style="margin-bottom: 20px;">
        <select id="focusCategory" class="focus-select">
          ${categories.map(cat => `
            <option value="${cat}" ${cat === currentCat ? 'selected' : ''}>${cat}</option>
          `).join('')}
        </select>
      </div>

      <!-- Круговой таймер -->
      <div class="timer-circle-wrap">
        <svg class="timer-svg" viewBox="0 0 200 200">
          <circle class="timer-bg" cx="100" cy="100" r="90"/>
          <circle class="timer-progress" id="timerProgress" cx="100" cy="100" r="90"
                  stroke-dasharray="565.48" stroke-dashoffset="0"/>
        </svg>
        <div class="timer-content">
          <div class="timer-time" id="timerTime">25:00</div>
          <div class="timer-label" id="timerLabel">МИНУТ ИДЁТ</div>
        </div>
      </div>

      <!-- Кнопки управления -->
      <div class="timer-controls">
        <button class="timer-btn timer-btn-stop" onclick="window.timerStop()" title="Стоп">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="6" width="12" height="12" rx="2"/>
          </svg>
        </button>
        <button class="timer-btn timer-btn-pause" id="pauseBtn" onclick="window.timerTogglePause()" title="Пауза">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <rect x="6" y="5" width="4" height="14" rx="1"/>
            <rect x="14" y="5" width="4" height="14" rx="1"/>
          </svg>
        </button>
        <button class="timer-btn timer-btn-add" onclick="window.timerOpenManual()" title="+ Вручную">
          + Вручную
        </button>
      </div>

      <!-- YouTube lo-fi -->
      <div class="timer-music-link">
        <span id="musicStatus">🎵 Музыка выключена</span>
        <a href="https://www.youtube.com/watch?v=jfKfPfyJRdk" target="_blank" class="yt-link">YouTube ↗</a>
      </div>

      <!-- Быстрый выбор времени -->
      <div style="display: flex; gap: 10px; flex-wrap: wrap; margin-top: 16px; justify-content: center;">
        <button class="btn btn-light btn-small" onclick="window.timerStart(25)">🍅 25 мин</button>
        <button class="btn btn-accent btn-small" onclick="window.timerStart(45)">🎯 45 мин</button>
        <button class="btn btn-small" onclick="window.timerStart(60)">⏳ 60 мин</button>
      </div>

      <!-- Статистика за неделю -->
      <div style="margin-top: 24px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.2);">
        <div class="card-label" style="margin-bottom: 12px;">ВРЕМЯ В ФОКУСЕ · ЭТА НЕДЕЛЯ</div>
        <div class="card-title" style="font-size: 32px; margin-bottom: 14px;" id="focusWeekTotal">
          ${formatMinutes(state.focus.weeklyMinutes)}
        </div>
        <div id="focusCategoriesStats"></div>
      </div>
    </div>

    <!-- Модальное окно "+ Вручную" -->
    <div id="manualModal" class="modal-overlay" onclick="window.timerCloseManual(event)">
      <div class="modal-card" onclick="event.stopPropagation()">
        <div class="card-label" style="margin-bottom: 10px;">Добавить время вручную</div>
        <div class="card-title" style="margin-bottom: 16px;">Сколько минут ты работала?</div>
        <div style="display: flex; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; justify-content: center;">
          <button class="btn btn-small btn-light" onclick="window.timerAddManual(5)">+5 мин</button>
          <button class="btn btn-small btn-light" onclick="window.timerAddManual(10)">+10 мин</button>
          <button class="btn btn-small btn-light" onclick="window.timerAddManual(15)">+15 мин</button>
          <button class="btn btn-small btn-light" onclick="window.timerAddManual(20)">+20 мин</button>
          <button class="btn btn-small btn-light" onclick="window.timerAddManual(30)">+30 мин</button>
        </div>
        <input type="number" id="manualMinutes" placeholder="или введи своё число..." min="1" max="480">
        <div style="display: flex; gap: 10px; margin-top: 14px;">
          <button class="btn" onclick="window.timerAddCustomManual()" style="flex:1;">Добавить</button>
          <button class="btn btn-small" onclick="window.timerCloseManual()" style="background: #D4D9CF; color: #1F3A12;">Отмена</button>
        </div>
      </div>
    </div>
  `

  // Навешиваем обработчики
  document.getElementById('focusCategory').addEventListener('change', (e) => {
    state.focus.currentCategory = e.target.value
    saveState(currentUser?.id)
  })

  // Рендерим статистику
  renderFocusStats()
}

// === УПРАВЛЕНИЕ ТАЙМЕРОМ ===

export function startTimer(mins) {
  stopTimer()
  timerTotal = mins * 60
  timerRemaining = timerTotal
  timerRunning = true
  timerPaused = false
  updateTimerDisplay()
  updatePauseButton()

  timerInterval = setInterval(() => {
    timerRemaining--
    updateTimerDisplay()
    if (timerRemaining <= 0) {
      completeTimer(mins)
    }
  }, 1000)
}

export function togglePause() {
  if (!timerRunning) return
  timerPaused = !timerPaused
  
  const label = document.getElementById('timerLabel')
  
  if (timerPaused) {
    clearInterval(timerInterval)
    if (label) label.innerText = 'ПАУЗА'
  } else {
    timerInterval = setInterval(() => {
      timerRemaining--
      updateTimerDisplay()
      if (timerRemaining <= 0) completeTimer(Math.ceil(timerTotal / 60))
    }, 1000)
    if (label) label.innerText = 'МИНУТ ИДЁТ'
  }
  updatePauseButton()
}

export function stopTimer() {
  clearInterval(timerInterval)
  timerInterval = null
  timerRunning = false
  timerPaused = false
  timerRemaining = 0
  timerTotal = 0
  updateTimerDisplay()
  updatePauseButton()
  const label = document.getElementById('timerLabel')
  if (label) label.innerText = 'МИНУТ ИДЁТ'
}

function completeTimer(mins) {
  stopTimer()
  const cat = state.focus.currentCategory || 'Другое'
  
  if (!state.focus.categories[cat]) {
    state.focus.categories[cat] = { today: 0, week: 0 }
  }
  state.focus.categories[cat].today += mins
  state.focus.categories[cat].week += mins
  state.focus.todayMinutes += mins
  state.focus.weeklyMinutes += mins
  
  saveState(currentUser?.id)
  renderTimer()  // Перерисовываем с обновлёнными данными
  
  alert(`✨ Отлично! +${mins} минут в фокусе (${cat})`)
}

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===

function updateTimerDisplay() {
  const mins = Math.floor(timerRemaining / 60)
  const secs = timerRemaining % 60
  const timeEl = document.getElementById('timerTime')
  const progressEl = document.getElementById('timerProgress')
  
  if (timeEl) {
    timeEl.innerText = `${String(mins).padStart(2,'0')}:${String(secs).padStart(2,'0')}`
  }

  // Круговой прогресс
  const circumference = 2 * Math.PI * 90  // 565.48
  if (progressEl && timerTotal > 0) {
    const progress = timerRemaining / timerTotal
    progressEl.style.strokeDashoffset = circumference * (1 - progress)
  } else if (progressEl) {
    progressEl.style.strokeDashoffset = 0
  }
}

function updatePauseButton() {
  const btn = document.getElementById('pauseBtn')
  if (!btn) return
  
  if (timerPaused) {
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>'
    btn.title = 'Продолжить'
  } else {
    btn.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
    btn.title = 'Пауза'
  }
}

function renderFocusStats() {
  const container = document.getElementById('focusCategoriesStats')
  if (!container) return

  const total = state.focus.weeklyMinutes || 1
  const cats = Object.entries(state.focus.categories || {})
    .filter(([_, v]) => v.week > 0)
    .sort((a, b) => b[1].week - a[1].week)

  if (cats.length === 0) {
    container.innerHTML = '<div style="opacity:0.7; font-size:13px;">На этой неделе пока нет записей. Запусти таймер!</div>'
    return
  }

  const colors = ['#B6D98C', '#C98FD3', '#E8D5B7', '#8FB8C9', '#D4A5A5', '#A5B4D4']
  container.innerHTML = cats.map(([name, val], i) => {
    const pct = Math.round((val.week / total) * 100)
    const mins = val.week
    const color = colors[i % colors.length]
    return `
      <div class="cat-stat-row">
        <div class="cat-stat-name">${name}</div>
        <div class="cat-stat-bar">
          <div class="cat-stat-fill" style="width: ${pct}%; background: ${color};"></div>
        </div>
        <div class="cat-stat-time">${formatMinutes(mins)}</div>
      </div>
    `
  }).join('')
}

export function formatMinutes(m) {
  if (m < 60) return `${m} мин`
  const h = Math.floor(m / 60)
  const min = m % 60
  return min > 0 ? `${h} ч ${min} м` : `${h} ч`
}

// === МОДАЛЬНОЕ ОКНО "+ ВРУЧНУЮ" ===

export function openManualModal() {
  const modal = document.getElementById('manualModal')
  if (modal) modal.classList.add('active')
}

export function closeManualModal(e) {
  if (!e || e.target.id === 'manualModal') {
    const modal = document.getElementById('manualModal')
    if (modal) modal.classList.remove('active')
  }
}

export function addManualTime(mins) {
  const cat = state.focus.currentCategory || 'Другое'
  if (!state.focus.categories[cat]) {
    state.focus.categories[cat] = { today: 0, week: 0 }
  }
  state.focus.categories[cat].today += mins
  state.focus.categories[cat].week += mins
  state.focus.todayMinutes += mins
  state.focus.weeklyMinutes += mins
  
  saveState(currentUser?.id)
  closeManualModal()
  renderTimer()
}

export function addCustomManualTime() {
  const input = document.getElementById('manualMinutes')
  const mins = parseInt(input.value)
  if (mins && mins > 0) {
    addManualTime(mins)
    input.value = ''
  }
}

// === ЭКСПОРТ ДЛЯ ГЛОБАЛЬНОГО ДОСТУПА (для onclick в HTML) ===
let currentUser = null

export function setCurrentUser(user) {
  currentUser = user
}

// Делаем функции доступными из HTML через window
if (typeof window !== 'undefined') {
  window.timerStart = startTimer
  window.timerTogglePause = togglePause
  window.timerStop = stopTimer
  window.timerOpenManual = openManualModal
  window.timerCloseManual = closeManualModal
  window.timerAddManual = addManualTime
  window.timerAddCustomManual = addCustomManualTime
}