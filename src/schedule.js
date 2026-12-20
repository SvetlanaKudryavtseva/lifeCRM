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
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .in('status', ['pending', 'in_progress'])
      .order('scheduled_date', { ascending: true });

    if (error) {
      console.error('❌ Ошибка Supabase:', error.message);
      return [];
    }

    const filteredTasks = (data || []).filter(task => {
      const taskDateKey = task.scheduled_date || dateKey(new Date(task.created_at));
      const matchesDate = taskDateKey === key;
      const matchesStatus = ['pending', 'in_progress'].includes(task.status);
      return matchesDate && matchesStatus;
    }).map(task => ({
      id: task.id,
      title: task.title,
      time: task.scheduled_date ? '09:00' : (task.created_at ? new Date(task.created_at).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : ''),
      done: false,
      date: key,
      isSeonik: false,
      isAi: true,
      sourceUrl: task.source_url
    }));

    return filteredTasks;
  } catch (err) {
    console.error('💥 Критическая ошибка в getAiTasksForDate:', err);
    return [];
  }
}

// === 2.1 ПОЛУЧЕНИЕ ВЫПОЛНЕННЫХ ЗАДАЧ ИЗ SUPABASE (ЗА ВЕСЬ ПЕРИОД) ===
async function getCompletedAiTasks() {
  console.log('🔍 [getCompletedAiTasks] Загружаем историю выполненных задач...');
  
  try {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('status', 'done')
      .order('completed_at', { ascending: false }); // Сначала самые свежие

    if (error) {
      console.error('❌ Ошибка Supabase при загрузке выполненных задач:', error.message);
      return [];
    }

    return (data || []).map(task => ({
      id: task.id,
      title: task.title,
      // Показываем дату выполнения или планирования
      time: task.completed_at ? new Date(task.completed_at).toLocaleDateString('ru-RU') : (task.scheduled_date || ''),
      done: true,
      date: task.scheduled_date || dateKey(new Date(task.created_at)),
      isSeonik: false,
      isAi: true,
      completed_at: task.completed_at
    }));
  } catch (err) {
    console.error('💥 Критическая ошибка в getCompletedAiTasks:', err);
    return [];
  }
}

// === 2.2 ПОЛУЧЕНИЕ ЛОКАЛЬНЫХ ВЫПОЛНЕННЫХ ЗАДАЧ ===
function getLocalCompletedTasks() {
  return (state.schedule.tasks || []).filter(t => t.done).map(t => ({
    ...t,
    isAi: false
  }));
}

// === 3. ОСНОВНОЙ РЕНДЕР (ТЕПЕРЬ ASYNC) ===
export async function renderSchedule() {
  root = document.getElementById('schedule-container')
  if (!root) return

  const mode = state.schedule.mode || 'time'
  const viewDate = state.schedule.viewDate || todayKey()

  // 1. Проверяем, включен ли режим просмотра выполненных задач
  const showCompleted = state.schedule.showCompleted || false;
  let allTasks = [];

  if (showCompleted) {
    // РЕЖИМ "ВЫПОЛНЕННЫЕ": собираем все завершённые задачи за весь период
    const localDone = getLocalCompletedTasks();
    const aiDone = await getCompletedAiTasks();
    
    // Объединяем и сортируем по дате выполнения (сначала новые)
    allTasks = [...localDone, ...aiDone].sort((a, b) => {
      const dateA = b.completed_at || b.date;
      const dateB = a.completed_at || a.date;
      return dateA.localeCompare(dateB);
    });
  } else {
    // ОБЫЧНЫЙ РЕЖИМ: задачи на выбранный день (viewDate)
    const localTasks = getLocalTasksForDate(viewDate);
    const aiTasks = await getAiTasksForDate(viewDate);
    
    allTasks = [...localTasks, ...aiTasks].sort((a, b) => {
      const timeA = a.time || '23:59';
      const timeB = b.time || '23:59';
      return timeA.localeCompare(timeB);
    });
  }

  const doneCount = allTasks.filter(t => t.done).length;
  // В режиме "Выполненные" просроченных задач быть не должно
  const overdue = showCompleted ? 0 : allTasks.filter(t => !t.done && t.date < todayKey()).length;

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
          <!-- Кнопка показа полного плана в модальном окне -->
          <button class="sc-btn new-year-seed-btn" id="scShowNYPlan" title="Показать весь план подготовки" style="margin-right: 8px; font-size: 0.85em; padding: 4px 8px;">
            🎄 Весь план
          </button>
          
          <button class="sc-mode-btn ${mode === 'list' ? 'active' : ''}" data-mode="list">Список</button>
          <button class="sc-mode-btn ${mode === 'time' ? 'active' : ''}" data-mode="time">По времени</button>
          
          <!-- НОВАЯ КНОПКА: Переключатель просмотра выполненных задач -->
          <button class="sc-mode-btn ${state.schedule.showCompleted ? 'active' : ''}" id="scToggleCompleted" style="margin-left: 8px;">
            ✅ Выполненные
          </button>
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
          <!-- Модалка переноса задачи (ваша существующая) -->
          <div class="sc-modal" id="scMoveModal">
            <!-- ... ваш существующий код модалки переноса ... -->
          </div>

          <!-- НОВАЯ МОДАЛКА: Полный план подготовки к Новому году -->
          <div class="sc-modal" id="scNYModal">
            <div class="sc-modal-card" style="max-width: 500px; max-height: 80vh; overflow-y: auto;">
              <div class="sc-modal-title">🎄 Полный план подготовки к Новому году</div>
              <div id="scNYModalContent" style="text-align: left; margin: 16px 0; font-size: 0.9em;">
                ⏳ Загрузка плана...
              </div>
              <button class="sc-btn" id="scNYModalClose" style="width: 100%;">Закрыть</button>
            </div>
          </div>
        `).join('') : '<li class="sc-empty">Пока пусто. Добавь первую задачу кнопкой «＋».</li>'}
      </ul>

      ${!showCompleted ? `
      <div class="sc-add">
        ${mode === 'time' ? '<input class="sc-input sc-time-input" id="scTime" placeholder="14:00" type="time">' : ''}
        <input class="sc-input sc-title-input" id="scTitle" placeholder="Название задачи…" maxlength="100">
        <button class="sc-btn primary" id="scAdd">＋</button>
      </div>` : '<div class="sc-sub" style="text-align:center; padding: 10px; color: #666;">Это архив выполненных задач. Чтобы добавить новую, выключите этот режим.</div>'}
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

    // === ОБРАБОТЧИК: Переключение режима "Выполненные" ===
  const toggleCompletedBtn = root.querySelector('#scToggleCompleted');
  if (toggleCompletedBtn) {
    toggleCompletedBtn.addEventListener('click', () => {
      state.schedule.showCompleted = !state.schedule.showCompleted;
      saveState();
      renderSchedule(); // Перерисовываем интерфейс
    });
  }

  // === ОБРАБОТЧИК: Показ полного плана Нового года ===
  const showNYPlanBtn = root.querySelector('#scShowNYPlan');
  if (showNYPlanBtn) {
    showNYPlanBtn.addEventListener('click', async () => {
      const modal = root.querySelector('#scNYModal');
      const content = root.querySelector('#scNYModalContent');
      
      modal.classList.add('show');
      content.innerHTML = '⏳ Загрузка плана...';

      // Запрашиваем все задачи с 19 по 31 декабря 2026 года
      const { data, error } = await supabase
        .from('tasks')
        .select('*')
        .gte('scheduled_date', '2026-12-19')
        .lte('scheduled_date', '2026-12-31')
        .order('scheduled_date', { ascending: true });

      if (error || !data) {
        content.innerHTML = '❌ Ошибка загрузки плана. Проверьте консоль.';
        console.error(error);
        return;
      }

      if (data.length === 0) {
        content.innerHTML = '<div style="text-align:center; padding: 20px;">Задач пока нет.<br>Нажмите кнопку ниже, чтобы сгенерировать план.</div><button class="sc-btn primary" id="scGenerateNY" style="width:100%; margin-top:10px;">🎄 Сгенерировать план</button>';
        
        // Если план пуст, даём возможность его создать
        const genBtn = root.querySelector('#scGenerateNY');
        if (genBtn) {
          genBtn.addEventListener('click', async () => {
             // Импортируйте и вызовите вашу функцию addNewYearTasksToSupabase здесь, 
             // либо просто перезагрузите страницу после ручного добавления
             alert('Пожалуйста, используйте функцию добавления из utils, или обновите этот блок.');
          });
        }
      } else {
        // Формируем красивый список
        const html = data.map(t => `
          <div style="padding: 10px 0; border-bottom: 1px solid #eee; display: flex; justify-content: space-between; align-items: flex-start;">
            <div style="flex: 1;">
              <div style="font-weight: bold; font-size: 0.85em; color: #888; margin-bottom: 4px;">
                📅 ${new Date(t.scheduled_date + 'T12:00:00').toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })}
              </div>
              <div style="font-weight: 600; font-size: 0.95em;">${esc(t.title)}</div>
              ${t.description ? `<div style="font-size: 0.85em; color: #666; margin-top: 4px; line-height: 1.4;">${esc(t.description)}</div>` : ''}
            </div>
            <span style="font-size: 1.2em; margin-left: 10px; flex-shrink: 0;" title="${t.status === 'done' ? 'Выполнено' : 'В ожидании'}">
              ${t.status === 'done' ? '✅' : '⏳'}
            </span>
          </div>
        `).join('');
        
        content.innerHTML = html;
      }
    });
  }

  // === ОБРАБОТЧИК: Закрытие модалки плана ===
  const closeNYModalBtn = root.querySelector('#scNYModalClose');
  if (closeNYModalBtn) {
    closeNYModalBtn.addEventListener('click', () => {
      root.querySelector('#scNYModal').classList.remove('show');
    });
  }
  
  // Закрытие по клику вне модалки
  const nyModal = root.querySelector('#scNYModal');
  if (nyModal) {
    nyModal.addEventListener('click', e => {
      if (e.target.id === 'scNYModal') nyModal.classList.remove('show');
    });
  }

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