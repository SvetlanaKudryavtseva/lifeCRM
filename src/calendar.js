// ============================================================
//  calendar.js — КАЛЕНДАРЬ В ПРАВОМ РЕЛЬСЕ
//  Месяц/неделя, точки по реальным данным: задачи, настроение,
//  время с Сёником, дни цикла. Клик по дню — панель дня.
// ============================================================

import { state, dateKey, addDays } from './state.js'
import { cycleDayFor } from './cycle.js'
import './calendar.css'

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
const DOW = ['ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ', 'ВС']
const DOW_FULL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']

let root = null
let observers = []
let refreshTimer = null
let lastRender = 0
const ui = { cursor: new Date(), selected: dateKey(new Date()), view: 'month' }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const parse = k => new Date(k + 'T12:00:00')
const todayKey = () => dateKey(new Date())
const mondayIndex = d => (d.getDay() + 6) % 7
function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  const day = t.getUTCDay() || 7
  t.setUTCDate(t.getUTCDate() + 4 - day)
  const ys = new Date(Date.UTC(t.getUTCFullYear(), 0, 1))
  return Math.ceil((((t - ys) / 86400000) + 1) / 7)
}

function dayInfo(key) {
  const tasks = (state.schedule?.tasks || []).filter(t => t.date === key)
  const done = tasks.filter(t => t.done).length
  const ds = state.daystart?.days?.[key] || null
  const sn = state.seonik?.history?.[key] || null
  const snMin = sn ? (sn.evening || 0) + (sn.day || 0) : 0
  const cyc = cycleDayFor(key)
  return {
    tasks, done,
    closed: tasks.length > 0 && done === tasks.length,
    partial: done > 0 && done < tasks.length,
    ds, snMin, cyc
  }
}

export function renderCalendar() {
  root = document.getElementById('calendar-container')
  if (!root) return
  lastRender = Date.now()
  const cur = ui.cursor
  const year = cur.getFullYear()
  const month = cur.getMonth()
  const t = todayKey()

  let cells = []
  if (ui.view === 'month') {
    const first = new Date(year, month, 1, 12)
    const start = addDays(first, -mondayIndex(first))
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const weeks = Math.ceil((mondayIndex(first) + daysInMonth) / 7)
    for (let i = 0; i < weeks * 7; i++) cells.push(addDays(start, i))
  } else {
    const sel = parse(ui.selected)
    const start = addDays(sel, -mondayIndex(sel))
    for (let i = 0; i < 7; i++) cells.push(addDays(start, i))
  }

  const closedInMonth = (() => {
    const days = new Date(year, month + 1, 0).getDate()
    let n = 0
    for (let d = 1; d <= days; d++) {
      const k = dateKey(new Date(year, month, d, 12))
      if (dayInfo(k).closed) n++
    }
    return n
  })()

  const rows = []
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7))

  root.innerHTML = `
    <section class="cal-card">
      <div class="cal-head">
        <button class="cal-nav" id="calPrev" aria-label="Предыдущий период">‹</button>
        <div class="cal-title">${ui.view === 'month' ? `${MONTHS[month]} ${year}` : `Неделя ${isoWeek(parse(ui.selected))}`}</div>
        <button class="cal-nav" id="calNext" aria-label="Следующий период">›</button>
      </div>
      <div class="cal-sub">${closedInMonth} ${closedWord(closedInMonth)} закрыто в ${MONTHS_GEN[month]}</div>

      <div class="cal-dow">${DOW.map(d => `<span>${d}</span>`).join('')}<span class="cal-dow-w">W</span></div>

      <div class="cal-grid">
        ${rows.map(row => `
          <div class="cal-row">
            ${row.map(d => cellHtml(d, month, t)).join('')}
            <span class="cal-week">${isoWeek(row[0])}</span>
          </div>`).join('')}
      </div>

      <div class="cal-legend">
        <span><i class="cal-dot tasks"></i>задачи</span>
        <span><i class="cal-dot mood"></i>настроение</span>
        <span><i class="cal-dot seonik"></i>Сёник</span>
        <span><i class="cal-dot cycle"></i>цикл</span>
        <span><i class="cal-ring"></i>день закрыт</span>
      </div>

      <div class="cal-actions">
        <button class="cal-btn" id="calToday">сегодня</button>
        <button class="cal-btn ${ui.view === 'week' ? 'on' : ''}" id="calView">${ui.view === 'month' ? 'Неделя' : 'Месяц'}</button>
      </div>

      ${dayPanelHtml(ui.selected)}
    </section>`

  bind()
  observeSources()
}

function closedWord(n) {
  const h = n % 100, t = n % 10
  if (h > 10 && h < 20) return 'дней'
  if (t === 1) return 'день'
  if (t >= 2 && t <= 4) return 'дня'
  return 'дней'
}

function cellHtml(d, month, t) {
  const key = dateKey(d)
  const info = dayInfo(key)
  const other = ui.view === 'month' && d.getMonth() !== month
  const dots = []
  if (info.tasks.length) dots.push('tasks')
  if (info.ds && (info.ds.energy || info.ds.mood)) dots.push('mood')
  if (info.snMin > 0) dots.push('seonik')
  if (info.cyc?.isPeriod) dots.push('cycle')
  return `
    <button class="cal-cell ${other ? 'other' : ''} ${key === t ? 'today' : ''} ${key === ui.selected ? 'selected' : ''} ${info.closed ? 'closed' : ''} ${info.partial ? 'partial' : ''}"
      data-day="${key}" title="${key}" aria-label="${d.getDate()} ${MONTHS_GEN[d.getMonth()]}">
      <span class="cal-num">${d.getDate()}</span>
      <span class="cal-dots">${dots.slice(0, 4).map(c => `<i class="cal-dot ${c}"></i>`).join('')}</span>
    </button>`
}

function dayPanelHtml(key) {
  const d = parse(key)
  const info = dayInfo(key)
  const note = (info.ds?.note || '').trim()
  return `
    <div class="cal-day">
      <div class="cal-day-head">
        <div class="cal-day-date">${d.getDate()} ${MONTHS_GEN[d.getMonth()]}</div>
        <div class="cal-day-dow">${DOW_FULL[d.getDay()]}</div>
      </div>

      ${info.ds && (info.ds.energy || info.ds.mood) ? `
        <div class="cal-day-chips">
          ${info.ds.energy ? `<span class="cal-chip energy">энергия ${info.ds.energy}/5</span>` : ''}
          ${info.ds.mood ? `<span class="cal-chip mood">настроение ${info.ds.mood}/5</span>` : ''}
        </div>` : '<div class="cal-day-empty">Старт дня не отмечен</div>'}

      ${note ? `<div class="cal-day-note">${esc(note)}</div>` : ''}

      ${info.tasks.length ? `
        <ul class="cal-tasks">
          ${info.tasks.slice(0, 6).map(t => `<li class="${t.done ? 'done' : ''}"><i>${t.done ? '✓' : '○'}</i><span>${esc(t.title)}</span></li>`).join('')}
        </ul>
        ${info.tasks.length > 6 ? `<div class="cal-more">и ещё ${info.tasks.length - 6}</div>` : ''}
        <div class="cal-day-progress">${info.done} из ${info.tasks.length} выполнено</div>
      ` : '<div class="cal-day-empty">Задач на этот день нет</div>'}

      ${info.snMin ? `<div class="cal-day-line">👦 С Сёником: <b>${info.snMin} мин</b></div>` : ''}
      ${info.cyc ? `<div class="cal-day-line">${info.cyc.info.emoji} Цикл: <b>день ${info.cyc.day}</b> · ${info.cyc.info.label.toLowerCase()}${info.cyc.isPeriod ? ' · месячные' : ''}</div>` : ''}

      <div class="cal-day-actions">
        <button class="cal-btn" data-goto="schedule-container">открыть план</button>
        <button class="cal-btn" data-goto="daystart-container">дописать заметку</button>
      </div>
    </div>`
}

function bind() {
  root.querySelector('#calPrev').addEventListener('click', () => {
    if (ui.view === 'month') ui.cursor = new Date(ui.cursor.getFullYear(), ui.cursor.getMonth() - 1, 1, 12)
    else { ui.selected = dateKey(addDays(parse(ui.selected), -7)); ui.cursor = parse(ui.selected) }
    renderCalendar()
  })
  root.querySelector('#calNext').addEventListener('click', () => {
    if (ui.view === 'month') ui.cursor = new Date(ui.cursor.getFullYear(), ui.cursor.getMonth() + 1, 1, 12)
    else { ui.selected = dateKey(addDays(parse(ui.selected), 7)); ui.cursor = parse(ui.selected) }
    renderCalendar()
  })
  root.querySelector('#calToday').addEventListener('click', () => {
    ui.selected = todayKey(); ui.cursor = new Date(); renderCalendar()
  })
  root.querySelector('#calView').addEventListener('click', () => {
    ui.view = ui.view === 'month' ? 'week' : 'month'
    ui.cursor = parse(ui.selected)
    renderCalendar()
  })
  root.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
    ui.selected = b.dataset.day
    ui.cursor = parse(ui.selected)
    renderCalendar()
  }))
  root.querySelectorAll('[data-goto]').forEach(b => b.addEventListener('click', () => {
    document.getElementById(b.dataset.goto)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }))
}

// Календарь обновляется, когда меняются данные в основных модулях
function scheduleRefresh() {
  clearTimeout(refreshTimer)
  const wait = Math.max(400, 2000 - (Date.now() - lastRender))
  refreshTimer = setTimeout(() => renderCalendar(), wait)
}
function observeSources() {
  observers.forEach(o => o.disconnect())
  observers = []
  ;['schedule-container', 'daystart-container', 'cycle-container', 'seonik-container'].forEach(id => {
    const el = document.getElementById(id)
    if (!el) return
    const o = new MutationObserver(scheduleRefresh)
    o.observe(el, { childList: true, subtree: true, characterData: true })
    observers.push(o)
  })
}
window.addEventListener('focus', scheduleRefresh)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleRefresh() })