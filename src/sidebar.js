// ============================================================
//  sidebar.js — БОКОВАЯ ПАНЕЛЬ НАВИГАЦИИ
//  Фиксированный сайдбар слева с логотипом, навигацией по
//  разделам и кнопкой выхода. На мобильных превращается в
//  верхнюю панель с бургер-меню.
// ============================================================

import { logout } from './supabase.js'
import { state } from './state.js'
import './sidebar.css'

// === СПИСОК РАЗДЕЛОВ ===
// id — совпадает с id контейнера модуля (например, 'timer-container')
// icon — эмодзи-иконка
// title — название в сайдбаре
// kicker — маленький номер/подпись (как "02 · Таймер фокуса")
const SECTIONS = [
  { id: 'timer-container',    icon: '⏱', title: 'Таймер фокуса',  kicker: '02' },
  { id: 'music-container',    icon: '🎵', title: 'Музыка',         kicker: '03' },
  { id: 'habits-container',   icon: '✓',  title: 'Привычки',       kicker: '04' },
  { id: 'schedule-container', icon: '📋', title: 'План на сегодня',kicker: '05' },
  { id: 'seonik-container',   icon: '👦', title: 'Seonik',         kicker: '06' }
]

let root = null
let els = {}
let activeId = null

// === РЕНДЕР САЙДБАРА ===
export function renderSidebar() {
  root = document.getElementById('sidebar-container')
  if (!root) return

  root.innerHTML = `
    <aside class="sb" id="sb">
      <!-- Логотип -->
      <div class="sb-head">
        <div class="sb-logo">sveta<span>*</span></div>
        <div class="sb-sub">личный журнал</div>
      </div>

      <!-- Приветствие пользователя -->
      <div class="sb-user">
        <div class="sb-user-name">${state.user.name || 'Светлана'}</div>
        <div class="sb-user-status">☁️ подключено</div>
      </div>

      <!-- Навигация по разделам -->
      <nav class="sb-nav">
        ${SECTIONS.map(s => `
          <a class="sb-item" data-target="${s.id}" href="#${s.id}">
            <span class="sb-item-icon">${s.icon}</span>
            <span class="sb-item-text">
              <span class="sb-item-kicker">${s.kicker}</span>
              <span class="sb-item-title">${s.title}</span>
            </span>
          </a>
        `).join('')}
      </nav>

      <!-- Кнопка выхода -->
      <div class="sb-foot">
        <button class="sb-logout" id="sbLogout">Выйти</button>
      </div>

      <!-- Кнопка-бургер для мобильных -->
      <button class="sb-burger" id="sbBurger" aria-label="Меню">
        <span></span><span></span><span></span>
      </button>
    </aside>

    <!-- Затемнение при открытом меню на мобильном -->
    <div class="sb-scrim" id="sbScrim"></div>
  `

  els = {
    sb: root.querySelector('#sb'),
    burger: root.querySelector('#sbBurger'),
    scrim: root.querySelector('#sbScrim'),
    logout: root.querySelector('#sbLogout'),
    items: root.querySelectorAll('.sb-item')
  }

  // Клик по пункту навигации — плавный скролл к разделу
  els.items.forEach(item => {
    item.addEventListener('click', e => {
      e.preventDefault()
      const targetId = item.dataset.target
      scrollToSection(targetId)
      setActive(targetId)
      closeMobileMenu()
    })
  })

  // Кнопка выхода
  els.logout.addEventListener('click', logout)

  // Бургер-меню на мобильных
  els.burger.addEventListener('click', toggleMobileMenu)
  els.scrim.addEventListener('click', closeMobileMenu)

  // Подсветка активного раздела при прокрутке
  setupScrollSpy()

  // Начальная подсветка первого раздела
  setActive(SECTIONS[0].id)
}

// === ПЛАВНЫЙ СКРОЛЛ К РАЗДЕЛУ ===
function scrollToSection(id) {
  const el = document.getElementById(id)
  if (!el) return
  // На десктопе учитываем отступ сайдбара
  const offset = window.innerWidth < 768 ? 70 : 20
  const top = el.getBoundingClientRect().top + window.scrollY - offset
  window.scrollTo({ top, behavior: 'smooth' })
}

// === ПОДСВЕТКА АКТИВНОГО ПУНКТА ===
function setActive(id) {
  activeId = id
  els.items.forEach(item => {
    item.classList.toggle('active', item.dataset.target === id)
  })
}

// === SCROLL SPY: следим за прокруткой и подсвечиваем нужный пункт ===
function setupScrollSpy() {
  const observer = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          setActive(entry.target.id)
        }
      })
    },
    { rootMargin: '-40% 0px -55% 0px', threshold: 0 }
  )
  SECTIONS.forEach(s => {
    const el = document.getElementById(s.id)
    if (el) observer.observe(el)
  })
}

// === МОБИЛЬНОЕ МЕНЮ ===
function toggleMobileMenu() {
  els.sb.classList.toggle('open')
  els.scrim.classList.toggle('show')
}
function closeMobileMenu() {
  els.sb.classList.remove('open')
  els.scrim.classList.remove('show')
}

// === ПУБЛИЧНЫЙ МЕТОД: обновить имя пользователя (после входа) ===
export function updateSidebarUser(name) {
  const nameEl = document.querySelector('.sb-user-name')
  if (nameEl) nameEl.textContent = name
}