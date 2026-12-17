// ============================================================
//  main.js — точка входа: авторизация → начальный экран игры → кабинет
//  Кабинет: сайдбар | основная колонка | правый рельс с календарём
// ============================================================

import './pwa.js'
import * as supabase from './services/supabase.js'
import { loadUserData, state, setCurrentUserId, dateKey } from './state.js'
import { ensureLanguage } from './words-store.js'
import { initOffline, hydrateFromMirror, markCloudSaved, syncNow, onStatus } from './offline.js'
import { renderDayStart } from './daystart.js'
import { renderTimer } from './timer.js'
import { renderMusic } from './music.js'
import { renderHabits } from './habits.js'
import { renderSchedule } from './schedule.js'
import { renderSeonik } from './seonik.js'
import { renderEnglish } from './english.js'
import { renderCycle } from './cycle.js'
import { renderIdeas } from './ideas.js'
import { renderCalendar } from './calendar.js'
import { renderSidebar, updateSidebarUser } from './sidebar.js'
import { showWords, hideWords } from './words.js'
import './style.css'
import './layout.css'

let loadedUserId = null

const STATUS_TEXT = {
  cloud: '☁️ сохранено в облаке',
  local: '🟡 правки на устройстве',
  sync: '⏳ синхронизация…',
  offline: '📴 офлайн · локально',
  error: '⚠️ облако недоступно · локально'
}
function paintStatus(s) {
  const chip = document.getElementById('syncChip')
  if (!chip) return
  chip.className = 'sync-chip ' + s
  chip.textContent = STATUS_TEXT[s] || STATUS_TEXT.cloud
}

function showLoginScreen() {
  const app = document.getElementById('app')
  app.innerHTML = `
    <div class="login-screen">
      <div class="login-card">
        <div class="login-logo">sveta<span>*</span></div>
        <div class="login-sub">твой личный журнал</div>
        <button class="btn-github" id="loginBtn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
          <span id="loginLabel">Войти через GitHub</span>
        </button>
        <div class="login-hint" id="loginErr">Данные сохраняются в твоём личном облаке Supabase.<br>Без сети кабинет работает от локальной копии.</div>
      </div>
    </div>`
  document.getElementById('loginBtn').addEventListener('click', async () => {
    const btn = document.getElementById('loginBtn')
    btn.disabled = true
    document.getElementById('loginLabel').textContent = 'Открываю GitHub…'
    try {
      const url = await supabase.loginWithGitHub()
      if (url) window.location.assign(url)
    } catch (e) {
      btn.disabled = false
      document.getElementById('loginLabel').textContent = 'Войти через GitHub'
      document.getElementById('loginErr').textContent = 'Не удалось начать вход: ' + (e.message || e)
    }
  })
}

function renderGreeting() {
  const h = new Date().getHours()
  let greet = 'ДОБРОЙ НОЧИ', sub = 'bonne nuit'
  if (h >= 5 && h < 12) { greet = 'ДОБРОЕ УТРО'; sub = 'bonjour, ma belle' }
  else if (h >= 12 && h < 18) { greet = 'ДОБРЫЙ ДЕНЬ'; sub = 'bon après-midi' }
  else if (h >= 18 && h < 23) { greet = 'ДОБРЫЙ ВЕЧЕР'; sub = 'bonsoir, ma belle' }
  const s = document.getElementById('greetSub'), t = document.getElementById('greetTitle')
  if (s) s.textContent = sub
  if (t) t.textContent = `${greet}, ${(state.user.name || 'Светлана').toUpperCase()}`
}
function renderTopbarDate() {
  const el = document.getElementById('topbarDate')
  if (el) el.textContent = new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })
}

function renderDaySummary() {
  const el = document.getElementById('daySummary')
  if (!el) return
  const today = dateKey(new Date())
  const tasks = (state.schedule?.tasks || []).filter(t => t.date === today)
  const done = tasks.filter(t => t.done).length
  const sn = state.seonik?.history?.[today] || { evening: 0, day: 0 }
  const focusMin = Math.round((state.focus?.todaySeconds || 0) / 60)
  const streak = state.language?.wordsGame?.streak || 0
  const ideas = (state.ideas?.items || []).filter(i => i.status !== 'done').length
  const ds = state.daystart?.days?.[today]
  el.innerHTML = `Сегодня ${new Date().toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' })}:
    в плане <b>${tasks.length}</b> задач${done ? `, закрыто <b>${done}</b>` : ''},
    с Сёником <b>${sn.evening + sn.day} мин</b>,
    в фокусе <b>${focusMin} мин</b>${streak ? `, слова идут <b>${streak}</b> дней подряд` : ''}${ideas ? `, идей в копилке <b>${ideas}</b>` : ''}${ds?.mood ? `, настроение <b>${ds.mood}/5</b>` : ''}.`
}

function showDashboard() {
  ensureLanguage()
  const app = document.getElementById('app')
  app.innerHTML = `
    <div class="dashboard">
      <div id="sidebar-container"></div>
      <header class="topbar">
        <div class="topbar-search"><span>🔍</span><input type="text" placeholder="Поиск: слова, идеи, задачи, тренировки, проекты"></div>
        <div class="topbar-right">
          <div class="sync-chip" id="syncChip">☁️ сохранено в облаке</div>
          <div class="topbar-date" id="topbarDate"></div>
        </div>
      </header>
      <main class="content">
        <div class="col-main">
          <div class="greet-block">
            <div class="greet-sub" id="greetSub">привет</div>
            <h1 class="greet-title" id="greetTitle"></h1>
            <button class="wd-launch-btn" id="openWordsBtn"><span>🇬🇧</span><span>Перезагрузи голову</span></button>
          </div>
          <div class="day-summary" id="daySummary"></div>
          <div id="daystart-container"></div>
          <div id="timer-container"></div>
          <div id="music-container"></div>
          <div id="habits-container"></div>
          <div id="schedule-container"></div>
          <div id="seonik-container"></div>
          <div id="english-container"></div>
          <div id="cycle-container"></div>
          <div id="ideas-container"></div>
        </div>
        <aside class="col-rail" id="rail-container">
          <div id="calendar-container"></div>
        </aside>
      </main>
    </div>`
  renderGreeting()
  renderTopbarDate()
  renderSidebar()
  updateSidebarUser(state.user.name)
  renderDayStart()
  renderTimer()
  renderMusic()
  renderHabits()
  renderSchedule()
  renderSeonik()
  renderEnglish()
  renderCycle()
  renderIdeas()
  renderCalendar()
  renderDaySummary()
  onStatus(paintStatus)
  document.getElementById('openWordsBtn').addEventListener('click', () => showWords())
}

async function handleAuth(session) {
  if (session) {
    if (loadedUserId === session.user.id) return
    loadedUserId = session.user.id
    setCurrentUserId(session.user.id)
    if (navigator.onLine) {
      try {
        await loadUserData(session.user.id)
        markCloudSaved()
      } catch {
        hydrateFromMirror(session.user.id)
      }
    } else {
      hydrateFromMirror(session.user.id)
    }
    supabase.cleanAuthUrl?.()
    showDashboard()
    initOffline(session.user.id)
    showWords()
    if (navigator.onLine) syncNow()
  } else {
    loadedUserId = null
    hideWords()
    showLoginScreen()
  }
}

supabase.onAuthChange(session => { handleAuth(session) })
supabase.getSession().then(session => { supabase.cleanAuthUrl?.(); handleAuth(session) })