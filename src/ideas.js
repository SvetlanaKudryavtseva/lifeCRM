// ============================================================
//  ideas.js — РАЗДЕЛ «ИДЕИ»
//  Поле для записи идей → карточки в ряд (заголовок + превью
//  до 10 строк) → клик открывает идею на отдельной странице
//  с редактором, остальными превью и кнопкой «＋».
//  Статус «Реализовано» делает превью блёклым.
//  Ссылки-вдохновения (YouTube, RUTUBE, VK Видео, любые сайты)
//  живут в идее под заголовком «Вдохновило» с превью видео.
// ============================================================

import { state, saveState } from './state.js'
import './ideas.css'

const TAG_PALETTE = [
  { bg: 'rgba(143,184,201,.20)', bd: '#8FB8C9', fg: '#2c5566' },
  { bg: 'rgba(182,217,140,.28)', bd: '#6a9b5a', fg: '#2c4a20' },
  { bg: 'rgba(201,143,211,.20)', bd: '#C98FD3', fg: '#7c4a86' },
  { bg: 'rgba(232,184,75,.22)', bd: '#E8B84B', fg: '#7a5a12' },
  { bg: 'rgba(212,106,106,.16)', bd: '#D46A6A', fg: '#a33f3f' },
  { bg: 'rgba(122,155,106,.20)', bd: '#7a9b6a', fg: '#3d5a30' },
  { bg: 'rgba(232,143,106,.18)', bd: '#E88F6A', fg: '#8a4a2c' },
  { bg: 'rgba(106,155,184,.20)', bd: '#6a9bb8', fg: '#2c5566' }
]
const STATUS = {
  idea: { label: 'Идея', cls: 'idea' },
  doing: { label: 'В работе', cls: 'doing' },
  done: { label: 'Реализовано', cls: 'done' }
}
const SEED_TAGS = ['Разработка', 'Футбол', 'Английский', 'Приют', 'Вязание', 'Университет', 'Дом']

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const day = 86400000
const fmt = ts => new Date(ts).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
function tagColor(name) {
  let h = 0
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return TAG_PALETTE[h % TAG_PALETTE.length]
}

// === РАЗБОР ССЫЛОК: видео-площадки и обычные сайты ===
function parseLink(raw) {
  let u = String(raw || '').trim()
  if (!u) return null
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u
  let host = ''
  try { host = new URL(u).hostname.replace(/^www\./, '') } catch { return null }
  const yt = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/)
  if (yt) return { url: u, kind: 'youtube', id: yt[1], embed: 'https://www.youtube-nocookie.com/embed/' + yt[1], host: 'youtube.com', label: 'YouTube' }
  const rt = u.match(/rutube\.ru\/(?:video|play\/embed)\/([\w-]+)/)
  if (rt) return { url: u, kind: 'rutube', id: rt[1], embed: 'https://rutube.ru/play/embed/' + rt[1], host: 'rutube.ru', label: 'RUTUBE' }
  const vk = u.match(/vk\.com\/(?:video|clip)(-?\d+)_(\d+)/)
  if (vk) return { url: u, kind: 'vk', embed: 'https://vk.com/video_ext.php?oid=' + vk[1] + '&id=' + vk[2] + '&hd=2', host: 'vk.com', label: 'VK Видео' }
  return { url: u, kind: 'site', host, label: host }
}

// === СТРУКТУРА И СТАРТОВЫЕ ИДЕИ ===
function ensureIdeas() {
  if (!state.ideas) state.ideas = { seeded: false, items: [], tags: [...SEED_TAGS], view: { q: '', tag: null, status: null, sort: 'new' } }
  const I = state.ideas
  if (!I.view) I.view = { q: '', tag: null, status: null, sort: 'new' }
  if (!Array.isArray(I.tags)) I.tags = [...SEED_TAGS]
  if (!Array.isArray(I.items)) I.items = []
  I.items.forEach(it => { if (!Array.isArray(it.links)) it.links = [] })
  if (!I.seeded) {
    const now = Date.now()
    const seed = [
      {
        title: 'Голосовой ассистент для заметок и календаря', status: 'doing', tags: ['Разработка'],
        body: 'Надиктовываю мысль на ходу — ассистент сам раскладывает её по календарю и напоминает вечером.\n\nЧто нужно продумать:\n— распознавание речи в браузере или через Telegram-бота;\n— извлечение даты и времени из фразы («в четверг после тренировки»);\n— вечерняя сводка: что завтра, что горит, что перенести;\n— предупреждение за день до важных событий (просмотры, отчёты).\n\nПервый шаг: принимать голосовые, сохранять текстом в lifeCRM, размечать дату вручную. Автоматизацию добавлять по одной привычке за раз.'
      },
      {
        title: 'Просмотры в футбольные клубы к 12 годам', status: 'idea', tags: ['Футбол'],
        body: 'К двенадцати годам выходим на просмотры в ведущие клубы России. Нужно готовиться не в последний месяц, а понемногу каждый день.\n\nПлан:\n— список клубов и контакты академий, окна просмотров;\n— видео-нарезка лучших моментов сезона (обновлять раз в месяц);\n— расписание тренировок и восстановления, чтобы не перегореть;\n— дневник прогресса: скорость, удар, игра головой;\n— запасной вариант: школы-интернаты при академиях.\n\nОбсудить с тренером команды, какие турниры дают больше видимости скаутам.'
      },
      {
        title: 'Рифмы и ассоциации для столиц и слов', status: 'idea', tags: ['Английский', 'Дом'],
        body: 'Географию и английские слова запоминаем через смешные рифмы — работает лучше зубрёжки.\n\nФормат карточки: страна — столица — рифма — картинка в голове.\nПример: «Австрия — Вена: венская вафля в окне».\n\nСделать в lifeCRM колоду таких ассоциаций и режим проверки: показываю страну, вспоминаю столицу и рифму. Добавлять по пять карточек за вечер, играть утром за завтраком.'
      },
      {
        title: 'Отчёт для директора приюта в один клик', status: 'idea', tags: ['Приют', 'Разработка'],
        body: 'Каждую неделю пишу отчёт о волонтёрстве: сколько животных выгуляны, кто привезён, что куплено.\n\nИдея: форма в кабинете — дата, часы, животные, расходы, фото. Из накопленных записей собирается готовый текст отчёта и PDF для директора.\n\nПоля: дата смены, часы, список животных с пометками (адаптация, лечение), закупки и чеки, заметки для следующего волонтёра.\n\nБонус: автоматическая благодарность волонтёрам в конце месяца.'
      },
      {
        title: 'Вязание: калькулятор расхода пряжи', status: 'idea', tags: ['Вязание', 'Разработка'],
        body: 'Перед новым проектом считаю, хватит ли мотков. Сейчас считаю в блокноте и ошибаюсь.\n\nКалькулятор: плотность вязания (петли на 10 см), размеры изделия, схема → примерный расход в граммах и мотках, с запасом 10–15%.\n\nХранить проекты: название, пряжа, цвет, номер спиц, статус, фото прогресса. Остатки пряжи — отдельная полка, чтобы пускать их на мелкие вещи.'
      },
      {
        title: 'Два диплома: как оформить сетевой договор', status: 'doing', tags: ['Университет'],
        body: 'Учусь параллельно в двух университетах и хочу оба диплома, а не справку.\n\nРазобраться:\n— чем «Соглашение» отличается от «Сетевого договора» и какой документ нужен для двух дипломов;\n— кто подписывает: деканаты, учебное управление, юридический отдел;\n— как перезачёт дисциплин влияет на нагрузку и сессии;\n— сроки подачи и формы заявлений.\n\nСобрать папку документов и список вопросов в учебное управление, чтобы не ходить туда три раза.'
      },
      {
        title: 'Вечерний ритуал: аудиокниги с таймером сна', status: 'done', tags: ['Дом'],
        body: 'Читаем или слушаем книги перед сном каждый вечер — ритуал уже держится сам.\n\nЧто добавила: таймер на 20–30 минут, чтобы аудио выключалось само, и полку «слушаем сейчас» с прогрессом по главам.\n\nРаботает: сын засыпает под сказку, я дошиваю или дописываю отчёт рядом. Не трогать — ритуал хрупкий.'
      }
    ]
    seed.forEach((s, i) => {
      I.items.push({
        id: uid() + i,
        title: s.title,
        body: s.body,
        tags: s.tags,
        status: s.status,
        links: [],
        createdAt: now - (seed.length - i) * day * 2,
        updatedAt: now - (seed.length - i) * day
      })
    })
    I.seeded = true
    saveState()
  }
  // Стартовые «Вдохновило» для уже существующих записей
  if (!I.linksSeeded) {
    const voice = I.items.find(x => x.title.includes('Голосовой ассистент'))
    if (voice && !voice.links.length) {
      voice.links.push(
        { id: uid(), ...parseLink('https://www.youtube.com/watch?v=jNQXAC9IVRw'), note: '«Me at the zoo» — первое видео YouTube: всё большое начинается с восемнадцати секунд' },
        { id: uid(), ...parseLink('https://developer.mozilla.org/ru/docs/Web/API/SpeechRecognition'), note: 'как браузер слышит речь' }
      )
    }
    const knit = I.items.find(x => x.title.includes('калькулятор расхода пряжи'))
    if (knit && !knit.links.length) {
      knit.links.push({ id: uid(), ...parseLink('https://www.ravelry.com/'), note: 'полка проектов и пряжи всего мира — подсмотреть, как люди считают расход' })
    }
    I.linksSeeded = true
    saveState()
  }
}

// === СОСТОЯНИЕ ИНТЕРФЕЙСА ===
const ui = {
  selectMode: false,
  selected: new Set(),
  undo: null,
  currentId: null,
  composer: { title: '', body: '', tags: new Set() },
  saveTimer: null,
  dragId: null
}
let root = null
let overlay = null
let snack = null
let snackTimer = null

const view = () => state.ideas.view
const items = () => state.ideas.items

function filtered() {
  const v = view()
  const q = (v.q || '').trim().toLowerCase()
  let list = items().filter(it => {
    if (v.tag && !it.tags.includes(v.tag)) return false
    if (v.status && it.status !== v.status) return false
    if (q && !(it.title + ' ' + it.body + ' ' + it.tags.join(' ')).toLowerCase().includes(q)) return false
    return true
  })
  if (v.sort === 'new') list = [...list].sort((a, b) => b.createdAt - a.createdAt)
  else if (v.sort === 'old') list = [...list].sort((a, b) => a.createdAt - b.createdAt)
  else if (v.sort === 'title') list = [...list].sort((a, b) => a.title.localeCompare(b.title, 'ru'))
  else if (v.sort === 'updated') list = [...list].sort((a, b) => b.updatedAt - a.updatedAt)
  return list
}

function showSnack(text, actionLabel, action) {
  if (!snack) {
    snack = document.createElement('div')
    snack.className = 'id-snack'
    document.body.appendChild(snack)
  }
  snack.innerHTML = `<span>${esc(text)}</span>${actionLabel ? `<button id="idSnackAct">${esc(actionLabel)}</button>` : ''}`
  snack.classList.add('show')
  const btn = snack.querySelector('#idSnackAct')
  if (btn) btn.addEventListener('click', () => { action?.(); hideSnack() })
  clearTimeout(snackTimer)
  snackTimer = setTimeout(hideSnack, 6000)
}
function hideSnack() { snack?.classList.remove('show') }

// === УДАЛЕНИЕ С ОТКАТОМ ===
function deleteItems(ids) {
  const removed = []
  ids.forEach(id => {
    const i = items().findIndex(x => x.id === id)
    if (i >= 0) removed.push({ item: items()[i], index: i })
  })
  removed.sort((a, b) => b.index - a.index).forEach(r => items().splice(r.index, 1))
  ui.undo = removed
  ui.selected.clear()
  if (ui.currentId && ids.includes(ui.currentId)) closeIdea()
  saveState()
  renderIdeas()
  showSnack(`Удалено идей: ${removed.length}`, 'вернуть', () => {
    ui.undo.sort((a, b) => a.index - b.index).forEach(r => items().splice(Math.min(r.index, items().length), 0, r.item))
    ui.undo = null
    saveState()
    renderIdeas()
    if (overlay && overlay.style.display !== 'none') renderOverlay()
  })
}

// === КАРТОЧКА-ПРЕВЬЮ (блёклая, если реализовано) ===
function card(it, small = false) {
  const st = STATUS[it.status] || STATUS.idea
  const sel = ui.selected.has(it.id)
  const done = it.status === 'done'
  const links = it.links || []
  return `
    <article class="id-card ${small ? 'small' : ''} ${sel ? 'selected' : ''} ${done ? 'is-done' : ''}" data-open="${it.id}" draggable="${!ui.selectMode}" tabindex="0" role="button" aria-label="Открыть идею ${esc(it.title)}">
      ${ui.selectMode && !small ? `<label class="id-check" data-stop="1"><input type="checkbox" data-sel="${it.id}" ${sel ? 'checked' : ''}></label>` : ''}
      <div class="id-card-top">
        <span class="id-status ${st.cls}">${st.label}</span>
        <span class="id-date">${fmt(it.updatedAt)}</span>
      </div>
      <h3 class="id-card-title">${esc(it.title || 'Без названия')}</h3>
      <p class="id-card-body">${esc(it.body || 'Пустая идея — открой и напиши первую строку.')}</p>
      <div class="id-card-tags">
        ${links.length ? `<span class="id-insp-badge" title="В идее есть вдохновение: ${links.length} ссыл${links.length === 1 ? 'ка' : links.length < 5 ? 'ки' : 'ок'}">▶ вдохновило${links.length > 1 ? ' · ' + links.length : ''}</span>` : ''}
        ${it.tags.map(t => { const c = tagColor(t); return `<span class="id-tag" style="background:${c.bg};border-color:${c.bd};color:${c.fg}">${esc(t)}</span>` }).join('')}
      </div>
      ${!small ? `<div class="id-card-actions">
        <button class="id-icon" data-del="${it.id}" title="Удалить идею">×</button>
      </div>` : ''}
    </article>`
}

// === РАЗДЕЛ В КАБИНЕТЕ ===
export function renderIdeas() {
  root = document.getElementById('ideas-container')
  if (!root) return
  ensureIdeas()
  const v = view()
  const list = filtered()
  const usedTags = [...new Set([...state.ideas.tags, ...items().flatMap(i => i.tags)])]

  root.innerHTML = `
    <section class="id-card-wrap">
      <div class="id-top">
        <div class="id-titlewrap">
          <span class="id-badge">💡</span>
          <div>
            <div class="id-kicker">08 · Идеи</div>
            <h2 class="id-title">Ideas</h2>
          </div>
        </div>
        <div class="id-count">${items().length} идей · ${items().filter(i => i.status === 'doing').length} в работе · ${items().filter(i => i.status === 'done').length} реализовано</div>
      </div>
      <div class="id-sub">записывай мысль сейчас — разбирай и реализуй потом</div>

      <div class="id-composer">
        <input class="id-input id-composer-title" id="idCTitle" placeholder="Заголовок (если пусто — возьму первую строку)" value="${esc(ui.composer.title)}" maxlength="120">
        <textarea class="id-textarea" id="idCBody" placeholder="Пиши идею сюда: что придумала, зачем, первый шаг… Ctrl+Enter — сохранить">${esc(ui.composer.body)}</textarea>
        <div class="id-composer-tags">
          ${usedTags.map(t => { const c = tagColor(t); const on = ui.composer.tags.has(t); return `<button class="id-tag pick ${on ? 'on' : ''}" data-ctag="${esc(t)}" style="background:${on ? c.bd : c.bg};border-color:${c.bd};color:${on ? '#16280F' : c.fg}">${esc(t)}</button>` }).join('')}
          <input class="id-input id-newtag" id="idCNewTag" placeholder="＋ новый тег" maxlength="24">
        </div>
        <div class="id-composer-actions">
          <button class="id-btn primary" id="idCSave">Сохранить идею</button>
          <span class="id-hint">карточка покажет заголовок и первые 10 строк · ссылку на вдохновение добавишь внутри идеи</span>
        </div>
      </div>

      <div class="id-toolbar">
        <input class="id-input id-search" id="idQ" placeholder="🔍 поиск по идеям…" value="${esc(v.q)}">
        <select class="id-select" id="idStatus">
          <option value="">все статусы</option>
          ${Object.entries(STATUS).map(([k, s]) => `<option value="${k}" ${v.status === k ? 'selected' : ''}>${s.label}</option>`).join('')}
        </select>
        <select class="id-select" id="idSort">
          <option value="new" ${v.sort === 'new' ? 'selected' : ''}>сначала новые</option>
          <option value="old" ${v.sort === 'old' ? 'selected' : ''}>сначала старые</option>
          <option value="updated" ${v.sort === 'updated' ? 'selected' : ''}>по обновлению</option>
          <option value="title" ${v.sort === 'title' ? 'selected' : ''}>по заголовку</option>
          <option value="manual" ${v.sort === 'manual' ? 'selected' : ''}>вручную (тяни карточки)</option>
        </select>
        <button class="id-btn ${ui.selectMode ? 'primary' : ''}" id="idSelectMode">${ui.selectMode ? '✓ выбор включён' : '☐ выбрать'}</button>
      </div>
      <div class="id-tagfilter">
        <button class="id-tag pick ${!v.tag ? 'on' : ''}" data-ftag="">все темы</button>
        ${usedTags.map(t => { const c = tagColor(t); return `<button class="id-tag pick ${v.tag === t ? 'on' : ''}" data-ftag="${esc(t)}" style="background:${v.tag === t ? c.bd : c.bg};border-color:${c.bd};color:${v.tag === t ? '#16280F' : c.fg}">${esc(t)}</button>` }).join('')}
      </div>

      ${ui.selectMode && ui.selected.size ? `
        <div class="id-bulk">
          <span>Выбрано: <b>${ui.selected.size}</b></span>
          <select class="id-select" id="idBulkTag">
            <option value="">добавить тег…</option>
            ${usedTags.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('')}
          </select>
          <select class="id-select" id="idBulkStatus">
            <option value="">сменить статус…</option>
            ${Object.entries(STATUS).map(([k, s]) => `<option value="${k}">${s.label}</option>`).join('')}
          </select>
          <button class="id-btn danger" id="idBulkDel">удалить</button>
          <button class="id-btn" id="idBulkCancel">снять выбор</button>
        </div>` : ''}

      <div class="id-grid" id="idGrid">
        ${list.length ? list.map(it => card(it)).join('') : '<div class="id-empty">Ничего не найдено. Смени фильтр или запиши первую идею выше.</div>'}
      </div>
    </section>`

  bindSection()
}

function bindSection() {
  const v = view()
  const cTitle = root.querySelector('#idCTitle')
  const cBody = root.querySelector('#idCBody')
  cTitle.addEventListener('input', () => { ui.composer.title = cTitle.value })
  cBody.addEventListener('input', () => { ui.composer.body = cBody.value })
  cBody.addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveComposer() })
  root.querySelector('#idCSave').addEventListener('click', saveComposer)
  root.querySelector('#idCNewTag').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return
    const name = e.target.value.trim()
    if (!name) return
    if (!state.ideas.tags.includes(name)) state.ideas.tags.push(name)
    ui.composer.tags.add(name)
    saveState()
    renderIdeas()
    root.querySelector('#idCNewTag')?.focus()
  })
  root.querySelectorAll('[data-ctag]').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.ctag
    ui.composer.tags.has(t) ? ui.composer.tags.delete(t) : ui.composer.tags.add(t)
    renderIdeas()
  }))

  root.querySelector('#idQ').addEventListener('input', e => { v.q = e.target.value; saveState(); refreshGrid() })
  root.querySelector('#idStatus').addEventListener('change', e => { v.status = e.target.value || null; saveState(); refreshGrid() })
  root.querySelector('#idSort').addEventListener('change', e => { v.sort = e.target.value; saveState(); refreshGrid() })
  root.querySelectorAll('[data-ftag]').forEach(b => b.addEventListener('click', () => {
    v.tag = b.dataset.ftag || null
    saveState()
    renderIdeas()
  }))
  root.querySelector('#idSelectMode').addEventListener('click', () => {
    ui.selectMode = !ui.selectMode
    ui.selected.clear()
    renderIdeas()
  })

  const bulkTag = root.querySelector('#idBulkTag')
  if (bulkTag) bulkTag.addEventListener('change', e => {
    const t = e.target.value
    if (!t) return
    ui.selected.forEach(id => {
      const it = items().find(x => x.id === id)
      if (it && !it.tags.includes(t)) { it.tags.push(t); it.updatedAt = Date.now() }
    })
    saveState(); renderIdeas()
    showSnack(`Тег «${t}» добавлен к ${ui.selected.size} идеям`)
  })
  const bulkStatus = root.querySelector('#idBulkStatus')
  if (bulkStatus) bulkStatus.addEventListener('change', e => {
    const s = e.target.value
    if (!s) return
    ui.selected.forEach(id => {
      const it = items().find(x => x.id === id)
      if (it) { it.status = s; it.updatedAt = Date.now() }
    })
    saveState(); renderIdeas()
    showSnack(s === 'done' ? 'Реализовано — превью стали блёклыми' : 'Статус обновлён')
  })
  const bulkDel = root.querySelector('#idBulkDel')
  if (bulkDel) bulkDel.addEventListener('click', () => deleteItems([...ui.selected]))
  const bulkCancel = root.querySelector('#idBulkCancel')
  if (bulkCancel) bulkCancel.addEventListener('click', () => { ui.selected.clear(); renderIdeas() })

  bindGrid(root.querySelector('#idGrid'))
}

function refreshGrid() {
  const grid = root.querySelector('#idGrid')
  if (!grid) return
  const list = filtered()
  grid.innerHTML = list.length ? list.map(it => card(it)).join('') : '<div class="id-empty">Ничего не найдено. Смени фильтр или запиши первую идею выше.</div>'
  bindGrid(grid)
}

function bindGrid(grid) {
  if (!grid) return
  grid.querySelectorAll('[data-open]').forEach(el => {
    el.addEventListener('click', e => {
      if (e.target.closest('[data-stop]') || e.target.closest('[data-del]') || e.target.closest('[data-sel]')) return
      openIdea(el.dataset.open)
    })
    el.addEventListener('keydown', e => { if (e.key === 'Enter') openIdea(el.dataset.open) })
    el.addEventListener('dragstart', e => {
      ui.dragId = el.dataset.open
      e.dataTransfer.effectAllowed = 'move'
      el.classList.add('dragging')
    })
    el.addEventListener('dragend', () => { ui.dragId = null; el.classList.remove('dragging') })
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drop-hint') })
    el.addEventListener('dragleave', () => el.classList.remove('drop-hint'))
    el.addEventListener('drop', e => {
      e.preventDefault()
      el.classList.remove('drop-hint')
      const target = el.dataset.open
      if (!ui.dragId || ui.dragId === target) return
      const arr = items()
      const from = arr.findIndex(x => x.id === ui.dragId)
      const to = arr.findIndex(x => x.id === target)
      if (from < 0 || to < 0) return
      const [moved] = arr.splice(from, 1)
      arr.splice(to, 0, moved)
      view().sort = 'manual'
      saveState()
      renderIdeas()
      showSnack('Порядок карточек сохранён (сортировка «вручную»)')
    })
  })
  grid.querySelectorAll('[data-sel]').forEach(cb => cb.addEventListener('change', e => {
    e.stopPropagation()
    const id = cb.dataset.sel
    e.target.checked ? ui.selected.add(id) : ui.selected.delete(id)
    renderIdeas()
  }))
  grid.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation()
    deleteItems([b.dataset.del])
  }))
}

function saveComposer() {
  const body = ui.composer.body.trim()
  if (!body && !ui.composer.title.trim()) {
    showSnack('Сначала напиши мысль в поле идеи')
    return
  }
  const firstLine = body.split('\n').find(l => l.trim()) || ''
  const title = ui.composer.title.trim() || firstLine.slice(0, 90) || 'Без названия'
  const it = {
    id: uid(),
    title,
    body,
    tags: [...ui.composer.tags],
    status: 'idea',
    links: [],
    createdAt: Date.now(),
    updatedAt: Date.now()
  }
  items().unshift(it)
  ui.composer = { title: '', body: '', tags: new Set() }
  saveState()
  renderIdeas()
  showSnack('Идея сохранена', 'открыть', () => openIdea(it.id))
}

// === ОТДЕЛЬНАЯ СТРАНИЦА ИДЕИ ===
export function openIdea(id) {
  ensureIdeas()
  ui.currentId = id
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.id = 'idea-overlay'
    document.body.appendChild(overlay)
  }
  overlay.style.display = 'block'
  document.body.classList.add('id-lock')
  renderOverlay()
  overlay.scrollTo(0, 0)
}
export function closeIdea() {
  ui.currentId = null
  if (overlay) { overlay.style.display = 'none'; overlay.innerHTML = '' }
  document.body.classList.remove('id-lock')
  renderIdeas()
}

// === БЛОК «ВДОХНОВИЛО»: превью видео и карточки ссылок ===
function inspirationBlock(it) {
  const links = it.links || []
  const online = navigator.onLine
  return `
    <div class="id-insp">
      <div class="id-insp-head">
        <h4 class="id-insp-title">✨ Вдохновило</h4>
        <span class="id-hint">${links.length ? links.length + ' источник' + (links.length === 1 ? '' : links.length < 5 ? 'а' : 'ов') : 'вставь ссылку на видео или статью — превью останется здесь'}</span>
      </div>
      ${links.length ? `<div class="id-insp-list">
        ${links.map(l => {
          const meta = parseLink(l.url) || { kind: 'site', host: l.url, label: l.url, url: l.url }
          const remove = `<button class="id-icon" data-unlink="${l.id}" title="Убрать ссылку">×</button>`
          const note = l.note ? `<span class="id-insp-note">${esc(l.note)}</span>` : ''
          if (meta.embed && online) {
            return `
              <figure class="id-insp-item video">
                <div class="id-insp-frame">
                  <iframe src="${esc(meta.embed)}" title="${esc(meta.label)}: ${esc(l.note || it.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
                </div>
                <figcaption class="id-insp-meta">
                  <a href="${esc(meta.url)}" target="_blank" rel="noopener">▶ ${esc(meta.label)} · ${esc(meta.host)}</a>
                  ${note}${remove}
                </figcaption>
              </figure>`
          }
          if (meta.embed && !online) {
            return `
              <figure class="id-insp-item video offline">
                <div class="id-insp-offline">📴 превью видео появится при подключении к сети</div>
                <figcaption class="id-insp-meta">
                  <a href="${esc(meta.url)}" target="_blank" rel="noopener">▶ ${esc(meta.label)} · ${esc(meta.host)}</a>
                  ${note}${remove}
                </figcaption>
              </figure>`
          }
          return `
            <figure class="id-insp-item site">
              <span class="id-insp-globe">🌐</span>
              <figcaption class="id-insp-meta">
                <a href="${esc(meta.url)}" target="_blank" rel="noopener">${esc(meta.label)}</a>
                <span class="id-insp-url">${esc(meta.url)}</span>
                ${note}${remove}
              </figcaption>
            </figure>`
        }).join('')}
      </div>` : ''}
      <div class="id-insp-add">
        <input class="id-input" id="idLUrl" placeholder="https://youtube.com/watch?v=… или rutube, vk, любой сайт" maxlength="300">
        <input class="id-input id-insp-note-input" id="idLNote" placeholder="подпись: чем вдохновило (необязательно)" maxlength="140">
        <button class="id-btn primary" id="idLAdd">＋ добавить</button>
      </div>
    </div>`
}

function renderOverlay() {
  const it = items().find(x => x.id === ui.currentId)
  if (!it) { closeIdea(); return }
  const st = STATUS[it.status] || STATUS.idea
  const others = items().filter(x => x.id !== it.id)
  const usedTags = [...new Set([...state.ideas.tags, ...items().flatMap(i => i.tags)])]

  overlay.innerHTML = `
    <div class="id-page-top">
      <button class="id-back" id="idBack">← Идеи</button>
      <div class="id-page-meta">создана ${fmt(it.createdAt)} · обновлена ${fmt(it.updatedAt)}</div>
      <button class="id-btn danger" id="idPageDel">удалить</button>
    </div>
    <div class="id-page">
      <div class="id-editor ${it.status === 'done' ? 'is-done' : ''}">
        <div class="id-editor-head">
          <span class="id-status ${st.cls} big">${st.label}</span>
          <span class="id-savechip" id="idSaveChip">✓ сохранено</span>
        </div>
        <input class="id-title-input" id="idETitle" value="${esc(it.title)}" placeholder="Заголовок идеи" maxlength="120">
        <div class="id-status-row">
          ${Object.entries(STATUS).map(([k, s]) => `<button class="id-statusbtn ${it.status === k ? 'on ' + s.cls : ''}" data-status="${k}">${s.label}</button>`).join('')}
          ${it.status === 'done' ? '<span class="id-done-note">реализовано — превью в копилке блёклое</span>' : ''}
        </div>
        <textarea class="id-body-input" id="idEBody" placeholder="Опиши идею полностью: зачем, как, первый шаг…">${esc(it.body)}</textarea>
        <div class="id-editor-tags">
          ${it.tags.map(t => { const c = tagColor(t); return `<span class="id-tag" style="background:${c.bg};border-color:${c.bd};color:${c.fg}">${esc(t)}<button class="id-tag-x" data-untag="${esc(t)}" title="Убрать тег">×</button></span>` }).join('')}
          <input class="id-input id-newtag" id="idENewTag" placeholder="＋ тег (Enter)" maxlength="24" list="idTagList">
          <datalist id="idTagList">${usedTags.map(t => `<option value="${esc(t)}">`).join('')}</datalist>
        </div>
        ${inspirationBlock(it)}
      </div>

      <div class="id-others-head">
        <h3 class="id-others-title">Другие идеи</h3>
        <span class="id-hint">${others.length} шт · клик открывает идею</span>
      </div>
      <div class="id-grid others" id="idOthers">
        ${others.map(o => card(o, true)).join('')}
        <button class="id-plus" id="idPlus" title="Новая идея">
          <span class="id-plus-sign">＋</span>
          <span class="id-plus-text">новая идея</span>
        </button>
      </div>
    </div>`

  bindOverlay(it)
}

function bindOverlay(it) {
  overlay.querySelector('#idBack').addEventListener('click', closeIdea)
  overlay.querySelector('#idPageDel').addEventListener('click', () => deleteItems([it.id]))
  overlay.querySelector('#idPlus').addEventListener('click', () => {
    const fresh = { id: uid(), title: '', body: '', tags: [], status: 'idea', links: [], createdAt: Date.now(), updatedAt: Date.now() }
    items().unshift(fresh)
    saveState()
    ui.currentId = fresh.id
    renderOverlay()
    overlay.querySelector('#idETitle')?.focus()
  })

  const chip = overlay.querySelector('#idSaveChip')
  const touch = () => {
    it.updatedAt = Date.now()
    chip.textContent = '… печатаю'
    chip.classList.add('busy')
    clearTimeout(ui.saveTimer)
    ui.saveTimer = setTimeout(() => {
      saveState()
      chip.textContent = '✓ сохранено'
      chip.classList.remove('busy')
      renderIdeas()
    }, 600)
  }
  const t = overlay.querySelector('#idETitle')
  const b = overlay.querySelector('#idEBody')
  const grow = () => { b.style.height = 'auto'; b.style.height = Math.max(280, b.scrollHeight + 4) + 'px' }
  t.addEventListener('input', () => { it.title = t.value; touch() })
  b.addEventListener('input', () => { it.body = b.value; grow(); touch() })
  grow()

  overlay.querySelectorAll('[data-status]').forEach(btn => btn.addEventListener('click', () => {
    it.status = btn.dataset.status
    it.updatedAt = Date.now()
    saveState()
    renderOverlay()
    renderIdeas()
    if (it.status === 'done') showSnack('Реализовано — превью стало блёклым')
  }))
  overlay.querySelectorAll('[data-untag]').forEach(btn => btn.addEventListener('click', () => {
    it.tags = it.tags.filter(x => x !== btn.dataset.untag)
    it.updatedAt = Date.now()
    saveState()
    renderOverlay()
    renderIdeas()
  }))
  overlay.querySelector('#idENewTag').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return
    const name = e.target.value.trim()
    if (!name) return
    if (!state.ideas.tags.includes(name)) state.ideas.tags.push(name)
    if (!it.tags.includes(name)) it.tags.push(name)
    it.updatedAt = Date.now()
    saveState()
    renderOverlay()
    renderIdeas()
    overlay.querySelector('#idENewTag')?.focus()
  })

  // «Вдохновило»: добавление и удаление ссылок
  const addLink = () => {
    const urlEl = overlay.querySelector('#idLUrl')
    const noteEl = overlay.querySelector('#idLNote')
    const meta = parseLink(urlEl.value)
    if (!meta) {
      urlEl.classList.add('bad')
      setTimeout(() => urlEl.classList.remove('bad'), 700)
      showSnack('Не похоже на ссылку — проверь адрес')
      return
    }
    if ((it.links || []).some(l => l.url === meta.url)) {
      showSnack('Эта ссылка уже в «Вдохновило»')
      return
    }
    it.links = it.links || []
    it.links.push({ id: uid(), ...meta, note: noteEl.value.trim() || undefined })
    it.updatedAt = Date.now()
    saveState()
    renderOverlay()
    renderIdeas()
    showSnack(meta.embed ? 'Видео добавлено в «Вдохновило»' : 'Ссылка добавлена в «Вдохновило»')
    overlay.querySelector('#idLUrl')?.focus()
  }
  overlay.querySelector('#idLAdd').addEventListener('click', addLink)
  overlay.querySelector('#idLUrl').addEventListener('keydown', e => { if (e.key === 'Enter') addLink() })
  overlay.querySelector('#idLNote').addEventListener('keydown', e => { if (e.key === 'Enter') addLink() })
  overlay.querySelectorAll('[data-unlink]').forEach(btn => btn.addEventListener('click', () => {
    const removed = (it.links || []).find(l => l.id === btn.dataset.unlink)
    it.links = (it.links || []).filter(l => l.id !== btn.dataset.unlink)
    it.updatedAt = Date.now()
    saveState()
    renderOverlay()
    renderIdeas()
    showSnack('Ссылка убрана из «Вдохновило»', 'вернуть', () => {
      if (removed) { it.links.push(removed); saveState(); renderOverlay(); renderIdeas() }
    })
  }))

  bindGrid(overlay.querySelector('#idOthers'))
}

// Escape закрывает страницу идеи
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && overlay && overlay.style.display !== 'none') closeIdea()
})