import { sb } from './supabase.js'

// === ДАННЫЕ ПО УМОЛЧАНИЮ ===
export const defaultState = {
    user: { name: "Светлана" },
    today: { energy: 3, mood: 4, mainTask: "", daySuccess: "", dayMove: "" },
    schedule: { morning: [], day: [], evening: [] },
    focus: {
    todayMinutes: 0,
    weeklyMinutes: 0,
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
export async function loadUserData(userId) {
    console.log('⏳ Загрузка данных...')

    const { data, error } = await sb
    .from('user_data')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })  // Сначала самые новые
    .limit(1)                                    // Только одна запись
    .single()

    if (data && data.data) {
        state = data.data
        console.log('✅ Данные загружены из облака')
    } else {
    // Первый вход — создаём запись
    await sb.from('user_data').insert({ user_id: userId, data: state })
    console.log('🆕 Создана новая запись в облаке')
    }

  // === МИГРАЦИЯ И СБРОС (если новый день) ===
    const todayStr = new Date().toDateString()

  // Если поле categories отсутствует (старые данные) — создаём его
    if (!state.focus.categories) {
    state.focus.categories = defaultState.focus.categories
    }
    if (!state.focus.currentCategory) {
    state.focus.currentCategory = 'Английский 20 мин'
}

    if (state.focus.lastDate !== todayStr) {
    state.focus.lastDate = todayStr

    // Обнуляем дневные счётчики, но оставляем недельные
    Object.keys(state.focus.categories).forEach(k => {
        state.focus.categories[k].today = 0
    })
    state.focus.todayMinutes = 0

    // Сбрасываем задачи и приветствие на новый день
    state.today = { energy: 3, mood: 4, mainTask: "", daySuccess: "", dayMove: "" }
    state.schedule = { morning: [], day: [], evening: [] }

    console.log('🌅 Новый день — счётчики обнулены')
    }

  // Сброс воды на новый день
    if (state.health.lastWaterDate !== todayStr) {
    state.health.water = 0
    state.health.lastWaterDate = todayStr
    }

    return state
}

// === СОХРАНЕНИЕ ДАННЫХ (с задержкой 2 секунды) ===
export function saveState(userId) {
    if (!userId) return

    clearTimeout(saveTimeout)
    saveTimeout = setTimeout(async () => {
    const { error } = await sb
        .from('user_data')
        .update({ data: state, updated_at: new Date() })
        .eq('user_id', userId)

    if (error) console.error('Ошибка сохранения:', error)
    else console.log('☁️ Сохранено в облако')
    }, 2000)
}