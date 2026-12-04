// ============================================================
//  schedule.js — ПЛАН НА СЕГОДНЯ + ПЕРЕНОС ЗАДАЧ
//  Два режима: «Список» и «По времени».
//  Каждая задача привязана к дате, можно переносить на любой день.
//  Навигация по дням: стрелки назад/вперёд, кнопка "сегодня".
// ============================================================

import { state, saveState, dateKey, addDays } from './state.js'
import './schedule.css'

let root = null
let els = {}
// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
// todayKey возвращает сегодняшнюю дату в формате 'YYYY-MM-DD'
const todayKey = () => dateKey(new Date())
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const isToday = (key) => key === todayKey()

// Форматирование даты для заголовка
function formatDateLabel(key) {
  if (isToday(key)) return 'Сегодня'
  const tomorrow = dateKey(addDays(new Date(), 1))
  if (key === tomorrow) return 'Завтра'
  const yesterday = dateKey(addDays(new Date(), -1))
  if (key === yesterday) return 'Вчера'
  const d = new Date(key + 'T12:00:00')
  return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', weekday: 'short' })
}

// Получить задачи на конкретную дату
// Получить задачи на конкретную дату + автозадача Seonik
function getTasksForDate(key) {
    // === ЗАЩИТА: если массива задач нет — создаём ===
  if (!state.schedule.tasks) {
    state.schedule.tasks = []
    saveState()
  }
    const tasks = (state.schedule.tasks || []).filter(t => t.date === key)
  
  // === АВТОЗАДАЧА SEONIK ===
  // Каждый день создаётся автоматически с нужным названием и временем
  const d = new Date(key + 'T12:00:00')
  const dayOfWeek = d.getDay() // 0=вс, 1=пн, ..., 6=сб
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
  
  const seonikTitle = isWeekend ? 'Seonik — 1 час утром' : 'Seonik — 1 час вечером'
  const seonikTime = isWeekend ? '09:00' : '19:00'
  const seonikSlot = isWeekend ? 'day' : 'evening'
  
  // Ищем существующую автозадачу Seonik на этот день
  let seonikTask = tasks.find(t => t.isSeonik && t.date === key)
  
  // Если нет — создаём; если есть, но название не совпадает — обновляем
  if (!seonikTask) {
    seonikTask = {
      id: 'seonik-' + key,
      title: seonikTitle,
      time: seonikTime,
      done: false,
      date: key,
      isSeonik: true,
      slot: seonikSlot
    }
    state.schedule.tasks.push(seonikTask)
    saveState()
  } else if (seonikTask.title !== seonikTitle || seonikTask.time !== seonikTime) {
    seonikTask.title = seonikTitle
    seonikTask.time = seonikTime
    seonikTask.slot = seonikSlot
    saveState()
  }
  
  // Возвращаем все задачи, отсортированные по времени
  return tasks.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
}

// === РЕНДЕР КАРТОЧКИ ===
export function renderSchedule() {
  root = document.getElementById('schedule-container')
  if (!root) return

  const mode = state.schedule.mode || 'time'
  const viewDate = state.schedule.viewDate || todayKey()
  const tasks = getTasksForDate(viewDate).sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  const doneCount = tasks.filter(t => t.done).length

  // Считаем просроченные (невыполненные задачи в прошлом)
  const overdue = (state.schedule.tasks || []).filter(t => !t.done && t.date < todayKey()).length

  root.innerHTML = `
    <section class="sc-card">
      <div class="sc-top">
        <div class="sc-titlewrap">
          <span class="sc-badge">📋</span>
          <div>
            <div class="sc-kicker">05 · План на сегодня</div>
            <h2 class="sc-title">Задачи дня</h2>
          </div>
        </div>
        <div class="sc-mode">
          <button class="sc-mode-btn ${mode === 'list' ? 'active' : ''}" data-mode="list">Список</button>
          <button class="sc-mode-btn ${mode === 'time' ? 'active' : ''}" data-mode="time">По времени</button>
        </div>
      </div>

      <!-- Навигация по дням -->
      <div class="sc-nav">
        <button class="sc-nav-btn" id="scPrev">‹</button>
        <div class="sc-nav-date">
          <span class="sc-nav-label">${formatDateLabel(viewDate)}</span>
          ${!isToday(viewDate) ? `<button class="sc-nav-today" id="scToday">сегодня</button>` : ''}
        </div>
        <button class="sc-nav-btn" id="scNext">›</button>
      </div>

      <div class="sc-progress">
        <i class="sc-bar" style="width: ${tasks.length ? (doneCount / tasks.length * 100) : 0}%"></i>
      </div>
      <div class="sc-sub">
        ${doneCount} из ${tasks.length} выполнено
        ${overdue > 0 ? `<span class="sc-overdue">⚠ ${overdue} просрочено</span>` : ''}
      </div>

      <ul class="sc-list">
        ${tasks.length ? tasks.map(t => `
          <li class="sc-task ${t.done ? 'done' : ''} ${t.isSeonik ? 'seonik' : ''} ${t.date < todayKey() && !t.done ? 'overdue' : ''}" data-id="${t.id}">
            ${mode === 'time' && t.time ? `<span class="sc-time">${esc(t.time)}</span>` : ''}
            <input class="sc-check" type="checkbox" ${t.done ? 'checked' : ''} data-check="${t.id}">
            <span class="sc-title-text">${esc(t.title)}</span>
            <div class="sc-actions">
              ${!t.isSeonik ? `<button class="sc-move" data-move="${t.id}" title="Перенести на другой день">📅</button>` : ''}
              ${!t.isSeonik ? `<button class="sc-del" data-del="${t.id}" title="Удалить">×</button>` : '<span class="sc-seonik-badge">👦</span>'}
            </div>
          </li>
        `).join('') : '<li class="sc-empty">Пока пусто. Добавь первую задачу кнопкой «＋».</li>'}
      </ul>

      <div class="sc-add">
        ${mode === 'time' ? '<input class="sc-input sc-time-input" id="scTime" placeholder="14:00" type="time">' : ''}
        <input class="sc-input sc-title-input" id="scTitle" placeholder="Название задачи…" maxlength="100">
        <button class="sc-btn primary" id="scAdd">＋</button>
      </div>
    </section>

    <!-- Модалка переноса задачи -->
    <div class="sc-modal" id="scMoveModal">
      <div class="sc-modal-card">
        <div class="sc-modal-title">Перенести задачу</div>
        <div class="sc-modal-options">
          <button class="sc-modal-btn" data-move-to="${todayKey()}">Сегодня</button>
          <button class="sc-modal-btn" data-move-to="${dateKey(addDays(new Date(), 1))}">Завтра</button>
          <button class="sc-modal-btn" data-move-to="${dateKey(addDays(new Date(), 2))}">Послезавтра</button>
          <input class="sc-input" id="scMoveDate" type="date" min="${todayKey()}">
        </div>
        <button class="sc-btn" id="scMoveCancel">Отмена</button>
      </div>
    </div>
  `

  els = {
    modeBtns: root.querySelectorAll('[data-mode]'),
    list: root.querySelector('.sc-list'),
    time: root.querySelector('#scTime'),
    title: root.querySelector('#scTitle'),
    add: root.querySelector('#scAdd'),
    prev: root.querySelector('#scPrev'),
    next: root.querySelector('#scNext'),
    today: root.querySelector('#scToday'),
    moveModal: root.querySelector('#scMoveModal'),
    moveCancel: root.querySelector('#scMoveCancel')
  }

  // Переключатель режимов
  els.modeBtns.forEach(b => b.addEventListener('click', () => {
    state.schedule.mode = b.dataset.mode
    saveState()
    renderSchedule()
  }))

  // Навигация по дням
  els.prev.addEventListener('click', () => {
    const d = new Date(viewDate + 'T12:00:00')
    state.schedule.viewDate = dateKey(addDays(d, -1))
    saveState()
    renderSchedule()
  })
  els.next.addEventListener('click', () => {
    const d = new Date(viewDate + 'T12:00:00')
    state.schedule.viewDate = dateKey(addDays(d, 1))
    saveState()
    renderSchedule()
  })
  if (els.today) {
    els.today.addEventListener('click', () => {
      state.schedule.viewDate = todayKey()
      saveState()
      renderSchedule()
    })
  }

  // Добавление задачи
  els.add.addEventListener('click', () => addTask(viewDate))
  els.title.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(viewDate) })
  if (els.time) els.time.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(viewDate) })

  // Делегирование: чекбоксы, удаление, перенос
  els.list.addEventListener('change', e => {
    const c = e.target.closest('[data-check]')
    if (c) toggleTask(c.dataset.check)
  })
  els.list.addEventListener('click', e => {
    const d = e.target.closest('[data-del]')
    if (d) deleteTask(d.dataset.del)
    const m = e.target.closest('[data-move]')
    if (m) openMoveModal(m.dataset.move)
  })

  // Модалка переноса
  els.moveCancel.addEventListener('click', closeMoveModal)
  els.moveModal.addEventListener('click', e => {
    if (e.target.id === 'scMoveModal') closeMoveModal()
  })
  root.querySelectorAll('[data-move-to]').forEach(b => b.addEventListener('click', () => {
    const targetDate = b.dataset.moveTo
    moveTask(targetDate)
  }))
  const dateInput = root.querySelector('#scMoveDate')
  if (dateInput) {
    dateInput.addEventListener('change', () => {
      if (dateInput.value) moveTask(dateInput.value)
    })
  }
}

let currentMoveId = null

function openMoveModal(id) {
  currentMoveId = id
  els.moveModal.classList.add('show')
}

function closeMoveModal() {
  currentMoveId = null
  els.moveModal.classList.remove('show')
}

function moveTask(targetDate) {
  if (!currentMoveId) return
  const t = state.schedule.tasks.find(x => x.id === currentMoveId)
  if (t) {
    t.date = targetDate
    saveState()
    closeMoveModal()
    renderSchedule()
  }
}

function addTask(viewDate) {
  const title = els.title.value.trim()
  if (!title) return

  const task = {
    id: uid(),
    title,
    done: false,
    time: els.time ? els.time.value : '',
    date: viewDate
  }

  state.schedule.tasks.push(task)
  saveState()
  renderSchedule()
  els.title.value = ''
  if (els.time) els.time.value = ''
  els.title.focus()
}

function toggleTask(id) {
  const t = state.schedule.tasks.find(x => x.id === id)
  if (t) {
    t.done = !t.done
    
    // === СИНХРОНИЗАЦИЯ С ТРЕКЕРОМ SEONIK ===
    if (t.isSeonik) {
      if (!state.seonik) state.seonik = { eveningTarget: 60, dayTarget: 60, daySplit: 30, history: {} }
      if (!state.seonik.history) state.seonik.history = {}
      if (!state.seonik.history[t.date]) state.seonik.history[t.date] = { evening: 0, day: 0 }
      
      const slot = t.slot || 'evening'
      if (t.done) {
        state.seonik.history[t.date][slot] += 60  // добавляем час
        console.log(`👦 Seonik из задач: +60 мин (${slot})`)
      } else {
        state.seonik.history[t.date][slot] = Math.max(0, state.seonik.history[t.date][slot] - 60)
        console.log(`👦 Seonik из задач: -60 мин (${slot})`)
      }
    }
    
    saveState()
    renderSchedule()
  }
}

function deleteTask(id) {
  state.schedule.tasks = state.schedule.tasks.filter(t => t.id !== id)
  saveState()
  renderSchedule()
}