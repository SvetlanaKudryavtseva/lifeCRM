import { loginWithGitHub, logout, onAuthChange, getSession } from './supabase.js'
import { loadUserData, state, setCurrentUserId } from './state.js'
import { renderSidebar, updateSidebarUser } from './sidebar.js'
import { renderTimer } from './timer.js'
import { renderMusic } from './music.js'
import { renderHabits } from './habits.js'
import { renderSchedule } from './schedule.js'
import { renderSeonik } from './seonik.js'
import { renderWords } from './words.js'
import './style.css'

let loadedUserId = null

function showLoginScreen() {
  const app = document.getElementById('app')
  app.innerHTML = `
    <div class="login-screen">
      <div class="login-card">
        <div class="login-logo">sveta<span>*</span></div>
        <div class="login-sub">твой личный журнал</div>
        <button class="btn-github" id="loginBtn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="white"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z"/></svg>
          Войти через GitHub
        </button>
        <div class="login-hint">Данные сохраняются в твоём личном облаке Supabase.<br>Безопасно и приватно.</div>
      </div>
    </div>`
  document.getElementById('loginBtn').addEventListener('click', loginWithGitHub)
}

function renderGreeting() {
  const hour = new Date().getHours()
  let greet = 'ДОБРОЙ НОЧИ', sub = 'bonne nuit'
  if (hour >= 5 && hour < 12) { greet = 'ДОБРОЕ УТРО'; sub = 'bonjour, ma belle' }
  else if (hour >= 12 && hour < 18) { greet = 'ДОБРЫЙ ДЕНЬ'; sub = 'bon après-midi' }
  else if (hour >= 18 && hour < 23) { greet = 'ДОБРЫЙ ВЕЧЕР'; sub = 'bonsoir, ma belle' }
  const subEl = document.getElementById('greetSub')
  const titleEl = document.getElementById('greetTitle')
  if (subEl) subEl.innerText = sub
  if (titleEl) titleEl.innerText = `${greet}, ${state.user.name.toUpperCase()}`
}

function showDashboard() {
  const app = document.getElementById('app')
  app.innerHTML = `
    <div class="dashboard">
      <div id="words-container"></div>
      <div id="sidebar-container"></div>

      <header class="topbar">
        <div class="topbar-search">
          <span>🔍</span>
          <input type="text" placeholder="Поиск: слова, идеи, задачи, тренировки, проекты">
        </div>
        <div class="topbar-date" id="topbarDate"></div>
      </header>
    
      <main class="content">
        <div class="greet-block">
          <div class="greet-sub" id="greetSub">привет</div>
          <h1 class="greet-title" id="greetTitle"></h1>
        </div>

        <!-- Сводка дня (появится на Этапе 2) -->
        <div class="day-summary" id="daySummary"></div>

        <div id="timer-container"></div>
        <div id="music-container"></div>
        <div id="habits-container"></div>
        <div id="schedule-container"></div>
        <div id="seonik-container"></div>
      </main>
    </div>`
  renderWords()
  renderGreeting()
  renderTopbarDate()
  renderSidebar()
  updateSidebarUser(state.user.name)
  renderTimer()
  renderMusic()
  renderHabits()
  renderSchedule()
  renderSeonik()
}

function renderTopbarDate() {
  const d = new Date()
  const days = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота']
  const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']
  const el = document.getElementById('topbarDate')
  if (el) el.textContent = `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]}`
}


async function handleAuth(session) {
  if (session) {
    if (loadedUserId === session.user.id) return
    loadedUserId = session.user.id
    setCurrentUserId(session.user.id)
    await loadUserData(session.user.id)
    showDashboard()
  } else {
    loadedUserId = null
    showLoginScreen()
  }
}

onAuthChange(handleAuth)
getSession().then(handleAuth)