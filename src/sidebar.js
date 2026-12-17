// ============================================================
//  sidebar.js — светлый сайдбар кабинета
//  Добавлены «Старт дня» и «Здоровье и цикл».
// ============================================================

import { logout } from './services/supabase.js'
import { state, dateKey } from './state.js'
import { showWords } from './words.js'
import { mistakeCount } from './words-store.js'
import { daysUntilNext } from './cycle.js'
import './sidebar.css'

const GROUPS = [
  {
    title: 'ОБЩЕЕ',
    items: [
      { id: 'words', icon: '🇬🇧', title: 'Перезагрузи голову', action: 'words' },
      { id: 'home', icon: '🏠', title: 'Главная', action: 'top' },
      { id: 'daystart-container', icon: '🌤', title: 'Старт дня' },
      { id: 'schedule-container', icon: '📅', title: 'Неделя и задачи' },
      { id: 'habits-container', icon: '✓', title: 'Привычки' },
      { id: 'ideas-container', icon: '💡', title: 'Идеи' }
    ]
  },
  {
    title: 'ПРОЕКТЫ',
    items: [
      { id: 'timer-container', icon: '⏱', title: 'Таймер фокуса' },
      { id: 'music-container', icon: '🎵', title: 'Музыка' },
      { id: 'seonik-container', icon: '👦', title: 'Seonik' },
      { id: 'english-container', icon: '📚', title: 'Английский язык' },
      { id: 'cycle-container', icon: '🌙', title: 'Здоровье и цикл' }
    ]
  }
]

let root = null, els = {}, activeId = 'home', observer = null

function badge(id) {
  if (id === 'schedule-container') {
    const t = dateKey(new Date())
    return (state.schedule?.tasks || []).filter(x => x.date === t && !x.done).length || null
  }
  if (id === 'english-container') {
    const n = mistakeCount('self') + mistakeCount('svyat')
    return n || null
  }
  if (id === 'ideas-container') {
    const n = (state.ideas?.items || []).filter(i => i.status !== 'done').length
    return n || null
  }
  if (id === 'cycle-container') {
    const n = daysUntilNext()
    return n !== null && n >= 0 && n <= 3 ? n : null
  }
  if (id === 'daystart-container') {
    const d = state.daystart?.days?.[dateKey(new Date())]
    return d?.energy && d?.mood ? null : '!'
  }
  return null
}

export function renderSidebar() {
  root = document.getElementById('sidebar-container')
  if (!root) return
  root.innerHTML = `
    <aside class="sb" id="sb">
      <div class="sb-head"><div class="sb-logo">sveta<span>*</span></div></div>
      ${GROUPS.map(g => `
        <div class="sb-group">
          <div class="sb-group-title">${g.title}</div>
          ${g.items.map(s => {
            const b = badge(s.id)
            return `<a class="sb-item ${activeId === s.id ? 'active' : ''}" data-target="${s.id}" data-action="${s.action || ''}">
              <span class="sb-item-icon">${s.icon}</span>
              <span class="sb-item-title">${s.title}</span>
              ${b ? `<span class="sb-item-badge">${b}</span>` : ''}
            </a>`
          }).join('')}
        </div>`).join('')}
      <div class="sb-foot">
        <div>🟢 Всё сохранено в облаке,<br>доступно с любого устройства</div>
        <button class="sb-logout" id="sbLogout">Выйти</button>
      </div>
      <button class="sb-burger" id="sbBurger" aria-label="Меню"><span></span><span></span><span></span></button>
    </aside>
    <div class="sb-scrim" id="sbScrim"></div>`

  els = {
    sb: root.querySelector('#sb'),
    burger: root.querySelector('#sbBurger'),
    scrim: root.querySelector('#sbScrim'),
    items: root.querySelectorAll('.sb-item')
  }

  els.items.forEach(item => item.addEventListener('click', () => {
    const action = item.dataset.action
    const id = item.dataset.target
    if (action === 'words') { closeMenu(); showWords(); return }
    if (action === 'top') window.scrollTo({ top: 0, behavior: 'smooth' })
    else document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    setActive(id); closeMenu()
  }))

  root.querySelector('#sbLogout').addEventListener('click', logout)
  els.burger.addEventListener('click', () => { els.sb.classList.add('open'); els.scrim.classList.add('show') })
  els.scrim.addEventListener('click', closeMenu)

  if (observer) observer.disconnect()
  observer = new IntersectionObserver(entries => {
    entries.forEach(e => { if (e.isIntersecting) setActive(e.target.id) })
  }, { rootMargin: '-40% 0px -55% 0px' })
  GROUPS.forEach(g => g.items.forEach(s => {
    if (!s.action) { const el = document.getElementById(s.id); if (el) observer.observe(el) }
  }))
}

function setActive(id) {
  activeId = id
  els.items?.forEach(i => i.classList.toggle('active', i.dataset.target === id))
}
function closeMenu() { els.sb.classList.remove('open'); els.scrim.classList.remove('show') }
export function updateSidebarUser() { /* имя живёт в приветствии кабинета */ }