import { supabase } from './services/supabase.js'

// ============================================================
//  state.js — ЕДИНОЕ СОСТОЯНИЕ ПРИЛОЖЕНИЯ + ОБЛАКО SUPABASE
//  Хранит все данные кабинета, грузит их при входе и сохраняет
//  с задержкой (debounce), чтобы не дёргать базу на каждый клик.
// ============================================================

// === ДАТЫ (локальные, без сдвига часового пояса) ===
export function dateKey(d) {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export function addDays(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

// === ДЕМО-ИСТОРИЯ ПРИВЫЧЕК (только для самого первого входа) ===
// Детерминированный "шум", чтобы картина была живой, но одинаковой при каждом запуске.
function hashNoise(id, d) {
  let h = 0
  const s = id + ':' + d
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 997
  return h / 997
}
function buildSeedHabits() {
  const created = Date.now() - 45 * 86400000
  const items = [
    { id: 'h-water',   name: '2 литра воды',              emoji: '💧', color: '#8FB8C9', archived: false, createdAt: created },
    { id: 'h-fr',      name: 'Французский 20 минут',      emoji: '🇫🇷', color: '#C98FD3', archived: false, createdAt: created },
    { id: 'h-steps',   name: 'Тренировка или 8000 шагов', emoji: '🏃', color: '#B6D98C', archived: false, createdAt: created },
    { id: 'h-read',    name: 'Чтение 10 страниц',         emoji: '📖', color: '#E8B84B', archived: false, createdAt: created },
    { id: 'h-morning', name: 'Утро без телефона',         emoji: '🌅', color: '#E8927C', archived: false, createdAt: created },
    { id: 'h-sleep',   name: 'Сон до 23:30',              emoji: '😴', color: '#7F9BD4', archived: false, createdAt: created }
  ]
  // "Хвосты" серий: сколько дней подряд и заканчивается ли серия сегодня
  const tails = {
    'h-water':   { n: 5,  today: true,  p: .80 },
    'h-fr':      { n: 12, today: true,  p: .70 },
    'h-steps':   { n: 0,  today: false, p: .50 },
    'h-read':    { n: 2,  today: false, p: .60 },
    'h-morning': { n: 3,  today: false, p: .55 },
    'h-sleep':   { n: 4,  today: false, p: .65 }
  }
  const history = {}
  const now = new Date()
  for (let d = 0; d < 45; d++) {
    const key = dateKey(addDays(now, -d))
    history[key] = {}
    items.forEach(it => {
      const t = tails[it.id]
      const inTail = d < t.n && (t.today || d >= 1)
      const older = d >= Math.max(t.n, 2) && hashNoise(it.id, d) < t.p
      if (inTail || older) history[key][it.id] = 1
    })
  }
  return {
    items,
    history,
    views: [
      { id: 'v-all',    name: 'Все привычки',     filter: 'all',    sort: 'manual', query: '' },
      { id: 'v-todo',   name: 'Осталось сегодня', filter: 'todo',   sort: 'manual', query: '' },
      { id: 'v-streak', name: 'С сериями',        filter: 'streak', sort: 'streak', query: '' }
    ]
  }
}

// === ДАННЫЕ ПО УМОЛЧАНИЮ ===
export const defaultState = {
  user: { name: 'Светлана' },
  today: { energy: 3, mood: 4, mainTask: '', daySuccess: '', dayMove: '' },
  schedule: { morning: [], day: [], evening: [] },
  focus: {
    todaySeconds: 0,
    weeklySeconds: 0,
    lastDate: new Date().toDateString(),
    currentCategory: 'Английский 20 мин',
    categories: {
      'Английский 20 мин': { today: 0, week: 0 },
      'Seonik': { today: 0, week: 0 },
      'Python / PyQt6': { today: 0, week: 0 },
      'Отчёт для приюта': { today: 0, week: 0 },
      'Чтение (право)': { today: 0, week: 0 },
      'Вязание': { today: 0, week: 0 },
      'Другое': { today: 0, week: 0 }
    }
  },
    // === ПЛАН НА СЕГОДНЯ ===
  schedule: {
    mode: 'time',        // 'list' | 'time'
    viewDate: new Date().toDateString(),  // какой день показываем
    tasks: []            // { id, date, time, title, done }
  },
  // === SEONIK: ТРЕКЕР ЧАСОВ ===
  seonik: {
    eveningTarget: 60,      // минут вечером (по умолчанию 1 час)
    dayTarget: 60,          // опционально днём (0 = не нужно)
    daySplit: 30,           // разбивка днём: 30 или 60 минут
    history: {}             // { '2024-12-04': { evening: 45, day: 30 } }
  },
  habits: buildSeedHabits(),
  language: { dictionary: [{ word: 'persistent', trans: 'настойчивый', emoji: '🧗‍♀️' }, { word: 'mechatronics', trans: 'мехатроника', emoji: '🤖' }] },
    // Статистика игры "Перезагрузи голову"
  wordsGame: {
    streak: 0,              // дней подряд с игрой
    lastPlayed: null,       // дата последней игры 'YYYY-MM-DD'
    bestSeconds: null,      // лучший результат (среднее время на слово)
    totalGames: 0           // всего сыграно игр
  },
  health: { cycleStart: '', water: 0, lastWaterDate: '' },
  shelter: { logs: [] },
  knit: { projects: [] },
  weekGoals: []
}

// Текущее состояние приложения
export let state = JSON.parse(JSON.stringify(defaultState))

let saveTimeout
let currentUserId = null

export function setCurrentUserId(userId) {
  currentUserId = userId
}

// === МИГРАЦИЯ ПРИВЫЧЕК ИЗ СТАРОГО ФОРМАТА { list, history } ===
function migrateHabits() {
  const h = state.habits
  if (!h) { state.habits = buildSeedHabits(); return }

  // Старый формат: список строк + история по именам
  if (Array.isArray(h.list)) {
    const emojis = ['💧', '🇫🇷', '', '', '🌅', '😴', '🧘', '✍️']
    const colors = ['#8FB8C9', '#C98FD3', '#B6D98C', '#E8B84B', '#E8927C', '#7F9BD4']
    const nameToId = {}
    const items = h.list.map((name, i) => {
      const id = 'h-m' + i
      nameToId[name] = id
      return { id, name, emoji: emojis[i % emojis.length], color: colors[i % colors.length], archived: false, createdAt: Date.now() - 30 * 86400000 }
    })
    const history = {}
    Object.entries(h.history || {}).forEach(([key, val]) => {
      history[key] = {}
      if (Array.isArray(val)) val.forEach(n => { if (nameToId[n]) history[key][nameToId[n]] = 1 })
      else if (val && typeof val === 'object') Object.keys(val).forEach(n => { if (nameToId[n]) history[key][nameToId[n]] = 1 })
    })
    state.habits = { items, history, views: buildSeedHabits().views }
    return
  }

  // Новый формат, но вдруг не хватает полей
  if (!Array.isArray(h.items)) h.items = buildSeedHabits().items
  if (!h.history || typeof h.history !== 'object') h.history = {}
  if (!Array.isArray(h.views) || !h.views.length) h.views = buildSeedHabits().views
  h.items.forEach((it, i) => {
    if (!it.id) it.id = 'h-x' + i
    if (!it.emoji) it.emoji = '✨'
    if (!it.color) it.color = '#B6D98C'
    if (it.archived === undefined) it.archived = false
  })
}

// === ЗАГРУЗКА ДАННЫХ ===
export async function loadUserData(userId) {
  console.log('⏳ Загрузка данных...')

  const { data } = await supabase
    .from('user_data')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(1)
    .single()

  if (data && data.data) {
    state = data.data
    console.log('✅ Данные загружены из облака')
  } else {
    await supabase.from('user_data').insert({ user_id: userId, data: state })
    console.log('🆕 Создана новая запись в облаке')
  }

  // === МИГРАЦИЯ ФОКУСА (минуты -> секунды) ===
  if (state.focus && state.focus.todayMinutes !== undefined) {
    state.focus.todaySeconds = (state.focus.todayMinutes || 0) * 60
    state.focus.weeklySeconds = (state.focus.weeklyMinutes || 0) * 60
    delete state.focus.todayMinutes
    delete state.focus.weeklyMinutes
    Object.values(state.focus.categories || {}).forEach(cat => {
      cat.today = (cat.today || 0) * 60
      cat.week = (cat.week || 0) * 60
    })
    await supabase.from('user_data').update({ data: state, updated_at: new Date() }).eq('user_id', userId)
  }
  if (!state.focus) state.focus = JSON.parse(JSON.stringify(defaultState.focus))

  // === МИГРАЦИЯ ПРИВЫЧЕК ===
  migrateHabits()
  
  // === МИГРАЦИЯ SEONIK (если в старых данных нет этого блока) ===
  if (!state.seonik) {
    state.seonik = {
      eveningTarget: 60,
      dayTarget: 60,
      daySplit: 30,
      history: {}
    }
    console.log('🆕 Инициализирован блок seonik')
  }
  // === МИГРАЦИЯ: категория Seonik в существующих данных ===
  if (state.focus && state.focus.categories && !state.focus.categories['Seonik']) {
    state.focus.categories['Seonik'] = { today: 0, week: 0 }
  }

    // === МИГРАЦИЯ ПЛАНА: массив tasks должен существовать ===
  if (state.schedule && !state.schedule.tasks) {
    state.schedule.tasks = []
    console.log('🆕 Инициализирован массив schedule.tasks')
  }
  if (!state.schedule.viewDate) state.schedule.viewDate = dateKey(new Date())

  // Гарантируем, что history всегда объект
  if (!state.seonik.history) state.seonik.history = {}
  if (!state.seonik.eveningTarget) state.seonik.eveningTarget = 60
  if (!state.seonik.dayTarget) state.seonik.dayTarget = 60
  if (!state.seonik.daySplit) state.seonik.daySplit = 30

  // === МИГРАЦИЯ ПЛАНА (добавляем поле date к существующим задачам) ===
  if (state.schedule && state.schedule.tasks && state.schedule.tasks.length) {
    state.schedule.tasks.forEach(t => {
      if (!t.date) t.date = todayKey()
    })
    if (!state.schedule.viewDate) state.schedule.viewDate = todayKey()
  }
  
  // === СБРОС НА НОВЫЙ ДЕНЬ ===
  const todayStr = new Date().toDateString()
  if (state.focus.lastDate !== todayStr) {
    state.focus.lastDate = todayStr
    Object.keys(state.focus.categories).forEach(k => { state.focus.categories[k].today = 0 })
    state.focus.todaySeconds = 0
    state.today = { energy: 3, mood: 4, mainTask: '', daySuccess: '', dayMove: '' }
    state.schedule = { morning: [], day: [], evening: [] }
    await supabase.from('user_data').update({ data: state, updated_at: new Date() }).eq('user_id', userId)
  }
  if (!state.health) state.health = { cycleStart: '', water: 0, lastWaterDate: '' }
  if (state.health.lastWaterDate !== todayStr) {
    state.health.water = 0
    state.health.lastWaterDate = todayStr
  }

  return state
}

// === СОХРАНЕНИЕ ДАННЫХ (задержка 2 секунды) ===
export function saveState() {
  if (!currentUserId) {
    console.warn('⚠️ userId не установлен')
    return
  }
  clearTimeout(saveTimeout)
  saveTimeout = setTimeout(async () => {
    const { error } = await supabase
      .from('user_data')
      .update({ data: state, updated_at: new Date() })
      .eq('user_id', currentUserId)
    if (error) console.error('Ошибка сохранения:', error)
    else console.log('☁️ Сохранено в облако')
  }, 2000)
}