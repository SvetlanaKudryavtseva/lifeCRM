import { sb } from './supabase.js'

// === ДАННЫЕ ПО УМОЛЧАНИЮ ===
export const defaultState = {
    user: { name: "Светлана" },
    today: { energy: 3, mood: 4, mainTask: "", daySuccess: "", dayMove: "" },
    schedule: { morning: [], day: [], evening: [] },
    focus: {
        todaySeconds: 0,
        weeklySeconds: 0,
        lastDate: new Date().toDateString(),
        currentCategory: 'Английский 20 мин',
        categories: {
            'Английский 20 мин': { today: 0, week: 0 },
            'Python / PyQt6': { today: 0, week: 0 },
            'Отчёт для приюта': { today: 0, week: 0 },
            'Чтение (право)': { today: 0, week: 0 },
            'Вязание': { today: 0, week: 0 },
            'Другое': { today: 0, week: 0 }
        }
    },
    habits: { list: ["Английский 20 мин", "Python / PyQt6", "Отчёт для приюта", "Чтение (право)", "Вода 2 литра"], history: {} },
    language: { dictionary: [{word:"persistent",trans:"настойчивый",emoji:"🧗‍♀️"},{word:"mechatronics",trans:"мехатроника",emoji:"🤖"}] },
    health: { cycleStart: "", water: 0, lastWaterDate: "" },
    shelter: { logs: [] }, 
    knit: { projects: [] },
    weekGoals: []
}

// Текущее состояние приложения
export let state = JSON.parse(JSON.stringify(defaultState))

let saveTimeout

// === ЗАГРУЗКА ДАННЫХ ===
// === ЗАГРУЗКА ДАННЫХ ===
export async function loadUserData(userId) {
  console.log('⏳ Загрузка данных...')
  
  const { data, error } = await sb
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
    // Первый вход — создаём запись
    await sb.from('user_data').insert({ user_id: userId, data: state })
    console.log('🆕 Создана новая запись в облаке')
  }

  // === МИГРАЦИЯ СТАРЫХ ДАННЫХ (минуты -> секунды) ===
  // Этот блок сработает один раз — когда ты зайдёшь после обновления кода
  if (state.focus.todayMinutes !== undefined) {
    console.log('🔄 Миграция: переводим минуты в секунды...')
    
    state.focus.todaySeconds = (state.focus.todayMinutes || 0) * 60
    state.focus.weeklySeconds = (state.focus.weeklyMinutes || 0) * 60
    
    delete state.focus.todayMinutes
    delete state.focus.weeklyMinutes
    
    // Переводим категории
    Object.values(state.focus.categories).forEach(cat => {
      cat.today = (cat.today || 0) * 60
      cat.week = (cat.week || 0) * 60
    })
    
    // Сохраняем обновлённую структуру
    await sb
      .from('user_data')
      .update({ data: state, updated_at: new Date() })
      .eq('user_id', userId)
    
    console.log('✅ Миграция завершена')
  }

  // === СБРОС НА НОВЫЙ ДЕНЬ ===
  const todayStr = new Date().toDateString()
  
  if (state.focus.lastDate !== todayStr) {
    console.log('🌅 Новый день — сброс дневных счётчиков')
    
    state.focus.lastDate = todayStr
    
    // Обнуляем дневные счётчики (но оставляем недельные!)
    Object.keys(state.focus.categories).forEach(k => {
      state.focus.categories[k].today = 0
    })
    state.focus.todaySeconds = 0
    
    // Сбрасываем задачи и приветствие
    state.today = { energy: 3, mood: 4, mainTask: "", daySuccess: "", dayMove: "" }
    state.schedule = { morning: [], day: [], evening: [] }
    
    // Сохраняем
    await sb
      .from('user_data')
      .update({ data: state, updated_at: new Date() })
      .eq('user_id', userId)
  }

  // Сброс воды на новый день
  if (state.health.lastWaterDate !== todayStr) {
    state.health.water = 0
    state.health.lastWaterDate = todayStr
  }

  return state
}

// === СОХРАНЕНИЕ ДАННЫХ (с задержкой 2 секунды) ===
let currentUserId = null

export function setCurrentUserId(userId) {
  currentUserId = userId
}

export function saveState() {
  if (!currentUserId) {
    console.warn('⚠️ userId не установлен')
    return
  }

  clearTimeout(saveTimeout)
  saveTimeout = setTimeout(async () => {
    const { error } = await sb
      .from('user_data')
      .update({ data: state, updated_at: new Date() })
      .eq('user_id', currentUserId)

    if (error) console.error('Ошибка сохранения:', error)
    else console.log('☁️ Сохранено в облако')
  }, 2000)
}