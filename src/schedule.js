// ============================================================
//  schedule.js — ПЛАН НА СЕГОДНЯ + ПЕРЕНОС ЗАДАЧ + AI-АГЕНТ
//  Два режима: «Список» и «По времени».
//  Каждая задача привязана к дате, можно переносить на любой день.
//  Навигация по дням: стрелки назад/вперёд, кнопка "сегодня".
//  ИНТЕГРАЦИЯ: Подгружает задачи из Supabase, созданные AI-агентом.
// ============================================================

import { addNewYearTasksToSupabase } from './utils/seedNewYearTasks.js'
import { state, saveState, dateKey, addDays } from './state.js'
import { supabase } from './services/supabase.js' // <-- ПРОВЕРЬТЕ ЭТОТ ПУТЬ!
import './schedule.css'

let root = null
let els = {}

// === ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ ===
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

// === 1. ПОЛУЧЕНИЕ ЛОКАЛЬНЫХ ЗАДАЧ (Seonik и ручные) ===
function getLocalTasksForDate(key) {
  if (!state.schedule.tasks) {
    state.schedule.tasks = []
    saveState()
  }
  const tasks = (state.schedule.tasks || []).filter(t => t.date === key)
  
  // === АВТОЗАДАЧА SEONIK ===
  const d = new Date(key + 'T12:00:00')
  const dayOfWeek = d.getDay() // 0=вс, 1=пн, ..., 6=сб
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6
  
  const seonikTitle = isWeekend ? 'Seonik — 1 час утром' : 'Seonik — 1 час вечером'
  const seonikTime = isWeekend ? '09:00' : '19:00'
  const seonikSlot = isWeekend ? 'day' : 'evening'
  
  let seonikTask = tasks.find(t => t.isSeonik && t.date === key)
  
  if (!seonikTask) {
    seonikTask = {
      id: 'seonik-' + key,
      title: seonikTitle,
      time: seonikTime,
      done: false,
      date: key,
      isSeonik: true,
      slot: seonikSlot,
      isAi: false // Помечаем как локальную
    }
    state.schedule.tasks.push(seonikTask)
    saveState()
  } else if (seonikTask.title !== seonikTitle || seonikTask.time !== seonikTime) {
    seonikTask.title = seonikTitle
    seonikTask.time = seonikTime
    seonikTask.slot = seonikSlot
    saveState()
  }
  
  // Возвращаем задачи, помеченные как локальные
  return tasks.map(t => ({ ...t, isAi: false }))
}

// === 2. ПОЛУЧЕНИЕ ЗАДАЧ ИЗ SUPABASE (AI-АГЕНТ) ===
async function getAiTasksForDate(key) {
  console.log('🔍 [getAiTasksForDate] Запрошенная дата:', key);
  
  try {
    console.log('📡 Отправляю запрос в Supabase...');
    
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .in('status', ['pending', 'in_progress'])
      .order('scheduled_date', { ascending: true }); // Сортируем по запланированной дате

    if (error) {
      console.error('❌ Ошибка Supabase:', error.message);
      return [];
    }

    console.log('📥 Всего получено активных задач:', data?.length || 0);

    // Фильтруем задачи по ЗАПЛАНИРОВАННОЙ дате (scheduled_date)
    const filteredTasks = (data || []).filter(task => {
      // Если у задачи есть scheduled_date, используем её. 
      // Если нет (старые задачи), используем дату создания (created_at) как запасной вариант.
      const taskDateKey = task.scheduled_date || dateKey(new Date(task.created_at));
      
      const matchesDate = taskDateKey === key;
      const matchesStatus = ['pending', 'in_progress'].includes(task.status);
      
      return matchesDate && matchesStatus;
    }).map(task => ({
      id: task.id,
      title: task.title,
      // Если есть scheduled_date, показываем её, иначе время создания
      time: task.scheduled_date ? '09:00' : (task.created_at ? new Date(task.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : ''),
      done: false,
      date: key,
      isSeonik: false,
      isAi: true,
      sourceUrl: task.source_url
    }));

    console.log('✅ После фильтрации на дату', key, 'осталось задач:', filteredTasks.length);
    return filteredTasks;

  } catch (err) {
    console.error('💥 Критическая ошибка в getAiTasksForDate:', err);
    return [];
  }
}

// === 3. ОСНОВНОЙ РЕНДЕР (ТЕПЕРЬ ASYNC) ===
export async function renderSchedule() {
  root = document.getElementById('schedule-container')
  if (!root) return

  const mode = state.schedule.mode || 'time'
  const viewDate = state.schedule.viewDate || todayKey()

  // 1. Получаем локальные задачи
  const localTasks = getLocalTasksForDate(viewDate)
  
  // 2. Получаем задачи из Supabase
  const aiTasks = await getAiTasksForDate(viewDate)

  // 3. Объединяем и сортируем по времени
  const allTasks = [...localTasks, ...aiTasks].sort((a, b) => {
    const timeA = a.time || '23:59'
    const timeB = b.time || '23:59'
    return timeA.localeCompare(timeB)
  })

  const doneCount = allTasks.filter(t => t.done).length
  const overdue = allTasks.filter(t => !t.done && t.date < todayKey()).length

  // 4. Отрисовываем HTML
  root.innerHTML = `
    <section class="sc-card">
      <div class="sc-top">
        <div class="sc-titlewrap">
          <span class="sc-badge">📋</span>
          <div>
            <div class="sc-kicker">05 · План на день</div>
            <h2 class="sc-title">Задачи дня</h2>
          </div>
        </div>
        <div class="sc-mode">
          <!-- ДОБАВЛЕНО: Кнопка для разового запуска загрузки задач -->
          <button class="sc-btn new-year-seed-btn" id="scSeedNewYear" title="Загрузить план подготовки к Новому году" style="margin-right: 8px; font-size: 0.85em; padding: 4px 8px;">
            🎄 План на НГ
          </button>
          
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
        <i class="sc-bar" style="width: ${allTasks.length ? (doneCount / allTasks.length * 100) : 0}%"></i>
      </div>
      <div class="sc-sub">
        ${doneCount} из ${allTasks.length} выполнено
        ${overdue > 0 ? `<span class="sc-overdue">⚠ ${overdue} просрочено</span>` : ''}
      </div>

      <ul class="sc-list">
        ${allTasks.length ? allTasks.map(t => `
          <li class="sc-task ${t.done ? 'done' : ''} ${t.isSeonik ? 'seonik' : ''} ${t.isAi ? 'ai-task' : ''} ${t.date < todayKey() && !t.done ? 'overdue' : ''}" 
              data-id="${t.id}" data-is-ai="${t.isAi}">
            
            ${mode === 'time' && t.time ? `<span class="sc-time">${esc(t.time)}</span>` : ''}
            <input class="sc-check" type="checkbox" ${t.done ? 'checked' : ''} data-check="${t.id}">
            
            <span class="sc-title-text">
              ${t.isAi ? '<span class="sc-ai-badge" title="Задача от AI-агента">🤖</span> ' : ''}
              ${esc(t.title)}
            </span>
            
            ${t.sourceUrl ? `<a href="${t.sourceUrl}" target="_blank" class="sc-source-link" title="Открыть источник">🔗</a>` : ''}
            
            <div class="sc-actions">
              ${!t.isSeonik && !t.isAi ? `<button class="sc-move" data-move="${t.id}" title="Перенести на другой день">📅</button>` : ''}
              ${!t.isSeonik ? `<button class="sc-del" data-del="${t.id}" title="Удалить/Отменить">×</button>` : '<span class="sc-seonik-badge">👦</span>'}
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

  // Сохраняем ссылки на элементы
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

  // === ОБРАБОТЧИКИ СОБЫТИЙ ===
  
  // Переключатель режимов
  els.modeBtns.forEach(b => b.addEventListener('click', () => {
    state.schedule.mode = b.dataset.mode
    saveState()
    renderSchedule()
  }))

  
  // === ДОБАВЛЕНО: Обработчик для кнопки загрузки новогодних задач ===
  const seedBtn = root.querySelector('#scSeedNewYear')
  if (seedBtn) {
    seedBtn.addEventListener('click', async () => {
      seedBtn.disabled = true
      seedBtn.textContent = '⏳ Загрузка...'
      
      const result = await addNewYearTasksToSupabase()
      
      if (result.success) {
        alert(`✅ Отлично! В базу добавлено ${result.data.length} задач.\n\nПереключите дни в календаре (стрелками), чтобы увидеть их в списке (19–30 декабря)!`)
        renderSchedule() // Обновляем интерфейс
      } else {
        console.error('Ошибка при загрузке:', result.error)
        alert('❌ Что-то пошло не так. Проверьте консоль разработчика (F12).')
      }
      
      seedBtn.disabled = false
      seedBtn.textContent = '🎄 План на НГ'
    })
  }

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

  // Добавление задачи (локальной)
  els.add.addEventListener('click', () => addTask(viewDate))
  els.title.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(viewDate) })
  if (els.time) els.time.addEventListener('keydown', e => { if (e.key === 'Enter') addTask(viewDate) })

  // Делегирование: чекбоксы (с определением isAi)
  els.list.addEventListener('change', e => {
    const c = e.target.closest('[data-check]')
    if (c) {
      const li = c.closest('li')
      const isAi = li.dataset.isAi === 'true'
      toggleTask(c.dataset.check, isAi)
    }
  })
  
  // Делегирование: удаление и перенос
  els.list.addEventListener('click', e => {
    const d = e.target.closest('[data-del]')
    if (d) {
      const li = d.closest('li')
      const isAi = li.dataset.isAi === 'true'
      deleteTask(d.dataset.del, isAi)
    }
    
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
  const li = root.querySelector(`li[data-id="${id}"]`)
  const isAi = li && li.dataset.isAi === 'true'
  
  // Запрещаем перенос задач от AI-агента
  if (isAi) {
    alert('Задачи от AI-агента имеют строгий дедлайн в 1 день и не подлежат переносу. Вы можете только выполнить или отменить их.')
    return
  }
  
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
    date: viewDate,
    isAi: false
  }

  state.schedule.tasks.push(task)
  saveState()
  renderSchedule()
  els.title.value = ''
  if (els.time) els.time.value = ''
  els.title.focus()
}

// === ОБНОВЛЁННАЯ ФУНКЦИЯ ПЕРЕКЛЮЧЕНИЯ (РАБОТАЕТ И С SUPABASE) ===
async function toggleTask(id, isAi) {
  if (isAi) {
    // 1. Получаем задачу из Supabase, чтобы узнать её news_id
    const { data: taskData, error: taskError } = await supabase
      .from('tasks')
      .select('news_id')
      .eq('id', id)
      .single();
    
    if (taskError) {
      console.error('❌ Не удалось получить задачу:', taskError.message);
      alert('Не удалось получить данные задачи.');
      return;
    }
    
    // 2. Меняем статус задачи на 'done'
    const { error: taskUpdateError } = await supabase
      .from('tasks')
      .update({ 
        status: 'done',
        completed_at: new Date().toISOString()
      })
      .eq('id', id);
    
    if (taskUpdateError) {
      console.error('❌ Ошибка обновления задачи:', taskUpdateError.message);
      alert('Не удалось сохранить выполнение задачи.');
      return;
    }
    
    // 3. Если у задачи есть связанная новость — меняем её статус на 'approved'
    if (taskData && taskData.news_id) {
      const { error: newsUpdateError } = await supabase
        .from('news_queue')
        .update({ status: 'approved' })
        .eq('id', taskData.news_id);
      
      if (newsUpdateError) {
        console.error('❌ Ошибка обновления новости:', newsUpdateError.message);
      } else {
        console.log('✅ Новость переведена в статус "approved" и готова к публикации в ВК');
      }
    }
    
    // 4. Перерисовываем список задач
    renderSchedule();
  } else {
    // Локальная логика (Seonik и обычные задачи) — без изменений
    const t = state.schedule.tasks.find(x => x.id === id);
    if (t) {
      t.done = !t.done
      
      if (t.isSeonik) {
        if (!state.seonik) state.seonik = { eveningTarget: 60, dayTarget: 60, daySplit: 30, history: {} }
        if (!state.seonik.history) state.seonik.history = {}
        if (!state.seonik.history[t.date]) state.seonik.history[t.date] = { evening: 0, day: 0 }
        
        const slot = t.slot || 'evening'
        if (t.done) {
          state.seonik.history[t.date][slot] += 60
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
}

// === ОБНОВЛЁННАЯ ФУНКЦИЯ УДАЛЕНИЯ (РАБОТАЕТ И С SUPABASE) ===
async function deleteTask(id, isAi) {
  if (isAi) {
    // Отменяем задачу в Supabase (меняем статус, а не удаляем физически)
    const { error } = await supabase
      .from('tasks')
      .update({ status: 'cancelled' })
      .eq('id', id)
    
    if (error) {
      console.error('❌ Ошибка отмены задачи в Supabase:', error.message)
    } else {
      renderSchedule()
    }
  } else {
    // Локальное удаление
    state.schedule.tasks = state.schedule.tasks.filter(t => t.id !== id)
    saveState()
    renderSchedule()
  }
}