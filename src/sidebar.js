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
// Разделы сгруппированы 
const SECTIONS = {
  'ОБЩЕЕ': [
    { id: 'home',          icon: '🏠', title: 'Главная' },
    { id: 'schedule-container', icon: '📅', title: 'Неделя и задачи' },
    { id: 'habits-container',   icon: '✓',  title: 'Привычки' }
  ],
  'ПРОЕКТЫ': [
    { id: 'focus-container',    icon: '⏱', title: 'Таймер фокуса' },
    { id: 'music-container',    icon: '🎵', title: 'Музыка' },
    { id: 'seonik-container',   icon: '👦', title: 'Seonik' }
  ]
}

let root = null
let els = {}
let activeId = null

// === РЕНДЕР САЙДБАРА ===

// Подсчёт бейджей (задачи на сегодня + слова в словаре)
function countBadge(sectionId) {
  if (sectionId === 'schedule-container') {
    const today = new Date().toDateString()
    return (state.schedule?.tasks || []).filter(t => t.date === today && !t.done).length || null
  }
  if (sectionId === 'focus-container') {
    return Object.values(state.language?.dictionary || {}).length || null
  }
  return null
}

export function renderSidebar() {
  root = document.getElementById('sidebar-container')
  if (!root) return

  root.innerHTML = `
    <aside class="sb" id="sb">
      <div class="sb-head">
        <div class="sb-logo">sveta<span>*</span></div>
      </div>

      ${Object.entries(SECTIONS).map(([groupName, items]) => `
        <div class="sb-group">
          <div class="sb-group-title">${groupName}</div>
          ${items.map(s => {
            const badge = countBadge(s.id)
            return `
              <a class="sb-item ${activeId === s.id ? 'active' : ''}" data-target="${s.id}">
                <span class="sb-item-icon">${s.icon}</span>
                <span class="sb-item-title">${s.title}</span>
                ${badge ? `<span class="sb-item-badge">${badge}</span>` : ''}
              </a>
            `
          }).join('')}
        </div>
      `).join('')}

      <div class="sb-foot">
        <div>🟢 Всё сохранено в облаке,<br>доступно с любого устройства</div>
        <button class="sb-logout" id="sbLogout">Выйти</button>
      </div>

      <button class="sb-burger" id="sbBurger" aria-label="Меню">
        <span></span><span></span><span></span>
      </button>
    </aside>
    <div class="sb-scrim" id="sbScrim"></div>
  `

  els = {
    sb: root.querySelector('#sb'),
    burger: root.querySelector('#sbBurger'),
    scrim: root.querySelector('#sbScrim'),
    logout: root.querySelector('#sbLogout'),
    items: root.querySelectorAll('.sb-item')
  }

  els.items.forEach(item => {
    item.addEventListener('click', () => {
      const targetId = item.dataset.target
      if (targetId === 'home') {
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        const el = document.getElementById(targetId)
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
      }
      activeId = targetId
      els.items.forEach(i => i.classList.toggle('active', i.dataset.target === targetId))
      closeMobileMenu()
    })
  })

  els.logout.addEventListener('click', logout)
  els.burger.addEventListener('click', () => { els.sb.classList.add('open'); els.scrim.classList.add('show') })
  els.scrim.addEventListener('click', closeMobileMenu)
}

function closeMobileMenu() {
  els.sb.classList.remove('open')
  els.scrim.classList.remove('show')
}

export function updateSidebarUser(name) {
  // можно добавить имя пользователя в сайдбар позже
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