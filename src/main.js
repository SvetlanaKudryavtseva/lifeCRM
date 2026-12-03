import { loginWithGitHub, logout, onAuthChange, getSession } from './supabase.js'
import { loadUserData, state } from './state.js'
import './style.css'

let currentUser = null
let isLoading = false  // ← Добавили флаг

// === ЭКРАН ВХОДА ===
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
        <div class="login-hint">Данные сохраняются в твоём личном облаке Supabase.</div>
      </div>
    </div>
  `
  document.getElementById('loginBtn').addEventListener('click', loginWithGitHub)
}

// === ЭКРАН КАБИНЕТА ===
function showDashboard() {
  const app = document.getElementById('app')
  app.innerHTML = `
    <div style="padding: 40px; font-family: 'Manrope', sans-serif;">
      <h1 style="font-family: 'Caveat', cursive; font-size: 48px; color: #1F3A12;">
        Привет, ${state.user.name}! 👋
      </h1>
      <p style="font-size: 18px; color: #5A6B55;">
        Данные успешно загружены из Supabase. 
        Фокус сегодня: <strong>${state.focus.todayMinutes} мин</strong>.
      </p>
      <button onclick="window.location.reload()" style="margin-top: 20px; padding: 10px 20px; cursor: pointer;">
        Выйти (тест)
      </button>
    </div>
  `
}

// === ЛОГИКА АВТОРИЗАЦИИ (с защитой от повторов) ===
async function handleAuth(session) {
  if (isLoading) return  // ← Если уже грузим — выходим
  isLoading = true
  
  if (session) {
    currentUser = session.user
    await loadUserData(currentUser.id)
    showDashboard()
  } else {
    currentUser = null
    isLoading = false  // ← Сбрасываем флаг
    showLoginScreen()
  }
}

// Слушаем изменения
onAuthChange(handleAuth)

// Проверяем при загрузке
getSession().then(session => {
  if (session) handleAuth(session)
  else showLoginScreen()
})