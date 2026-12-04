// ============================================================
//  timer.js — ТАЙМЕР ГЛУБОКОЙ РАБОТЫ (ФОКУСА)
//  Отвечает за: обратный отсчёт, круговой прогресс, учёт времени
//  по категориям (с точностью до секунды), статистику за неделю
//  и ручное добавление времени.
//  Связь с музыкой: таймер командует плеером —
//  пауза таймера = пауза музыки, продолжить = музыка снова играет,
//  стоп/завершение = музыка выключается совсем.
// ============================================================

import { state, saveState, defaultState, setCurrentUserId, dateKey } from './state.js'
import { musicStart, musicPause, musicResume, musicStop, musicSetTimerActive } from './music.js'

// === СОСТОЯНИЕ ТАЙМЕРА (с защитой от фоновых вкладок) ===
// Всё живёт в модуле (не в state), потому что это "мгновенные" данные
// текущей сессии: они не сохраняются в облако, в облако уходит только
// уже заработанное время (см. bankSeconds / bankElapsed).
let intervalId = null      // id setInterval, чтобы уметь остановить отсчёт
let totalSeconds = 0       // длительность текущей сессии в секундах (25 мин = 1500)
let remainingSeconds = 0   // сколько секунд осталось до конца сессии
let savedSeconds = 0       // сколько секунд этой сессии УЖЕ записано в статистику
let running = false        // таймер запущен (идёт или на паузе)
let paused = false         // таймер именно на паузе

// 🔑 Ключевые метки реального времени
let sessionEndTime = null   // timestamp, когда сессия должна закончиться
let pauseTimestamp = null   // timestamp, когда была поставлена пауза




// === ПРИВОДИМ ДАННЫЕ К СЕКУНДАМ (защита от старого формата) ===
// Раньше время хранилось в минутах (todayMinutes / weeklyMinutes).
// Теперь всё в секундах. Эта функция вызывается перед любым чтением
// и записью статистики и гарантирует, что поля существуют и в секундах.
function ensureSeconds() {
  const f = state.focus

  // Если категорий нет вообще (совсем старые данные) — берём набор по умолчанию
  if (!f.categories) f.categories = JSON.parse(JSON.stringify(defaultState.focus.categories))

  // Миграция "минуты -> секунды" выполняется один раз:
  // поле todaySeconds отсутствует => данные ещё в старом формате
  if (f.todaySeconds === undefined) {
    f.todaySeconds = (f.todayMinutes || 0) * 60
    f.weeklySeconds = (f.weeklyMinutes || 0) * 60
    delete f.todayMinutes
    delete f.weeklyMinutes

    // Категории тоже переводим: { today, week } были в минутах
    Object.values(f.categories).forEach(c => {
      c.today = (c.today || 0) * 60
      c.week = (c.week || 0) * 60
    })
  }

  // Выбранная категория должна существовать
  if (!f.currentCategory) f.currentCategory = Object.keys(f.categories)[0]
}

// === ФОРМАТИРОВАНИЕ СО СКЛОНЕНИЯМИ ===
// Русские правила: 1 минута / 2 минуты / 5 минут,
// но 11–14 всегда "минут" (одиннадцать минут, а не одиннадцать минуты).
function pluralize(n, one, few, many) {
  const m100 = n % 100
  const m10 = n % 10
  if (m100 >= 11 && m100 <= 14) return many   // 11..14 — особое правило
  if (m10 === 1) return one                   // 1, 21, 31...
  if (m10 >= 2 && m10 <= 4) return few        // 2..4, 22..24...
  return many                                 // остальное
}

// Превращает секунды в человеческую строку: "5 минут 20 секунд".
// Экспортируется — используется и в main.js/статистике.
export function formatTime(totalSeconds) {
  const t = Math.max(0, Math.round(Number(totalSeconds) || 0))  // защита от undefined/NaN
  if (t === 0) return '0 секунд'

  const h = Math.floor(t / 3600)          // целые часы
  const m = Math.floor((t % 3600) / 60)   // целые минуты остатка
  const s = t % 60                        // секунды остатка

  // Собираем только непустые части, чтобы не было "0 часов 5 минут"
  const parts = []
  if (h > 0) parts.push(`${h} ${pluralize(h, 'час', 'часа', 'часов')}`)
  if (m > 0) parts.push(`${m} ${pluralize(m, 'минута', 'минуты', 'минут')}`)
  if (s > 0) parts.push(`${s} ${pluralize(s, 'секунда', 'секунды', 'секунд')}`)
  return parts.join(' ')
}

// === НАКОПЛЕНИЕ ВРЕМЕНИ В STATE ===
// Прибавляет delta секунд в выбранную категорию и в общие счётчики,
// сохраняет в облако и сразу обновляет цифры на экране.
function bankSeconds(delta) {
  if (delta <= 0) return
  ensureSeconds()

  const cat = state.focus.currentCategory || 'Другое'
  if (!state.focus.categories[cat]) state.focus.categories[cat] = { today: 0, week: 0 }

  state.focus.categories[cat].today += delta   // сегодня по категории
  state.focus.categories[cat].week += delta    // неделя по категории
  state.focus.todaySeconds += delta            // сегодня всего
  state.focus.weeklySeconds += delta           // неделя всего

    // === СВЯЗЬ С SEONIK ===
  // Если время заработано в категории «Seonik», оно автоматически
  // засчитывается в трекер Seonik: после 17:00 — в вечерний час, иначе — в дневной.
  if (cat === 'Seonik') {
    if (!state.seonik) state.seonik = { eveningTarget: 60, dayTarget: 60, daySplit: 30, history: {} }
    if (!state.seonik.history) state.seonik.history = {}
    const key = dateKey(new Date())
    if (!state.seonik.history[key]) state.seonik.history[key] = { evening: 0, day: 0 }
    const slot = new Date().getHours() >= 17 ? 'evening' : 'day'
    state.seonik.history[key][slot] += Math.round(delta / 60)   // в трекере храним минуты
    console.log(`👦 Seonik: +${Math.round(delta / 60)} мин (${slot})`)
  }

  saveState()        // отложенная запись в Supabase (debounce внутри state.js)
  updateStatsUI()    // мгновенное обновление интерфейса
}

// Фиксирует прошедшее время сессии БЕЗ двойного учёта.
// Пример: работала 8 сек -> пауза (записали 8), продолжила до 21 сек ->
// пауза again: elapsed = 21, saved = 8, значит записываем только 21 - 8 = 13.
function bankElapsed() {
  const elapsed = totalSeconds - remainingSeconds   // сколько всего прошло
  const delta = elapsed - savedSeconds              // сколько ещё НЕ записано
  if (delta > 0) {
    bankSeconds(delta)
    savedSeconds = elapsed
    console.log(`💾 Сохранено ${formatTime(delta)} (${state.focus.currentCategory})`)
  }
}

// === СТАТИСТИКА ЗА НЕДЕЛЮ ===
// Рисует цветные полоски по категориям: название, доля, точное время.
function renderCategories() {
  ensureSeconds()
  const total = state.focus.weeklySeconds || 1   // || 1 — защита от деления на ноль
  const cats = Object.entries(state.focus.categories)
    .filter(([, v]) => v.week > 0)               // пустые категории не показываем
    .sort((a, b) => b[1].week - a[1].week)       // самые "работающие" сверху

  if (!cats.length) return '<div style="opacity:.7;font-size:13px;">На этой неделе пока нет записей. Запусти таймер!</div>'

  const colors = ['#B6D98C', '#C98FD3', '#E8D5B7', '#8FB8C9', '#D4A5A5', '#A5B4D4']
  return cats.map(([name, val], i) => {
    const pct = Math.round((val.week / total) * 100)   // доля категории в неделе
    return `
      <div class="cat-stat-row">
        <div class="cat-stat-name">${name}</div>
        <div class="cat-stat-bar"><div class="cat-stat-fill" style="width:${pct}%;background:${colors[i % colors.length]}"></div></div>
        <div class="cat-stat-time" style="min-width:120px;text-align:right;white-space:nowrap;font-weight:700;font-size:12px;">${formatTime(val.week)}</div>
      </div>`
  }).join('')
}

// Обновляет ТОЛЬКО цифры статистики, не пересобирая карточку целиком.
// Важно: если пересобрать всю карточку во время работы таймера,
// круг и цифры отсчёта сбросятся к начальным значениям.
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
// Цифры mm:ss + белое кольцо прогресса (SVG stroke-dashoffset).
function updateDisplay() {
  // Если сессии нет (total = 0) — показываем стандартные 25:00
  const secs = totalSeconds > 0 ? remainingSeconds : 1500
  const m = Math.floor(secs / 60), s = secs % 60
  const timeEl = document.getElementById('timerTime')
  const ring = document.getElementById('timerProgress')
  if (timeEl) timeEl.innerText = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`

  if (ring) {
    // Длина окружности при r=90: 2 * PI * 90 ≈ 565.48 (совпадает со stroke-dasharray в HTML)
    const c = 2 * Math.PI * 90
    // Чем меньше осталось, тем больше offset — кольцо "съедается" по часовой
    ring.style.strokeDashoffset = totalSeconds > 0 ? c * (1 - remainingSeconds / totalSeconds) : 0
  }

  const label = document.getElementById('timerLabel')
  if (label) label.innerText = paused ? 'ПАУЗА' : 'МИНУТ ИДЁТ'
}

// Меняет иконку центральной кнопки: пауза (две полоски) / play (треугольник)
function updatePauseButton() {
  const btn = document.getElementById('pauseBtn')
  if (!btn) return
  btn.innerHTML = paused
    ? '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"/></svg>'
    : '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
  btn.title = paused ? 'Продолжить' : 'Пауза'
}

// === УПРАВЛЕНИЕ ТАЙМЕРОМ ===

// Запуск новой сессии на mins минут (кнопки 25 / 45 / 60).
export function startTimer(mins) {
  bankElapsed()              // если шла другая сессия — сначала фиксируем её время
  clearInterval(intervalId)  // на всякий случай гасим старый отсчёт

  totalSeconds = mins * 60
  remainingSeconds = totalSeconds
  savedSeconds = 0           // новая сессия — ещё ничего не записано
  running = true
  paused = false

  // 🔑 Запоминаем момент окончания по реальному времени
  sessionEndTime = Date.now() + totalSeconds * 1000
  pauseTimestamp = null

  updateDisplay()
  updatePauseButton()
  intervalId = setInterval(tick, 1000)   // тик раз в секунду

  musicSetTimerActive(true)  // сообщаем плееру: идёт фокус-сессия
  musicStart()               // и запускаем музыку, если плейлист не пуст
}

// Один тик отсчёта (вызывается setInterval'ом)
function tick() {
  if (!sessionEndTime) return

  const now = Date.now()
  const realRemaining = Math.max(0, Math.round((sessionEndTime - now) / 1000))

  // Если реальное время сильно отличается от отображаемого (>2 сек) — корректируем
  if (Math.abs(realRemaining - remainingSeconds) > 2) {
    remainingSeconds = realRemaining
    console.log(`⏱ Синхронизация: отображалось ${remainingSeconds}, реально ${realRemaining}`)
  } else {
    remainingSeconds--
  }

  updateDisplay()
  if (remainingSeconds <= 0) completeTimer()   // время вышло — завершаем
}

// Пауза / продолжить.
export function togglePause() {
  if (!running) return       // нечего pauses-ить, если таймер не запущен
  paused = !paused

  if (paused) {
    clearInterval(intervalId)  // останавливаем отсчёт
    bankElapsed()              // фиксируем заработанные секунды
    pauseTimestamp = Date.now()  // 🔑 запоминаем, когда остановили
    musicPause()               // музыка затихает вместе с таймером
  } else {
    // 🔑 Сдвигаем время окончания на длительность паузы
    if (pauseTimestamp && sessionEndTime) {
      const pauseDuration = Date.now() - pauseTimestamp
      sessionEndTime += pauseDuration
    }
    pauseTimestamp = null
    intervalId = setInterval(tick, 1000)  // продолжаем с того же места
    musicResume()                         // музыка возвращается
  }

  updateDisplay()
  updatePauseButton()
}

// Полная остановка: фиксируем время, сбрасываем круг к 25:00,
// музыка выключается совсем (требование продукта).
export function stopTimer() {
  bankElapsed()
  clearInterval(intervalId)
  intervalId = null
  running = false
  paused = false
  totalSeconds = 0
  remainingSeconds = 0
  savedSeconds = 0
  sessionEndTime = null
  pauseTimestamp = null

  updateDisplay()
  updatePauseButton()
  updateStatsUI()

  musicSetTimerActive(false)
  musicStop()
}

// Естественное завершение сессии (отсчёт дошёл до нуля).
function completeTimer() {
  bankElapsed()              // записываем остаток, если что-то не было записано
  clearInterval(intervalId)
  intervalId = null
  const done = totalSeconds  // запоминаем длительность для поздравления

  running = false
  paused = false
  totalSeconds = 0
  remainingSeconds = 0
  savedSeconds = 0
  sessionEndTime = null
  pauseTimestamp = null

  updateDisplay()
  updatePauseButton()
  updateStatsUI()

  musicSetTimerActive(false)
  musicStop()                // сессия закончилась — музыка выключается

  alert(`✨ Отлично! +${formatTime(done)} в фокусе (${state.focus.currentCategory})`)
}

// === РУЧНОЕ ДОБАВЛЕНИЕ ВРЕМЕНИ ===
// Для случаев "работала без таймера" — модалка с кнопками +5/+10/... и своим числом.

export function openManualModal() {
  const m = document.getElementById('manualModal')
  if (m) m.classList.add('active')
}

// Закрывает модалку: по клику на подложку (e.target === overlay) или по кнопке "Отмена" (без e)
export function closeManualModal(e) {
  if (!e || e.target.id === 'manualModal') {
    const m = document.getElementById('manualModal')
    if (m) m.classList.remove('active')
  }
}

// Кнопки +5/+10/+15/+20/+30: минуты переводим в секунды и сразу в статистику
export function addManualTime(mins) {
  bankSeconds(mins * 60)
  closeManualModal()
}

// Поле "или введи своё число": читаем, проверяем, добавляем
export function addCustomManualTime() {
  const input = document.getElementById('manualMinutes')
  const mins = parseInt(input.value, 10)
  if (mins > 0) { addManualTime(mins); input.value = '' }
}

// === РЕНДЕР КАРТОЧКИ ФОКУСА ===
// Собирает HTML карточки таймера + модалку и навешивает обработчики.
// Вызывается из main.js после загрузки данных.
export function renderTimer() {
  ensureSeconds()
  const container = document.getElementById('timer-container')
  if (!container) return

  const categories = Object.keys(state.focus.categories)
  const current = state.focus.currentCategory

  container.innerHTML = `
    <div class="focus-card">
      <!-- Шапка карточки: название + сколько сегодня в фокусе -->
      <div class="card-header">
        <div>
          <div class="card-label">02 · Таймер фокуса</div>
          <div class="card-title">Глубокая работа</div>
        </div>
        <div class="card-subtitle" id="focusToday"></div>
      </div>

      <!-- Выбор категории: куда записывать заработанное время -->
      <div style="margin-bottom:20px;">
        <select id="focusCategory" class="focus-select">
          ${categories.map(c => `<option value="${c}" ${c === current ? 'selected' : ''}>${c}</option>`).join('')}
        </select>
      </div>

      <!-- Круговой таймер: фон-кольцо + кольцо прогресса + цифры поверх -->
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

      <!-- Транспорт: стоп / пауза-продолжить / вручную -->
      <div class="timer-controls">
        <button class="timer-btn timer-btn-stop" id="btnStop" title="Стоп">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
        </button>
        <button class="timer-btn timer-btn-pause" id="pauseBtn" title="Пауза"></button>
        <button class="timer-btn timer-btn-add" id="btnManual">+ Вручную</button>
      </div>

      <!-- Быстрый запуск сессии: data-start читается обработчиком ниже -->
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px;justify-content:center;">
        <button class="btn btn-light btn-small" data-start="25">🍅 25 мин</button>
        <button class="btn btn-accent btn-small" data-start="45">🎯 45 мин</button>
        <button class="btn btn-small" data-start="60">⏳ 60 мин</button>
      </div>

      <!-- Статистика недели: общая цифра + полоски по категориям -->
      <div style="margin-top:24px;padding-top:20px;border-top:1px solid rgba(255,255,255,.2);">
        <div class="card-label" style="margin-bottom:12px;">ВРЕМЯ В ФОКУСЕ · ЭТА НЕДЕЛЯ</div>
        <div class="card-title" style="font-size:32px;margin-bottom:14px;" id="focusWeekTotal"></div>
        <div id="focusCategoriesStats"></div>
      </div>
    </div>

    <!-- Модалка ручного добавления времени (скрыта, пока нет .active) -->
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
    </div>`

  // --- Обработчики (addEventListener вместо onclick в HTML: чище и без window-глобалов) ---

  // Смена категории — сразу сохраняем выбор в облако
  document.getElementById('focusCategory').addEventListener('change', e => {
    state.focus.currentCategory = e.target.value
    saveState()
  })

  document.getElementById('btnStop').addEventListener('click', stopTimer)
  document.getElementById('pauseBtn').addEventListener('click', togglePause)
  document.getElementById('btnManual').addEventListener('click', openManualModal)
  document.getElementById('btnCancel').addEventListener('click', () => closeManualModal())
  document.getElementById('btnCustomAdd').addEventListener('click', addCustomManualTime)
  document.getElementById('manualModal').addEventListener('click', closeManualModal)  // клик по подложке закрывает

  // Кнопки быстрого запуска: минуты берём из data-атрибута
  container.querySelectorAll('[data-start]').forEach(b =>
    b.addEventListener('click', () => startTimer(parseInt(b.dataset.start, 10))))

  // Кнопки модалки +5/+10/...: минуты берём из data-атрибута
  container.querySelectorAll('[data-add]').forEach(b =>
    b.addEventListener('click', () => addManualTime(parseInt(b.dataset.add, 10))))

  // Первичная отрисовка цифр, кольца и иконки паузы
  updateStatsUI()
  updateDisplay()
  updatePauseButton()
}

// === СОВМЕСТИМОСТЬ СО СТАРЫМ ИМПОРТОМ В main.js ===
// Раньше main.js передавал пользователя сюда; теперь userId живёт в state.js.
// Оставляем функцию-мост, чтобы старые импорты не ломались.
export function setCurrentUser(user) {
  if (user) setCurrentUserId(user.id)
}
// === ЗАПУСК ТАЙМЕРА С ВЫБРАННОЙ КАТЕГОРИЕЙ ===
// Вызывается из seonik.js: ставим категорию и стартуем сессию.
export function startTimerAs(category, mins) {
  ensureSeconds()
  if (!state.focus.categories[category]) state.focus.categories[category] = { today: 0, week: 0 }
  state.focus.currentCategory = category
  const sel = document.getElementById('focusCategory')
  if (sel) sel.value = category
  startTimer(mins)
}