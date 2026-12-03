// ============================================================
//  habits.js — ПРИВЫЧКИ: тумблеры, серии, трекер за месяц
//  Возможности: создание/редактирование/удаление с отменой,
//  поиск, фильтры, сортировка, перетаскивание, массовые действия,
//  сохранённые виды, панель деталей и месячная тепловая карта.
//  Все изменения применяются мгновенно (оптимистично) и улетают
//  в облако через saveState() с задержкой.
// ============================================================

import { state, saveState, dateKey, addDays } from './state.js'
import './habits.css'

// === ЛОКАЛЬНОЕ СОСТОЯНИЕ ИНТЕРФЕЙСА (не_syncится в облако) ===
const ui = {
  query: '',
  filter: 'all',        // all | todo | done | streak | archive
  sort: 'manual',       // manual | name | streak | month
  viewId: 'v-all',
  selectionMode: false,
  selection: new Set(),
  drawerId: null,
  monthOffset: 0,
  saveViewOpen: false,
  sound: localStorage.getItem('hb_sound') !== '0',
  dragId: null
}
try {
  const saved = JSON.parse(localStorage.getItem('hb_ui') || '{}')
  if (saved.filter) ui.filter = saved.filter
  if (saved.sort) ui.sort = saved.sort
  if (saved.viewId) ui.viewId = saved.viewId
} catch {}
function persistUi() {
  localStorage.setItem('hb_ui', JSON.stringify({ filter: ui.filter, sort: ui.sort, viewId: ui.viewId }))
  localStorage.setItem('hb_sound', ui.sound ? '1' : '0')
}

// === ССЫЛКИ НА DOM ===
let root = null
let els = {}
let toastTimer = null
let undoSnapshot = null

// === ДАТЫ И СЕРИИ ===
const todayKey = () => dateKey(new Date())
function isDone(id, key = todayKey()) {
  return !!(state.habits.history[key] && state.habits.history[key][id])
}
function setDone(id, key, done) {
  if (!state.habits.history[key]) state.habits.history[key] = {}
  if (done) state.habits.history[key][id] = 1
  else delete state.habits.history[key][id]
}
// Текущая серия: считаем назад от сегодня; если сегодня ещё не сделано — от вчера
function streakOf(id) {
  let d = new Date()
  if (!isDone(id, dateKey(d))) d = addDays(d, -1)
  let n = 0
  while (isDone(id, dateKey(d))) { n++; d = addDays(d, -1) }
  return n
}
function bestStreakOf(id) {
  const keys = Object.keys(state.habits.history).sort()
  let best = 0, run = 0, prev = null
  keys.forEach(k => {
    if (!state.habits.history[k][id]) { run = 0; prev = null; return }
    const cur = new Date(k + 'T12:00:00')
    run = prev && dateKey(addDays(prev, 1)) === k ? run + 1 : 1
    prev = cur
    if (run > best) best = run
  })
  return best
}
function monthCountOf(id, y, m) {
  let n = 0
  Object.entries(state.habits.history).forEach(([k, v]) => {
    const [yy, mm] = k.split('-').map(Number)
    if (yy === y && mm === m + 1 && v[id]) n++
  })
  return n
}
function totalCountOf(id) {
  return Object.values(state.habits.history).reduce((s, v) => s + (v[id] ? 1 : 0), 0)
}
function pluralDays(n) {
  const m100 = n % 100, m10 = n % 10
  if (m100 >= 11 && m100 <= 14) return 'дней'
  if (m10 === 1) return 'день'
  if (m10 >= 2 && m10 <= 4) return 'дня'
  return 'дней'
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

// === ЗВУКОВОЙ ОТКЛИК (синтез, без файлов) ===
let actx = null
function blip(freqs, dur = .12) {
  if (!ui.sound) return
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    if (!Ctx) return
    actx = actx || new Ctx()
    if (actx.state === 'suspended') actx.resume().catch(() => {})
    freqs.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain()
      o.type = 'sine'; o.frequency.value = f
      const t = actx.currentTime + i * .07
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(.14, t + .015)
      g.gain.exponentialRampToValueAtTime(.001, t + dur)
      o.connect(g); g.connect(actx.destination)
      o.start(t); o.stop(t + dur + .05)
    })
  } catch {}
}

// === КОНФЕТТИ ПРИ ПОЛНОМ ДНЕ ===
function celebrate() {
  if (!root) return
  const colors = ['#B6D98C', '#C98FD3', '#E8B84B', '#8FB8C9', '#E8927C']
  for (let i = 0; i < 26; i++) {
    const s = document.createElement('span')
    s.className = 'hb-confetti'
    s.style.left = (8 + Math.random() * 84) + '%'
    s.style.background = colors[i % colors.length]
    s.style.animationDelay = (Math.random() * .25) + 's'
    s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px')
    s.style.setProperty('--rot', (Math.random() * 540 - 270) + 'deg')
    root.appendChild(s)
    setTimeout(() => s.remove(), 1600)
  }
}

// === ВЫБОРКА: поиск + фильтр + сортировка ===
function visibleItems() {
  const now = new Date()
  let list = state.habits.items.filter(it => ui.filter === 'archive' ? it.archived : !it.archived)
  if (ui.query.trim()) {
    const q = ui.query.trim().toLowerCase()
    list = list.filter(it => it.name.toLowerCase().includes(q) || it.emoji.includes(q))
  }
  if (ui.filter === 'todo') list = list.filter(it => !isDone(it.id))
  if (ui.filter === 'done') list = list.filter(it => isDone(it.id))
  if (ui.filter === 'streak') list = list.filter(it => streakOf(it.id) >= 3)
  if (ui.sort === 'name') list = [...list].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  if (ui.sort === 'streak') list = [...list].sort((a, b) => streakOf(b.id) - streakOf(a.id))
  if (ui.sort === 'month') list = [...list].sort((a, b) => monthCountOf(b.id, now.getFullYear(), now.getMonth()) - monthCountOf(a.id, now.getFullYear(), now.getMonth()))
  return list
}

// === ТОСТ С ОТМЕНОЙ ===
function toast(msg, undoFn) {
  const t = els.toast
  if (!t) return
  clearTimeout(toastTimer)
  undoSnapshot = undoFn || null
  t.innerHTML = `<span>${esc(msg)}</span>` + (undoFn ? '<button class="hb-toast-undo">Отменить</button>' : '')
  t.classList.add('show')
  const u = t.querySelector('.hb-toast-undo')
  if (u) u.addEventListener('click', () => { undoSnapshot && undoSnapshot(); undoSnapshot = null; t.classList.remove('show'); refresh() })
  toastTimer = setTimeout(() => { t.classList.remove('show'); undoSnapshot = null }, 6000)
}

// === ДЕЙСТВИЯ ===
function toggleHabit(id, key = todayKey()) {
  const done = !isDone(id, key)
  setDone(id, key, done)
  if (key === todayKey()) {
    if (done) {
      blip([660, 880])
      const active = state.habits.items.filter(i => !i.archived)
      if (active.length && active.every(i => isDone(i.id))) { blip([523, 659, 784, 1046], .2); celebrate() }
    } else blip([330])
  } else blip(done ? [660] : [330])
  saveState()
  refresh()
  if (ui.drawerId === id) fillDrawer(id)
  if (els.monthWrap && els.monthWrap.classList.contains('open')) renderMonth()
}
function deleteItems(ids) {
  const snapItems = ids.map(id => ({ index: state.habits.items.findIndex(i => i.id === id), item: state.habits.items.find(i => i.id === id) })).filter(x => x.item)
  const snapHist = []
  Object.entries(state.habits.history).forEach(([k, v]) => ids.forEach(id => { if (v[id]) snapHist.push([k, id]) }))
  state.habits.items = state.habits.items.filter(i => !ids.includes(i.id))
  Object.values(state.habits.history).forEach(v => ids.forEach(id => delete v[id]))
  ids.forEach(id => ui.selection.delete(id))
  saveState(); refresh()
  toast(`Удалено: ${ids.length}`, () => {
    snapItems.sort((a, b) => a.index - b.index).forEach(x => state.habits.items.splice(Math.min(x.index, state.habits.items.length), 0, x.item))
    snapHist.forEach(([k, id]) => setDone(id, k, true))
    saveState()
  })
}
function archiveItems(ids, flag) {
  const before = ids.map(id => state.habits.items.find(i => i.id === id)?.archived)
  ids.forEach(id => { const it = state.habits.items.find(i => i.id === id); if (it) it.archived = flag })
  ids.forEach(id => ui.selection.delete(id))
  saveState(); refresh()
  toast(flag ? `В архив: ${ids.length}` : `Из архива: ${ids.length}`, () => {
    ids.forEach((id, i) => { const it = state.habits.items.find(x => x.id === id); if (it) it.archived = before[i] })
    saveState()
  })
}
function bulkDone(ids, done) {
  ids.forEach(id => setDone(id, todayKey(), done))
  blip(done ? [660, 880] : [330])
  saveState(); refresh()
  toast(done ? `Отмечено сегодня: ${ids.length}` : `Снято сегодня: ${ids.length}`)
}
function moveItem(id, dir) {
  const arr = state.habits.items
  const i = arr.findIndex(x => x.id === id)
  const j = i + dir
  if (i < 0 || j < 0 || j >= arr.length) return
  ;[arr[i], arr[j]] = [arr[j], arr[i]]
  saveState(); refresh()
  if (ui.drawerId === id) fillDrawer(id)
}
function reorder(dragId, targetId, before) {
  const arr = state.habits.items
  const from = arr.findIndex(x => x.id === dragId)
  if (from < 0) return
  const [moved] = arr.splice(from, 1)
  let to = arr.findIndex(x => x.id === targetId)
  if (to < 0) { arr.splice(from, 0, moved); return }
  if (!before) to++
  arr.splice(to, 0, moved)
  saveState(); refresh()
}

// === СОХРАНЁННЫЕ ВИДЫ ===
function applyView(id) {
  const v = state.habits.views.find(x => x.id === id)
  if (!v) return
  ui.viewId = id; ui.filter = v.filter; ui.sort = v.sort; ui.query = v.query || ''
  if (els.search) els.search.value = ui.query
  persistUi(); refresh()
}
function saveCurrentView(name) {
  const id = 'v-' + Date.now()
  state.habits.views.push({ id, name, filter: ui.filter, sort: ui.sort, query: ui.query })
  ui.viewId = id
  saveState(); persistUi(); refresh()
  toast(`Вид «${name}» сохранён`)
}
function deleteCurrentView() {
  const v = state.habits.views.find(x => x.id === ui.viewId)
  if (!v || v.id.startsWith('v-all') || v.id === 'v-todo' || v.id === 'v-streak') return
  state.habits.views = state.habits.views.filter(x => x.id !== v.id)
  ui.viewId = 'v-all'
  applyView('v-all')
  saveState()
  toast(`Вид «${v.name}» удалён`)
}

// === РЕНДЕР СПИСКА ===
function rowHtml(it) {
  const done = isDone(it.id)
  const st = streakOf(it.id)
  const dots = []
  for (let d = 6; d >= 0; d--) {
    const k = dateKey(addDays(new Date(), -d))
    dots.push(`<i class="hb-dot ${isDone(it.id, k) ? 'on' : ''} ${d === 0 ? 'today' : ''}" style="--c:${it.color}"></i>`)
  }
  const draggable = ui.sort === 'manual' && !ui.selectionMode
  return `
    <li class="hb-row ${done ? 'done' : ''} ${ui.selection.has(it.id) ? 'sel' : ''}" data-id="${it.id}" draggable="${draggable}" style="--c:${it.color}">
      ${ui.selectionMode ? `<input type="checkbox" class="hb-check" data-id="${it.id}" ${ui.selection.has(it.id) ? 'checked' : ''} aria-label="Выбрать ${esc(it.name)}">` : '<span class="hb-grip" title="Перетащи, чтобы изменить порядок">⠿</span>'}
      <span class="hb-emoji">${it.emoji}</span>
      <span class="hb-main">
        <span class="hb-name">${esc(it.name)}</span>
        <span class="hb-sub">${st >= 1 ? `🔥 ${st} ${pluralDays(st)} подряд` : 'пока без серии'} <span class="hb-dots">${dots.join('')}</span></span>
      </span>
      <button class="hb-switch ${done ? 'on' : ''}" role="switch" aria-checked="${done}" data-toggle="${it.id}" title="${done ? 'Снять отметку' : 'Отметить сегодня'}"><i></i></button>
      <button class="hb-kebab" data-open="${it.id}" title="Подробнее">⋯</button>
    </li>`
}
function refresh() {
  if (!root) return
  const active = state.habits.items.filter(i => !i.archived)
  const doneToday = active.filter(i => isDone(i.id)).length
  els.chip.textContent = `${doneToday}/${active.length}`
  els.bar.style.width = active.length ? (doneToday / active.length * 100) + '%' : '0%'
  els.sub.textContent = doneToday === active.length && active.length ? 'все привычки закрыты — браво!' : `сегодня закрыто ${doneToday} из ${active.length}`
  const list = visibleItems()
  els.list.innerHTML = list.length
    ? list.map(rowHtml).join('')
    : `<li class="hb-empty">${ui.query || ui.filter !== 'all' ? 'Ничего не найдено — попробуй другой фильтр или запрос.' : 'Пока пусто. Добавь первую привычку кнопкой «＋ Новая».'}</li>`
  els.count.textContent = `${list.length} в списке`
  // панель массовых действий
  const n = ui.selection.size
  els.bulk.classList.toggle('show', ui.selectionMode && n > 0)
  els.bulkCount.textContent = `${n} выбрано`
  // чипы фильтров
  els.chips.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('active', b.dataset.filter === ui.filter))
  els.sort.value = ui.sort
  els.views.value = ui.viewId
  els.delView.style.display = ['v-all', 'v-todo', 'v-streak'].includes(ui.viewId) ? 'none' : 'inline-flex'
  els.sound.classList.toggle('muted', !ui.sound)
  els.sound.innerHTML = ui.sound
    ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>'
    : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4z"/><line x1="16" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="16" y2="15"/></svg>'
  els.selBtn.classList.toggle('active', ui.selectionMode)
}

// === ПАНЕЛЬ ДЕТАЛЕЙ ===
const EMOJIS = ['💧', '🇫🇷', '🏃', '📖', '', '😴', '🧘', '✍️', '🎸', '', '💪', '🎨', '🧶', '💤', '🌿', '✨']
const COLORS = ['#8FB8C9', '#C98FD3', '#B6D98C', '#E8B84B', '#E8927C', '#7F9BD4']
function fillDrawer(id) {
  const it = state.habits.items.find(x => x.id === id)
  if (!it) return closeDrawer()
  const now = new Date()
  const st = streakOf(id), best = bestStreakOf(id), mc = monthCountOf(id, now.getFullYear(), now.getMonth()), tot = totalCountOf(id)
  const strip = []
  for (let d = 13; d >= 0; d--) {
    const dt = addDays(now, -d), k = dateKey(dt)
    strip.push(`<button class="hb-day ${isDone(id, k) ? 'on' : ''} ${d === 0 ? 'today' : ''}" data-day="${k}" style="--c:${it.color}" title="${k}"><b>${dt.getDate()}</b><i>${['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][dt.getDay()]}</i></button>`)
  }
  els.drawerBody.innerHTML = `
    <div class="hb-d-head" style="--c:${it.color}">
      <span class="hb-d-emoji">${it.emoji}</span>
      <div><div class="hb-d-title">${esc(it.name)}</div><div class="hb-d-sub">${it.archived ? 'в архиве' : 'активная привычка'}</div></div>
    </div>
    <label class="hb-lab">Название</label>
    <input class="hb-input" id="hbName" value="${esc(it.name)}" maxlength="60">
    <label class="hb-lab">Иконка</label>
    <div class="hb-emojis">${EMOJIS.map(e => `<button class="hb-emo ${e === it.emoji ? 'active' : ''}" data-emo="${e}">${e}</button>`).join('')}</div>
    <label class="hb-lab">Цвет</label>
    <div class="hb-colors">${COLORS.map(c => `<button class="hb-col ${c === it.color ? 'active' : ''}" data-col="${c}" style="--c:${c}" aria-label="цвет"></button>`).join('')}</div>
    <div class="hb-stats">
      <div><b>${st}</b><span>серия сейчас</span></div>
      <div><b>${best}</b><span>рекорд</span></div>
      <div><b>${mc}</b><span>за месяц</span></div>
      <div><b>${tot}</b><span>всего</span></div>
    </div>
    <label class="hb-lab">Последние 14 дней — нажми, чтобы отметить</label>
    <div class="hb-strip">${strip.join('')}</div>
    <div class="hb-d-actions">
      <button class="hb-btn" data-move="-1">↑ выше</button>
      <button class="hb-btn" data-move="1">↓ ниже</button>
      <button class="hb-btn" data-arch="${it.archived ? 0 : 1}">${it.archived ? 'Из архива' : 'В архив'}</button>
      <button class="hb-btn danger" data-del="${id}">Удалить</button>
    </div>`
  els.drawerBody.querySelector('#hbName').addEventListener('input', e => {
    it.name = e.target.value || 'Без названия'
    saveState(); refresh()
    els.drawerBody.querySelector('.hb-d-title').textContent = it.name
  })
  els.drawerBody.querySelectorAll('[data-emo]').forEach(b => b.addEventListener('click', () => { it.emoji = b.dataset.emo; saveState(); refresh(); fillDrawer(id) }))
  els.drawerBody.querySelectorAll('[data-col]').forEach(b => b.addEventListener('click', () => { it.color = b.dataset.col; saveState(); refresh(); fillDrawer(id) }))
  els.drawerBody.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => toggleHabit(id, b.dataset.day)))
  els.drawerBody.querySelectorAll('[data-move]').forEach(b => b.addEventListener('click', () => moveItem(id, parseInt(b.dataset.move, 10))))
  els.drawerBody.querySelector('[data-arch]').addEventListener('click', e => { archiveItems([id], e.target.dataset.arch === '1'); closeDrawer() })
  els.drawerBody.querySelector('[data-del]').addEventListener('click', () => { deleteItems([id]); closeDrawer() })
}
function openDrawer(id) {
  ui.drawerId = id
  fillDrawer(id)
  els.drawer.classList.add('open')
  els.scrim.classList.add('show')
}
function closeDrawer() {
  ui.drawerId = null
  els.drawer.classList.remove('open')
  if (!els.monthWrap.classList.contains('open')) els.scrim.classList.remove('show')
}

// === ТРЕКЕР ЗА МЕСЯЦ ===
function renderMonth() {
  const base = new Date()
  const d = new Date(base.getFullYear(), base.getMonth() + ui.monthOffset, 1)
  const y = d.getFullYear(), m = d.getMonth()
  const days = new Date(y, m + 1, 0).getDate()
  const items = state.habits.items.filter(i => !i.archived)
  const monthName = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' })
  let head = '<tr><th class="hm-name">Привычка</th>'
  for (let i = 1; i <= days; i++) {
    const dt = new Date(y, m, i)
    const isToday = dateKey(dt) === todayKey()
    head += `<th class="${isToday ? 'today' : ''}"><i>${['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][dt.getDay()]}</i><b>${i}</b></th>`
  }
  head += '<th class="hm-sum">Σ</th></tr>'
  let body = ''
  items.forEach(it => {
    let row = `<tr><td class="hm-name"><span style="--c:${it.color}" class="hm-emo">${it.emoji}</span>${esc(it.name)}</td>`
    for (let i = 1; i <= days; i++) {
      const k = dateKey(new Date(y, m, i))
      const on = isDone(it.id, k)
      const future = new Date(y, m, i) > base
      row += `<td><button class="hm-cell ${on ? 'on' : ''} ${future ? 'future' : ''}" data-id="${it.id}" data-day="${k}" style="--c:${it.color}" ${future ? 'disabled' : ''} aria-label="${esc(it.name)} ${k}"></button></td>`
    }
    row += `<td class="hm-sum">${monthCountOf(it.id, y, m)}</td></tr>`
    body += row
  })
  let foot = '<tr><td class="hm-name">За день</td>'
  for (let i = 1; i <= days; i++) {
    const k = dateKey(new Date(y, m, i))
    const n = items.filter(it => isDone(it.id, k)).length
    foot += `<td class="hm-daysum ${n === items.length && n ? 'full' : ''}">${n || '·'}</td>`
  }
  foot += '<td></td></tr>'
  els.monthBody.innerHTML = `
    <div class="hm-head">
      <button class="hb-btn" data-m="-1">‹</button>
      <div class="hm-title">${monthName}</div>
      <button class="hb-btn" data-m="1">›</button>
    </div>
    <div class="hm-scroll"><table class="hm-table"><thead>${head}</thead><tbody>${body}${foot}</tbody></table></div>
    <div class="hm-legend"><span><i class="hm-cell on" style="--c:#B6D98C"></i> выполнено</span><span><i class="hm-cell" style="--c:#B6D98C"></i> пропуск</span><span>нажми на клетку, чтобы отметить задним числом</span></div>`
  els.monthBody.querySelectorAll('[data-m]').forEach(b => b.addEventListener('click', () => { ui.monthOffset += parseInt(b.dataset.m, 10); renderMonth() }))
  els.monthBody.querySelectorAll('.hm-cell[data-id]').forEach(b => b.addEventListener('click', () => toggleHabit(b.dataset.id, b.dataset.day)))
}
function openMonth() {
  ui.monthOffset = 0
  renderMonth()
  els.monthWrap.classList.add('open')
  els.scrim.classList.add('show')
}
function closeMonth() {
  els.monthWrap.classList.remove('open')
  if (!els.drawer.classList.contains('open')) els.scrim.classList.remove('show')
}

// === СБОРКА КАРТОЧКИ ===
export function renderHabits() {
  root = document.getElementById('habits-container')
  if (!root) return
  root.innerHTML = `
    <section class="hb-card">
      <div class="hb-top">
        <div class="hb-titlewrap">
          <span class="hb-badge">✓</span>
          <div>
            <div class="hb-kicker">04 · Ежедневные ритуалы</div>
            <h2 class="hb-title">Привычки</h2>
          </div>
        </div>
        <div class="hb-topright">
          <span class="hb-chip" id="hbChip">0/0</span>
          <button class="hb-icon" id="hbSound" title="Звук отметок"></button>
          <button class="hb-btn" id="hbMonth">Трекер за месяц</button>
          <button class="hb-btn primary" id="hbAdd">＋ Новая</button>
        </div>
      </div>
      <div class="hb-progress"><i id="hbBar"></i></div>
      <div class="hb-sub" id="hbSub"></div>

      <div class="hb-toolbar">
        <input class="hb-search" id="hbSearch" placeholder="Поиск привычки…" value="${esc(ui.query)}">
        <select class="hb-select" id="hbViews" title="Сохранённые виды"></select>
        <button class="hb-icon" id="hbDelView" title="Удалить текущий вид">×</button>
        <button class="hb-btn" id="hbSaveView">💾 вид</button>
        <select class="hb-select" id="hbSort">
          <option value="manual">Вручную</option>
          <option value="name">По имени</option>
          <option value="streak">По серии</option>
          <option value="month">За месяц</option>
        </select>
        <button class="hb-btn" id="hbSel">Выбрать</button>
      </div>
      <div class="hb-saveview" id="hbSaveRow">
        <input class="hb-input" id="hbViewName" placeholder="Название вида…" maxlength="30">
        <button class="hb-btn primary" id="hbViewOk">Сохранить</button>
        <button class="hb-btn" id="hbViewCancel">Отмена</button>
      </div>
      <div class="hb-chips" id="hbChips">
        <button data-filter="all">Все</button>
        <button data-filter="todo">Не сделано</button>
        <button data-filter="done">Сделано</button>
        <button data-filter="streak">Серии ≥ 3</button>
        <button data-filter="archive">Архив</button>
        <span class="hb-count" id="hbCount"></span>
      </div>

      <ul class="hb-list" id="hbList"></ul>

      <div class="hb-bulk" id="hbBulk">
        <span id="hbBulkCount">0 выбрано</span>
        <button class="hb-btn primary" data-bulk="done">Отметить сегодня</button>
        <button class="hb-btn" data-bulk="undone">Снять сегодня</button>
        <button class="hb-btn" data-bulk="arch">В архив</button>
        <button class="hb-btn danger" data-bulk="del">Удалить</button>
        <button class="hb-btn" data-bulk="cancel">Отмена</button>
      </div>
    </section>

    <div class="hb-scrim" id="hbScrim"></div>
    <aside class="hb-drawer" id="hbDrawer"><div class="hb-d-scroll" id="hbDrawerBody"></div><button class="hb-d-close" id="hbDrawerClose">×</button></aside>
    <div class="hb-month" id="hbMonthWrap"><div class="hb-month-card" id="hbMonthBody"></div><button class="hb-d-close" id="hbMonthClose">×</button></div>
    <div class="hb-toast" id="hbToast"></div>`

  els = {
    chip: root.querySelector('#hbChip'), bar: root.querySelector('#hbBar'), sub: root.querySelector('#hbSub'),
    search: root.querySelector('#hbSearch'), views: root.querySelector('#hbViews'), delView: root.querySelector('#hbDelView'),
    saveView: root.querySelector('#hbSaveView'), saveRow: root.querySelector('#hbSaveRow'), viewName: root.querySelector('#hbViewName'),
    viewOk: root.querySelector('#hbViewOk'), viewCancel: root.querySelector('#hbViewCancel'),
    sort: root.querySelector('#hbSort'), selBtn: root.querySelector('#hbSel'), chips: root.querySelector('#hbChips'),
    count: root.querySelector('#hbCount'), list: root.querySelector('#hbList'),
    bulk: root.querySelector('#hbBulk'), bulkCount: root.querySelector('#hbBulkCount'),
    sound: root.querySelector('#hbSound'), month: root.querySelector('#hbMonth'), add: root.querySelector('#hbAdd'),
    scrim: root.querySelector('#hbScrim'), drawer: root.querySelector('#hbDrawer'), drawerBody: root.querySelector('#hbDrawerBody'),
    drawerClose: root.querySelector('#hbDrawerClose'), monthWrap: root.querySelector('#hbMonthWrap'), monthBody: root.querySelector('#hbMonthBody'),
    monthClose: root.querySelector('#hbMonthClose'), toast: root.querySelector('#hbToast')
  }

  // виды
  els.views.innerHTML = state.habits.views.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')
  if (!state.habits.views.find(v => v.id === ui.viewId)) ui.viewId = 'v-all'

  // --- обработчики ---
  els.search.addEventListener('input', () => { ui.query = els.search.value; refresh() })
  els.views.addEventListener('change', () => applyView(els.views.value))
  els.delView.addEventListener('click', deleteCurrentView)
  els.saveView.addEventListener('click', () => { ui.saveViewOpen = !ui.saveViewOpen; els.saveRow.classList.toggle('show', ui.saveViewOpen); if (ui.saveViewOpen) els.viewName.focus() })
  els.viewCancel.addEventListener('click', () => { ui.saveViewOpen = false; els.saveRow.classList.remove('show') })
  els.viewOk.addEventListener('click', () => {
    const n = els.viewName.value.trim()
    if (!n) return
    saveCurrentView(n)
    els.views.innerHTML = state.habits.views.map(v => `<option value="${v.id}">${esc(v.name)}</option>`).join('')
    els.viewName.value = ''; ui.saveViewOpen = false; els.saveRow.classList.remove('show')
  })
  els.sort.addEventListener('change', () => { ui.sort = els.sort.value; persistUi(); refresh() })
  els.selBtn.addEventListener('click', () => { ui.selectionMode = !ui.selectionMode; if (!ui.selectionMode) ui.selection.clear(); refresh() })
  els.chips.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => { ui.filter = b.dataset.filter; persistUi(); refresh() }))
  els.sound.addEventListener('click', () => { ui.sound = !ui.sound; persistUi(); refresh(); if (ui.sound) blip([660]) })
  els.month.addEventListener('click', openMonth)
  els.monthClose.addEventListener('click', closeMonth)
  els.drawerClose.addEventListener('click', closeDrawer)
  els.scrim.addEventListener('click', () => { closeDrawer(); closeMonth() })
  els.add.addEventListener('click', () => {
    const id = 'h-' + Date.now()
    state.habits.items.push({ id, name: 'Новая привычка', emoji: '✨', color: COLORS[state.habits.items.length % COLORS.length], archived: false, createdAt: Date.now() })
    saveState(); refresh(); openDrawer(id)
    const inp = els.drawerBody.querySelector('#hbName')
    inp.focus(); inp.select()
  })

  // массовые действия
  els.bulk.querySelectorAll('[data-bulk]').forEach(b => b.addEventListener('click', () => {
    const ids = [...ui.selection]
    const act = b.dataset.bulk
    if (act === 'done') bulkDone(ids, true)
    if (act === 'undone') bulkDone(ids, false)
    if (act === 'arch') archiveItems(ids, true)
    if (act === 'del') deleteItems(ids)
    if (act === 'cancel') { ui.selection.clear(); ui.selectionMode = false; refresh() }
  }))

  // делегирование по списку: тумблеры, кебаб, чекбоксы
  els.list.addEventListener('click', e => {
    const t = e.target.closest('[data-toggle]')
    if (t) { toggleHabit(t.dataset.toggle); return }
    const o = e.target.closest('[data-open]')
    if (o) { openDrawer(o.dataset.open); return }
  })
  els.list.addEventListener('change', e => {
    const c = e.target.closest('.hb-check')
    if (!c) return
    if (c.checked) ui.selection.add(c.dataset.id); else ui.selection.delete(c.dataset.id)
    refresh()
  })

  // перетаскивание для ручного порядка
  els.list.addEventListener('dragstart', e => {
    const row = e.target.closest('.hb-row')
    if (!row || ui.sort !== 'manual' || ui.selectionMode) { e.preventDefault(); return }
    ui.dragId = row.dataset.id
    row.classList.add('dragging')
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', ui.dragId)
  })
  els.list.addEventListener('dragover', e => {
    if (!ui.dragId) return
    e.preventDefault()
    const row = e.target.closest('.hb-row')
    els.list.querySelectorAll('.hb-row').forEach(r => r.classList.remove('over-before', 'over-after'))
    if (!row || row.dataset.id === ui.dragId) return
    const rect = row.getBoundingClientRect()
    row.classList.add(e.clientY < rect.top + rect.height / 2 ? 'over-before' : 'over-after')
  })
  els.list.addEventListener('drop', e => {
    if (!ui.dragId) return
    e.preventDefault()
    const row = e.target.closest('.hb-row')
    if (row && row.dataset.id !== ui.dragId) {
      const rect = row.getBoundingClientRect()
      reorder(ui.dragId, row.dataset.id, e.clientY < rect.top + rect.height / 2)
    }
    ui.dragId = null
    els.list.querySelectorAll('.hb-row').forEach(r => r.classList.remove('dragging', 'over-before', 'over-after'))
  })
  els.list.addEventListener('dragend', () => {
    ui.dragId = null
    els.list.querySelectorAll('.hb-row').forEach(r => r.classList.remove('dragging', 'over-before', 'over-after'))
  })

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { closeDrawer(); closeMonth() }
  })

  refresh()
}