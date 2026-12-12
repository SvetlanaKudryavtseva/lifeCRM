// ============================================================
//  daystart.js — СТАРТ ДНЯ: энергия и настроение 1–5
//  + поле «Подумай, почему ты так себя чувствуешь? Что произошло?»
//  Ответы хранятся по дням, карточка сворачивается в строку.
// ============================================================

import { state, saveState, dateKey } from './state.js'
import './daystart.css'

const ENERGY = ['без сил', 'вяло', 'ровно', 'бодро', 'полна сил']
const MOOD = ['грустно', 'тяжело', 'нейтрально', 'хорошо', 'отлично']
const PROMPTS = [
  'Что забрало силы?',
  'Что порадовало?',
  'Что хочу изменить завтра?',
  'За что благодарна себе?'
]

let root = null
let saveTimer = null
let snack = null
let snackTimer = null
const ui = { expanded: false, undo: null }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const today = () => dateKey(new Date())

function ensure() {
  if (!state.daystart) state.daystart = { days: {} }
  if (!state.daystart.days) state.daystart.days = {}
  return state.daystart
}
function entry(create = false) {
  const d = ensure()
  const k = today()
  if (!d.days[k] && create) d.days[k] = { energy: 0, mood: 0, note: '', at: Date.now() }
  return d.days[k] || null
}

function showSnack(text, actionLabel, action) {
  if (!snack) { snack = document.createElement('div'); snack.className = 'ds-snack'; document.body.appendChild(snack) }
  snack.innerHTML = `<span>${esc(text)}</span>${actionLabel ? `<button id="dsSnackAct">${esc(actionLabel)}</button>` : ''}`
  snack.classList.add('show')
  const b = snack.querySelector('#dsSnackAct')
  if (b) b.addEventListener('click', () => { action?.(); snack.classList.remove('show') })
  clearTimeout(snackTimer)
  snackTimer = setTimeout(() => snack.classList.remove('show'), 6000)
}

export function renderDayStart() {
  root = document.getElementById('daystart-container')
  if (!root) return
  ensure()
  const e = entry()
  const answered = e && e.energy && e.mood
  if (!answered) ui.expanded = true

  root.innerHTML = answered && !ui.expanded ? compactHtml(e) : fullHtml(e)
  bind(answered && !ui.expanded)
}

function compactHtml(e) {
  const note = (e.note || '').trim()
  return `
    <section class="ds-strip">
      <span class="ds-strip-ico">🌤</span>
      <div class="ds-strip-main">
        <div class="ds-strip-title">Старт дня записан</div>
        <div class="ds-strip-meta">
          <span class="ds-pill energy">энергия ${e.energy}/5 · ${ENERGY[e.energy - 1]}</span>
          <span class="ds-pill mood">настроение ${e.mood}/5 · ${MOOD[e.mood - 1]}</span>
        </div>
        ${note ? `<div class="ds-strip-note">${esc(note)}</div>` : '<div class="ds-strip-note empty">заметки о самочувствии пока нет</div>'}
      </div>
      <div class="ds-strip-actions">
        <button class="ds-btn" id="dsEdit">изменить</button>
        <button class="ds-btn ghost" id="dsClear">очистить</button>
      </div>
    </section>`
}

function fullHtml(e) {
  const energy = e?.energy || 0
  const mood = e?.mood || 0
  const note = e?.note || ''
  return `
    <section class="ds-card">
      <div class="ds-top">
        <div class="ds-titlewrap">
          <span class="ds-badge">🌤</span>
          <div>
            <div class="ds-kicker">01 · Старт дня</div>
            <h2 class="ds-title">Как ты сегодня?</h2>
          </div>
        </div>
        <span class="ds-hint">отметь шкалы и нажми «Готово» — карточка свернётся</span>
      </div>

      <div class="ds-scales">
        <div class="ds-scale">
          <div class="ds-scale-head"><span class="ds-scale-name">Энергия</span><span class="ds-scale-val" id="dsEnergyVal">${energy ? ENERGY[energy - 1] : '—'}</span></div>
          <div class="ds-row" role="group" aria-label="Энергия от 1 до 5">
            ${[1, 2, 3, 4, 5].map(n => `<button class="ds-num energy ${energy === n ? 'on' : ''}" data-energy="${n}" aria-pressed="${energy === n}">${n}</button>`).join('')}
          </div>
          <div class="ds-scale-ends"><span>без сил</span><span>полна сил</span></div>
        </div>

        <div class="ds-scale">
          <div class="ds-scale-head"><span class="ds-scale-name">Настроение</span><span class="ds-scale-val" id="dsMoodVal">${mood ? MOOD[mood - 1] : '—'}</span></div>
          <div class="ds-row" role="group" aria-label="Настроение от 1 до 5">
            ${[1, 2, 3, 4, 5].map(n => `<button class="ds-num mood ${mood === n ? 'on' : ''}" data-mood="${n}" aria-pressed="${mood === n}">${n}</button>`).join('')}
          </div>
          <div class="ds-scale-ends"><span>грустно</span><span>отлично</span></div>
        </div>
      </div>

      <div class="ds-reflect">
        <h3 class="ds-reflect-title">Подумай, почему ты так себя чувствуешь? Что произошло?</h3>
        <p class="ds-reflect-sub">Пара строк для себя — без оценок и без «надо». Это видно только тебе.</p>
        <div class="ds-prompts">
          ${PROMPTS.map(p => `<button class="ds-prompt" data-prompt="${esc(p)}">${esc(p)}</button>`).join('')}
        </div>
        <textarea class="ds-textarea" id="dsNote" maxlength="2000" placeholder="Например: недосып после тренировки сына, зато закрыла отчёт для приюта — и стало легче…">${esc(note)}</textarea>
        <div class="ds-reflect-foot">
          <span class="ds-savechip" id="dsSaveChip">${note ? '✓ сохранено' : 'пиши — сохраню само'}</span>
          <span class="ds-count" id="dsCount">${note.length} / 2000</span>
        </div>
      </div>

      <div class="ds-actions">
        <button class="ds-btn primary" id="dsDone">Готово</button>
        ${e ? '<button class="ds-btn ghost" id="dsClear">очистить день</button>' : ''}
      </div>
    </section>`
}

function bind(compact) {
  if (compact) {
    root.querySelector('#dsEdit').addEventListener('click', () => { ui.expanded = true; renderDayStart() })
    root.querySelector('#dsClear').addEventListener('click', clearDay)
    return
  }

  root.querySelectorAll('[data-energy]').forEach(b => b.addEventListener('click', () => {
    const e = entry(true)
    e.energy = +b.dataset.energy
    e.at = Date.now()
    saveState()
    renderDayStart()
  }))
  root.querySelectorAll('[data-mood]').forEach(b => b.addEventListener('click', () => {
    const e = entry(true)
    e.mood = +b.dataset.mood
    e.at = Date.now()
    saveState()
    renderDayStart()
  }))

  const note = root.querySelector('#dsNote')
  const chip = root.querySelector('#dsSaveChip')
  const count = root.querySelector('#dsCount')
  note.addEventListener('input', () => {
    const e = entry(true)
    e.note = note.value
    e.at = Date.now()
    count.textContent = `${note.value.length} / 2000`
    chip.textContent = '… печатаю'
    chip.classList.add('busy')
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveState()
      chip.textContent = '✓ сохранено'
      chip.classList.remove('busy')
    }, 600)
  })

  root.querySelectorAll('[data-prompt]').forEach(b => b.addEventListener('click', () => {
    const line = b.dataset.prompt + ' '
    note.value = note.value ? note.value.replace(/\s*$/, '\n') + line : line
    note.dispatchEvent(new Event('input'))
    note.focus()
    note.setSelectionRange(note.value.length, note.value.length)
  }))

  root.querySelector('#dsDone').addEventListener('click', () => {
    const e = entry()
    if (!e?.energy || !e?.mood) { showSnack('Отметь энергию и настроение — обе шкалы'); return }
    clearTimeout(saveTimer)
    saveState()
    ui.expanded = false
    renderDayStart()
    showSnack('Старт дня записан 🌿')
  })
  const clear = root.querySelector('#dsClear')
  if (clear) clear.addEventListener('click', clearDay)
}

function clearDay() {
  const d = ensure()
  const k = today()
  const removed = d.days[k]
  if (!removed) return
  delete d.days[k]
  saveState()
  ui.expanded = true
  renderDayStart()
  showSnack('Запись дня очищена', 'вернуть', () => {
    d.days[k] = removed
    saveState()
    ui.expanded = false
    renderDayStart()
  })
}