// ============================================================
//  schedule.js — ПЛАН НА СЕГОДНЯ
//  Два режима: «Список» (просто задачи) и «По времени» (с часами).
//  Переключатель сохраняет выбор, задачи синхронизируются через state.
// ============================================================

import { state, saveState } from './state.js'

let root = null
let els = {}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2)
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// === РЕНДЕР КАРТОЧКИ ===
export function renderSchedule() {
  root = document.getElementById('schedule-container')
  if (!root) return

  const mode = state.schedule.mode || 'time'
  const tasks = state.schedule.tasks || []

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

      <div class="sc-progress">
        <i class="sc-bar" style="width: ${tasks.length ? (tasks.filter(t => t.done).length / tasks.length * 100) : 0}%"></i>
      </div>
      <div class="sc-sub">${tasks.filter(t => t.done).length} из ${tasks.length} выполнено</div>

      <ul class="sc-list">
        ${tasks.length ? tasks.map(t => `
          <li class="sc-task ${t.done ? 'done' : ''}" data-id="${t.id}">
            ${mode === 'time' && t.time ? `<span class="sc-time">${esc(t.time)}</span>` : ''}
            <input class="sc-check" type="checkbox" ${t.done ? 'checked' : ''} data-check="${t.id}">
            <span class="sc-title-text">${esc(t.title)}</span>
            <button class="sc-del" data-del="${t.id}" title="Удалить">×</button>
          </li>
        `).join('') : '<li class="sc-empty">Пока пусто. Добавь первую задачу кнопкой «＋».</li>'}
      </ul>

      <div class="sc-add">
        ${mode === 'time' ? '<input class="sc-input sc-time-input" id="scTime" placeholder="14:00" type="time">' : ''}
        <input class="sc-input sc-title-input" id="scTitle" placeholder="Название задачи…" maxlength="100">
        <button class="sc-btn primary" id="scAdd">＋</button>
      </div>
    </section>
  `

  els = {
    modeBtns: root.querySelectorAll('[data-mode]'),
    list: root.querySelector('.sc-list'),
    time: root.querySelector('#scTime'),
    title: root.querySelector('#scTitle'),
    add: root.querySelector('#scAdd')
  }

  // Переключатель режимов
  els.modeBtns.forEach(b => b.addEventListener('click', () => {
    state.schedule.mode = b.dataset.mode
    saveState()
    renderSchedule()
  }))

  // Добавление задачи
  els.add.addEventListener('click', addTask)
  els.title.addEventListener('keydown', e => { if (e.key === 'Enter') addTask() })
  if (els.time) els.time.addEventListener('keydown', e => { if (e.key === 'Enter') addTask() })

  // Делегирование: чекбоксы и удаление
  els.list.addEventListener('change', e => {
    const c = e.target.closest('[data-check]')
    if (c) toggleTask(c.dataset.check)
  })
  els.list.addEventListener('click', e => {
    const d = e.target.closest('[data-del]')
    if (d) deleteTask(d.dataset.del)
  })
}

function addTask() {
  const title = els.title.value.trim()
  if (!title) return

  const task = {
    id: uid(),
    title,
    done: false,
    time: els.time ? els.time.value : ''
  }

  state.schedule.tasks.push(task)
  state.schedule.tasks.sort((a, b) => (a.time || '').localeCompare(b.time || ''))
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
    saveState()
    renderSchedule()
  }
}

function deleteTask(id) {
  state.schedule.tasks = state.schedule.tasks.filter(t => t.id !== id)
  saveState()
  renderSchedule()
}