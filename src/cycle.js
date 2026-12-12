// ============================================================
//  cycle.js — ЖЕНСКИЙ ЦИКЛ: дата начала, длина цикла и месячных,
//  день и фаза, окно фертильности, прогноз, симптомы и советы.
//  Это личный трекер самочувствия, не медицинская консультация.
// ============================================================

import { state, saveState, dateKey, addDays } from './state.js'
import './cycle.css'

const PHASES = {
  menstrual: {
    label: 'Менструальная', emoji: '🌑', cls: 'menstrual',
    short: 'тело просит тепла и покоя',
    tips: [
      ['🛌', 'Сон в приоритете: ляг на 30–40 минут раньше, вечерний ритуал чтения оставь как есть.'],
      ['🚶‍♀️', 'Нагрузка мягкая: прогулка, растяжка, тёплый душ вместо силовой тренировки.'],
      ['🍲', 'Тёплая еда, белок и железо: гречка, чечевица, зелень; вода рядом весь день.'],
      ['📋', 'В кабинете — задачи по шаблонам: отчёт для приюта, разбор почты, мелкие правки.'],
      ['🧶', 'Вязание и тишина вечером работают лучше, чем новые начинания.']
    ]
  },
  follicular: {
    label: 'Фолликулярная', emoji: '🌱', cls: 'follicular',
    short: 'энергия растёт — время начинаний',
    tips: [
      ['🚀', 'Лучшие дни для сложного: Python/PyQt6, документы по двум дипломам, новые модули lifeCRM.'],
      ['🏋️‍♀️', 'Тело хорошо отвечает на силовые и интервалы — можно добавить нагрузку.'],
      ['🗓', 'Планируй просмотры и звонки в академии: голова соображает быстро.'],
      ['📚', 'Учи новое: слова и фразовые глаголы заходят легче, рекорды в играх обычно тут.'],
      ['🥗', 'Лёгкий белок и свежие овощи поддерживают ровную энергию без провалов.']
    ]
  },
  ovulation: {
    label: 'Овуляторная', emoji: '🌕', cls: 'ovulation',
    short: 'пик общения и уверенности',
    tips: [
      ['🗣', 'Переговоры, встречи, презентации — говори с тренерами и деканатами именно сейчас.'],
      ['🤝', 'Хороший день для волонтёрских смен и командных дел в приюте.'],
      ['💧', 'Температура тела чуть выше: пей воду чаще, не перегревайся на тренировке.'],
      ['📸', 'Съёмка видео для просмотров и обновление портфолио сына идут легко.'],
      ['🌡', 'Возможны тянущие ощущения сбоку — это нормально, но сильную боль не терпи.']
    ]
  },
  luteal: {
    label: 'Лютеиновая', emoji: '🌘', cls: 'luteal',
    short: 'энергия плавно снижается — береги себя',
    tips: [
      ['🧹', 'Рутина и завершение дел: разбор бумаг, порядок в проектах, дошивание начатого.'],
      ['😴', 'Сон и еда по режиму; меньше кофеина после обеда — тревожность растёт.'],
      ['🍫', 'Магний и сложные углеводы: орехи, какао, цельные крупы вместо сладких качелей.'],
      ['🧘‍♀️', 'ПМС — не повод ругать себя. Снижай планку: микропривычки вместо подвигов.'],
      ['📝', 'Записывай настроение в «Старт дня» — через два цикла увидишь свою закономерность.']
    ]
  }
}

let root = null
let snack = null
let snackTimer = null
const ui = { advanced: false, undo: null }

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const parse = k => new Date(k + 'T12:00:00')
const diff = (a, b) => Math.round((parse(a) - parse(b)) / 86400000)
const todayKey = () => dateKey(new Date())
const fmtDate = k => parse(k).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })

function ensure() {
  if (!state.cycle) state.cycle = {}
  const c = state.cycle
  if (typeof c.cycleLength !== 'number') c.cycleLength = 28
  if (typeof c.periodLength !== 'number') c.periodLength = 5
  if (typeof c.lutealLength !== 'number') c.lutealLength = 14
  if (!Array.isArray(c.history)) c.history = []
  if (!c.symptoms) c.symptoms = {}
  if (c.lastStart && !c.history.includes(c.lastStart)) c.history.push(c.lastStart)
  c.history.sort()
  return c
}

// Фазa для любой даты — используется и календарём
export function cycleDayFor(key) {
  const c = state.cycle
  if (!c?.lastStart) return null
  const cycleLen = Math.max(21, Math.min(40, c.cycleLength || 28))
  const periodLen = Math.max(2, Math.min(10, c.periodLength || 5))
  const luteal = Math.max(10, Math.min(16, c.lutealLength || 14))
  const ovulationDay = Math.max(periodLen + 2, cycleLen - luteal)
  const offset = diff(key, c.lastStart)
  if (offset < 0) return null
  const day = (offset % cycleLen) + 1
  const cycleIndex = Math.floor(offset / cycleLen)
  const nextStart = dateKey(addDays(parse(c.lastStart), cycleLen * (cycleIndex + 1)))
  let phase = 'luteal'
  if (day <= periodLen) phase = 'menstrual'
  else if (day < ovulationDay - 1) phase = 'follicular'
  else if (day <= ovulationDay + 1) phase = 'ovulation'
  return {
    day, phase, cycleLen, periodLen, ovulationDay, cycleIndex, nextStart,
    isPeriod: day <= periodLen,
    fertile: day >= ovulationDay - 5 && day <= ovulationDay + 1,
    daysUntilNext: diff(nextStart, key),
    info: PHASES[phase]
  }
}

export function daysUntilNext() {
  const c = state.cycle
  if (!c?.lastStart) return null
  const info = cycleDayFor(todayKey())
  if (!info) return null
  return diff(dateKey(addDays(parse(c.lastStart), c.cycleLength)), todayKey())
}

function showSnack(text, actionLabel, action) {
  if (!snack) { snack = document.createElement('div'); snack.className = 'cy-snack'; document.body.appendChild(snack) }
  snack.innerHTML = `<span>${esc(text)}</span>${actionLabel ? `<button id="cySnackAct">${esc(actionLabel)}</button>` : ''}`
  snack.classList.add('show')
  const b = snack.querySelector('#cySnackAct')
  if (b) b.addEventListener('click', () => { action?.(); snack.classList.remove('show') })
  clearTimeout(snackTimer)
  snackTimer = setTimeout(() => snack.classList.remove('show'), 6000)
}

export function renderCycle() {
  root = document.getElementById('cycle-container')
  if (!root) return
  const c = ensure()
  const t = todayKey()
  const info = cycleDayFor(t)
  const sym = c.symptoms[t] || { flow: '', pain: 0, note: '' }

  root.innerHTML = `
    <section class="cy-card">
      <div class="cy-top">
        <div class="cy-titlewrap">
          <span class="cy-badge">🌙</span>
          <div>
            <div class="cy-kicker">09 · Здоровье</div>
            <h2 class="cy-title">Женский цикл</h2>
          </div>
        </div>
        <button class="cy-btn" id="cyToday">🩸 Начались сегодня</button>
      </div>
      <div class="cy-sub">трекер самочувствия и подсказки по фазам — не медицинская консультация</div>

      ${info ? currentHtml(info, c) : emptyHtml(c)}

      <div class="cy-settings">
        <div class="cy-field">
          <label class="cy-lab" for="cyStart">Начало последних месячных</label>
          <input class="cy-input" id="cyStart" type="date" max="${t}" value="${c.lastStart || ''}">
        </div>
        <div class="cy-field">
          <label class="cy-lab" for="cyLen">Длина цикла, дней</label>
          <input class="cy-input" id="cyLen" type="number" min="21" max="40" value="${c.cycleLength}">
        </div>
        <div class="cy-field">
          <label class="cy-lab" for="cyPeriod">Месячные, дней</label>
          <input class="cy-input" id="cyPeriod" type="number" min="2" max="10" value="${c.periodLength}">
        </div>
        <button class="cy-btn ghost" id="cyAdv" aria-expanded="${ui.advanced}">${ui.advanced ? 'скрыть тонкую настройку' : 'тонкая настройка'}</button>
        ${ui.advanced ? `
          <div class="cy-field">
            <label class="cy-lab" for="cyLuteal">Лютеиновая фаза, дней</label>
            <input class="cy-input" id="cyLuteal" type="number" min="10" max="16" value="${c.lutealLength}">
          </div>` : ''}
      </div>

      ${info ? symptomsHtml(sym) : ''}
      ${historyHtml(c)}

      <div class="cy-note">Если цикл нерегулярный, боль сильная или кровотечение обильное — это повод к врачу, а не к терпению.</div>
    </section>`

  bind(c, info)
}

function emptyHtml(c) {
  return `
    <div class="cy-empty">
      <div class="cy-empty-emoji">🌸</div>
      <h3 class="cy-empty-title">Отметь первый день — и всё посчитается само</h3>
      <p class="cy-empty-text">Укажи дату начала последних месячных ниже или нажми «Начались сегодня». Дальше кабинет покажет день цикла, фазу, окно фертильности и прогноз на три месяца вперёд.</p>
    </div>`
}

function currentHtml(info, c) {
  const p = info.info
  const segs = [
    { cls: 'menstrual', w: info.periodLen },
    { cls: 'follicular', w: Math.max(0, info.ovulationDay - 1 - info.periodLen) },
    { cls: 'ovulation', w: 3 },
    { cls: 'luteal', w: Math.max(0, info.cycleLen - (info.ovulationDay + 1)) }
  ]
  const total = segs.reduce((a, s) => a + s.w, 0) || info.cycleLen
  const next = dateKey(addDays(parse(c.lastStart), c.cycleLength))
  const until = diff(next, todayKey())
  const predictions = [1, 2, 3].map(i => dateKey(addDays(parse(next), c.cycleLength * (i - 1))))
  const fertileFrom = dateKey(addDays(parse(c.lastStart), info.ovulationDay - 5))
  const fertileTo = dateKey(addDays(parse(c.lastStart), info.ovulationDay + 1))

  return `
    <div class="cy-now ${p.cls}">
      <div class="cy-now-head">
        <div class="cy-daybadge"><span class="cy-daynum">${info.day}</span><span class="cy-daylab">день цикла</span></div>
        <div class="cy-now-main">
          <div class="cy-phase">${p.emoji} ${p.label} фаза</div>
          <div class="cy-phase-short">${p.short}</div>
          <div class="cy-now-meta">
            <span class="cy-chip">${until > 0 ? `следующие через ${until} дн · ${fmtDate(next)}` : until === 0 ? 'ожидаются сегодня' : `задержка ${Math.abs(until)} дн`}</span>
            ${info.isPeriod ? '<span class="cy-chip period">идут месячные</span>' : ''}
            ${info.fertile ? '<span class="cy-chip fertile">окно фертильности</span>' : ''}
          </div>
        </div>
      </div>

      <div class="cy-track" role="img" aria-label="Полоса цикла, день ${info.day} из ${info.cycleLen}">
        ${segs.map(s => `<i class="cy-seg ${s.cls}" style="flex:${s.w}"></i>`).join('')}
        <span class="cy-marker" style="left:${Math.min(100, ((info.day - 0.5) / total) * 100)}%"></span>
      </div>
      <div class="cy-track-legend">
        <span><i class="cy-dot menstrual"></i>месячные</span>
        <span><i class="cy-dot follicular"></i>фолликулярная</span>
        <span><i class="cy-dot ovulation"></i>овуляция</span>
        <span><i class="cy-dot luteal"></i>лютеиновая</span>
      </div>
      <div class="cy-fertile">Окно фертильности этого цикла: <b>${fmtDate(fertileFrom)} — ${fmtDate(fertileTo)}</b></div>
    </div>

    <div class="cy-tips ${p.cls}">
      <div class="cy-tips-head">Советы на эту фазу</div>
      <ul class="cy-tips-list">
        ${p.tips.map(([ico, text]) => `<li><span class="cy-tip-ico">${ico}</span><span>${esc(text)}</span></li>`).join('')}
      </ul>
    </div>

    <div class="cy-forecast">
      <div class="cy-forecast-title">Прогноз на три цикла</div>
      <div class="cy-forecast-row">
        ${predictions.map((k, i) => `<span class="cy-forecast-item"><b>${fmtDate(k)}</b><i>цикл ${i + 1}</i></span>`).join('')}
      </div>
    </div>`
}

function symptomsHtml(sym) {
  const flows = [['none', 'нет'], ['light', 'скудные'], ['medium', 'средние'], ['heavy', 'обильные']]
  return `
    <div class="cy-sym">
      <div class="cy-sym-title">Самочувствие сегодня</div>
      <div class="cy-sym-row">
        <span class="cy-sym-lab">Выделения</span>
        <div class="cy-chips">
          ${flows.map(([k, l]) => `<button class="cy-chipbtn ${sym.flow === k ? 'on' : ''}" data-flow="${k}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="cy-sym-row">
        <span class="cy-sym-lab">Боль</span>
        <div class="cy-chips">
          ${[0, 1, 2, 3].map(n => `<button class="cy-chipbtn ${Number(sym.pain) === n ? 'on' : ''}" data-pain="${n}">${['нет', 'слабая', 'средняя', 'сильная'][n]}</button>`).join('')}
        </div>
      </div>
      <input class="cy-input cy-sym-note" id="cySymNote" placeholder="заметка: сон, отёки, настроение, что помогло…" maxlength="200" value="${esc(sym.note || '')}">
    </div>`
}

function historyHtml(c) {
  if (!c.history.length) return ''
  const rows = [...c.history].reverse().slice(0, 6).map((k, i, arr) => {
    const prev = arr[i + 1]
    const len = prev ? diff(k, prev) : null
    return { k, len }
  })
  const avg = rows.filter(r => r.len).reduce((a, r, _i, a2) => a + r.len / a2.length, 0)
  return `
    <div class="cy-history">
      <div class="cy-history-head">
        <span>История начал</span>
        ${avg ? `<span class="cy-history-avg">средний цикл ≈ ${Math.round(avg)} дн</span>` : ''}
      </div>
      <ul class="cy-history-list">
        ${rows.map(r => `
          <li class="cy-history-item">
            <span class="cy-history-date">${fmtDate(r.k)}</span>
            <span class="cy-history-len">${r.len ? `${r.len} дн цикл` : 'первая запись'}</span>
            <button class="cy-history-del" data-delstart="${r.k}" title="Удалить запись">×</button>
          </li>`).join('')}
      </ul>
    </div>`
}

function bind(c, info) {
  root.querySelector('#cyToday').addEventListener('click', () => setStart(todayKey()))

  const start = root.querySelector('#cyStart')
  start.addEventListener('change', () => { if (start.value) setStart(start.value) })

  const len = root.querySelector('#cyLen')
  len.addEventListener('change', () => {
    c.cycleLength = Math.max(21, Math.min(40, Number(len.value) || 28))
    saveState(); renderCycle()
  })
  const per = root.querySelector('#cyPeriod')
  per.addEventListener('change', () => {
    c.periodLength = Math.max(2, Math.min(10, Number(per.value) || 5))
    saveState(); renderCycle()
  })
  root.querySelector('#cyAdv').addEventListener('click', () => { ui.advanced = !ui.advanced; renderCycle() })
  const lut = root.querySelector('#cyLuteal')
  if (lut) lut.addEventListener('change', () => {
    c.lutealLength = Math.max(10, Math.min(16, Number(lut.value) || 14))
    saveState(); renderCycle()
  })

  if (info) {
    const t = todayKey()
    const sym = () => (c.symptoms[t] ||= { flow: '', pain: 0, note: '' })
    root.querySelectorAll('[data-flow]').forEach(b => b.addEventListener('click', () => {
      const s = sym()
      s.flow = s.flow === b.dataset.flow ? '' : b.dataset.flow
      saveState(); renderCycle()
    }))
    root.querySelectorAll('[data-pain]').forEach(b => b.addEventListener('click', () => {
      sym().pain = +b.dataset.pain
      saveState(); renderCycle()
    }))
    const note = root.querySelector('#cySymNote')
    let timer = null
    note.addEventListener('input', () => {
      sym().note = note.value
      clearTimeout(timer)
      timer = setTimeout(saveState, 600)
    })
  }

  root.querySelectorAll('[data-delstart]').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.delstart
    const idx = c.history.indexOf(k)
    if (idx < 0) return
    const wasLast = c.lastStart === k
    c.history.splice(idx, 1)
    c.lastStart = c.history.length ? c.history[c.history.length - 1] : null
    saveState(); renderCycle()
    showSnack('Запись удалена', 'вернуть', () => {
      c.history.splice(Math.min(idx, c.history.length), 0, k)
      c.history.sort()
      if (wasLast) c.lastStart = k
      saveState(); renderCycle()
    })
  }))
}

function setStart(key) {
  const c = ensure()
  if (key > todayKey()) { showSnack('Дата из будущего — выбери прошедший день'); return }
  c.lastStart = key
  if (!c.history.includes(key)) c.history.push(key)
  c.history.sort()
  c.lastStart = c.history[c.history.length - 1]
  saveState()
  renderCycle()
  showSnack(`Отмечено начало: ${fmtDate(c.lastStart)} 🌸`)
}