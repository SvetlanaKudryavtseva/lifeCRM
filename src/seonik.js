// ============================================================
//  seonik.js — ТРЕКЕР ЧАСОВ SEONIK
//  Обязательный час вечером + опциональный час днём (или разбивка по 30 минут).
//  История по дням, визуализация прогресса, настройка целей.
// ============================================================

import { state, saveState, dateKey, addDays } from './state.js'
import { startTimerAs } from './timer.js'
import './seonik.css'

let root = null
let els = {}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const todayKey = () => dateKey(new Date())

// === РЕНДЕР КАРТОЧКИ ===
export function renderSeonik() {
  root = document.getElementById('seonik-container')
  if (!root) return

    // Защита: если блок seonik отсутствует в данных — создаём
  if (!state.seonik) {
    state.seonik = {
      eveningTarget: 60,
      dayTarget: 60,
      daySplit: 30,
      history: {}
    }
  }
  if (!state.seonik.history) state.seonik.history = {}

  const s = state.seonik
  const today = todayKey()
  const todayData = s.history[today] || { evening: 0, day: 0 }

  const eveningPct = Math.min(100, (todayData.evening / s.eveningTarget) * 100)
  const dayPct = s.dayTarget > 0 ? Math.min(100, (todayData.day / s.dayTarget) * 100) : 0

  root.innerHTML = `
    <section class="sn-card">
      <div class="sn-top">
        <div class="sn-titlewrap">
          <span class="sn-badge">⏰</span>
          <div>
            <div class="sn-kicker">06 · Seonik</div>
            <h2 class="sn-title">Трекер часов</h2>
          </div>
        </div>
        <button class="sn-btn" id="snSettings">⚙️ Настройки</button>
      </div>

      <div class="sn-grid">
        <!-- ВЕЧЕРНИЙ ЧАС (обязательный) -->
        <div class="sn-block">
          <div class="sn-block-head">
            <span class="sn-block-title">Вечерний час</span>
            <span class="sn-block-sub">${todayData.evening} / ${s.eveningTarget} мин</span>
          </div>
          <div class="sn-ring-wrap">
            <svg class="sn-ring" viewBox="0 0 120 120">
              <circle class="sn-ring-bg" cx="60" cy="60" r="54"/>
              <circle class="sn-ring-progress" cx="60" cy="60" r="54"
                      stroke-dasharray="${2 * Math.PI * 54}"
                      stroke-dashoffset="${2 * Math.PI * 54 * (1 - eveningPct / 100)}"
                      style="--c: #C98FD3"/>
            </svg>
            <div class="sn-ring-content">
              <div class="sn-ring-val">${Math.round(eveningPct)}%</div>
              <div class="sn-ring-label">${eveningPct >= 100 ? '✓ готово' : 'вечер'}</div>
            </div>
          </div>
          <div class="sn-add">
            <button class="sn-add-btn" data-add="evening" data-min="15">+15</button>
            <button class="sn-add-btn" data-add="evening" data-min="30">+30</button>
            <button class="sn-add-btn" data-add="evening" data-min="60">+60</button>
          </div>
            <button class="sn-timer-btn" data-timer="evening">▶ Таймер вечернего часа</button>
        </div>

        <!-- ДНЕВНОЙ ЧАС (опциональный) -->
        ${s.dayTarget > 0 ? `
          <div class="sn-block">
            <div class="sn-block-head">
              <span class="sn-block-title">Дневной час</span>
              <span class="sn-block-sub">${todayData.day} / ${s.dayTarget} мин</span>
            </div>
            <div class="sn-ring-wrap">
              <svg class="sn-ring" viewBox="0 0 120 120">
                <circle class="sn-ring-bg" cx="60" cy="60" r="54"/>
                <circle class="sn-ring-progress" cx="60" cy="60" r="54"
                        stroke-dasharray="${2 * Math.PI * 54}"
                        stroke-dashoffset="${2 * Math.PI * 54 * (1 - dayPct / 100)}"
                        style="--c: #8FB8C9"/>
              </svg>
              <div class="sn-ring-content">
                <div class="sn-ring-val">${Math.round(dayPct)}%</div>
                <div class="sn-ring-label">${dayPct >= 100 ? '✓ готово' : 'день'}</div>
              </div>
            </div>
            <div class="sn-add">
              <button class="sn-add-btn" data-add="day" data-min="${s.daySplit}">+${s.daySplit}</button>
              <button class="sn-add-btn" data-add="day" data-min="60">+60</button>
            </div>
            <button class="sn-timer-btn" data-timer="day">▶ Таймер дневного часа</button>
          </div>
        ` : ''}
      </div>
           <div class="sn-hint">⏱ Кнопки «▶ Таймер» запускают таймер фокуса в категории «Seonik» — время засчитывается сюда автоматически. С 17:00 — в вечерний час.</div>

      <!-- НЕДЕЛЬНАЯ СТАТИСТИКА -->
      <div class="sn-week">
        <div class="sn-week-title">Эта неделя</div>
        <div class="sn-week-grid">
          ${renderWeek()}
        </div>
      </div>

      <!-- НАСТРОЙКИ (скрыты по умолчанию) -->
      <div class="sn-settings" id="snSettingsPanel">
        <label class="sn-lab">Вечерний час (минут)</label>
        <input class="sn-input" id="snEveningTarget" type="number" min="10" max="180" value="${s.eveningTarget}">

        <label class="sn-lab">Дневной час (0 = не нужно)</label>
        <input class="sn-input" id="snDayTarget" type="number" min="0" max="180" value="${s.dayTarget}">

        <label class="sn-lab">Разбивка днём (минут)</label>
        <select class="sn-select" id="snDaySplit">
          <option value="30" ${s.daySplit === 30 ? 'selected' : ''}>30 минут</option>
          <option value="60" ${s.daySplit === 60 ? 'selected' : ''}>60 минут</option>
        </select>

        <button class="sn-btn primary" id="snSaveSettings">Сохранить</button>
      </div>
    </section>
  `

  els = {
    settingsBtn: root.querySelector('#snSettings'),
    settingsPanel: root.querySelector('#snSettingsPanel'),
    eveningTarget: root.querySelector('#snEveningTarget'),
    dayTarget: root.querySelector('#snDayTarget'),
    daySplit: root.querySelector('#snDaySplit'),
    saveSettings: root.querySelector('#snSaveSettings')
  }

  // === Кнопки добавления времени вручную (+15, +30, +60) ===
  root.querySelectorAll('[data-add]').forEach(b => b.addEventListener('click', () => {
    const type = b.dataset.add
    const min = parseInt(b.dataset.min, 10)
    addTime(type, min)
  }))

  // === Кнопки запуска таймера фокуса (▶ Таймер) ===
  root.querySelectorAll('[data-timer]').forEach(b => b.addEventListener('click', () => {
    const key = todayKey()
    const data = state.seonik.history[key] || { evening: 0, day: 0 }

    if (b.dataset.timer === 'evening') {
      const rest = Math.max(15, state.seonik.eveningTarget - data.evening)
      startTimerAs('Seonik', Math.min(120, rest))
    } else {
      startTimerAs('Seonik', state.seonik.daySplit)
    }

    document.getElementById('timer-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }))

  // Настройки
  els.settingsBtn.addEventListener('click', () => {
    els.settingsPanel.classList.toggle('show')
  })
  els.saveSettings.addEventListener('click', saveSettings)
}

function renderWeek() {
  const days = ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс']
  const now = new Date()
  const weekStart = addDays(now, -now.getDay() + 1) // понедельник

  return days.map((d, i) => {
    const dt = addDays(weekStart, i)
    const key = dateKey(dt)
    const data = state.seonik.history[key] || { evening: 0, day: 0 }
    const total = data.evening + data.day
    const target = state.seonik.eveningTarget + (state.seonik.dayTarget > 0 ? state.seonik.dayTarget : 0)
    const pct = Math.min(100, (total / target) * 100)
    const isToday = key === todayKey()

    return `
      <div class="sn-day ${isToday ? 'today' : ''}">
        <div class="sn-day-name">${d}</div>
        <div class="sn-day-bar">
          <div class="sn-day-fill" style="height: ${pct}%"></div>
        </div>
        <div class="sn-day-val">${total > 0 ? total + 'м' : '·'}</div>
      </div>
    `
  }).join('')
}

function addTime(type, min) {
  const key = todayKey()
  if (!state.seonik.history[key]) state.seonik.history[key] = { evening: 0, day: 0 }
  state.seonik.history[key][type] += min
  saveState()
  renderSeonik()
}

function saveSettings() {
  state.seonik.eveningTarget = parseInt(els.eveningTarget.value, 10) || 60
  state.seonik.dayTarget = parseInt(els.dayTarget.value, 10) || 0
  state.seonik.daySplit = parseInt(els.daySplit.value, 10) || 30
  saveState()
  els.settingsPanel.classList.remove('show')
  renderSeonik()
}