// ============================================================
//  offline.js — ОФЛАЙН-РЕЖИМ И СИНХРОНИЗАЦИЯ
//  1. Каждое изменение state зеркалится в localStorage устройства.
//  2. Без сети кабинет и игра работают от зеркала, правки копятся.
//  3. При появлении сети — слияние с облаком по модулям
//     (кто свеже改了 модуль, тот и победил) и отправка в базу.
// ============================================================

import { state, saveState, loadUserData, setCurrentUserId } from './state.js'
import './offline.css'

const KEY = 'lifecrm.mirror.v1'
const STAMP_EVERY = 1200      // как часто замечаем изменения модулей
const RETRY_EVERY = 20000     // как часто пробуем дослатьdirty-правки
let userId = null
let baseline = {}             // JSON-слепки модулей на момент последней записи
let dirty = false
let syncing = false
let status = 'cloud'
let listeners = []
let flushTimer = null
let banner = null

const clone = o => JSON.parse(JSON.stringify(o))
const online = () => navigator.onLine

// === СТАТУС ДЛЯ ИНТЕРФЕЙСА ===
export function onStatus(cb) { listeners.push(cb); cb(status, dirty) }
function setStatus(s) {
  status = s
  listeners.forEach(cb => cb(s, dirty))
  if (banner) {
    const off = s === 'offline' || s === 'error'
    banner.classList.toggle('show', off)
    banner.textContent = s === 'error'
      ? '⚠️ Облако недоступно — правки сохранены на устройстве и уйдут в базу, как только сеть вернётся'
      : '📴 Офлайн: кабинет и игра работают, данные копятся на устройстве и перенесутся в базу при подключении'
  }
}
export const getStatus = () => status
export const isDirty = () => dirty

// === ЗЕРКАЛО НА УСТРОЙСТВЕ ===
function writeMirror() {
  if (!userId) return
  try {
    localStorage.setItem(KEY, JSON.stringify({ userId, state: clone(state), at: Date.now() }))
    baseline = {}
    Object.keys(state).forEach(k => { if (k !== 'meta') baseline[k] = JSON.stringify(state[k]) })
  } catch { /* переполнение хранилища не должно ронять приложение */ }
}
export function readMirror() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') } catch { return null }
}
export function hydrateFromMirror(uid) {
  const m = readMirror()
  if (!m || m.userId !== uid || !m.state) return false
  Object.keys(state).forEach(k => delete state[k])
  Object.assign(state, clone(m.state))
  if (!state.meta) state.meta = { moduleAt: {}, updatedAt: 0 }
  userId = uid
  setCurrentUserId(uid)
  baseline = {}
  Object.keys(state).forEach(k => { if (k !== 'meta') baseline[k] = JSON.stringify(state[k]) })
  dirty = true
  setStatus(online() ? 'local' : 'offline')
  return true
}
export function markCloudSaved() {
  dirty = false
  writeMirror()
  setStatus(online() ? 'cloud' : 'offline')
}

// === ОТМЕТКИ ВРЕМЕНИ ПО МОДУЛЯМ: кто изменил, тот и свежей ===
function stampChanges() {
  if (!userId) return
  if (!state.meta) state.meta = { moduleAt: {}, updatedAt: 0 }
  if (!state.meta.moduleAt) state.meta.moduleAt = {}
  let changed = false
  Object.keys(state).forEach(k => {
    if (k === 'meta') return
    const snap = JSON.stringify(state[k])
    if (baseline[k] !== snap) {
      state.meta.moduleAt[k] = Date.now()
      state.meta.updatedAt = Date.now()
      changed = true
    }
  })
  if (changed) {
    dirty = true
    if (!flushTimer) flushTimer = setTimeout(() => { flushTimer = null; writeMirror() }, 400)
    setStatus(online() ? (syncing ? 'sync' : 'local') : 'offline')
  }
}

// === СЛИЯНИЕ С ОБЛАКОМ И ОТПРАВКА ===
export async function syncNow() {
  if (!userId || syncing || !online()) return
  syncing = true
  setStatus('sync')
  const local = clone(state)
  try {
    await loadUserData(userId)          // state теперь = облачная версия
    const cloud = clone(state)
    const merged = {}
    const moduleAt = {}
    const keys = new Set([...Object.keys(local), ...Object.keys(cloud)])
    keys.delete('meta')
    keys.forEach(k => {
      const la = local.meta?.moduleAt?.[k] || local.meta?.updatedAt || 0
      const ca = cloud.meta?.moduleAt?.[k] || cloud.meta?.updatedAt || 0
      merged[k] = la >= ca ? local[k] : cloud[k]   // при равенстве побеждает устройство
      moduleAt[k] = Math.max(la, ca)
    })
    merged.meta = { moduleAt, updatedAt: Date.now() }
    Object.keys(state).forEach(k => delete state[k])
    Object.assign(state, merged)
    await saveState()                 // отправляем слитую версию в базу
    dirty = false
    writeMirror()
    setStatus('cloud')
  } catch {
    // облако не ответило: оставляем локальную правду и попробуем позже
    Object.keys(state).forEach(k => delete state[k])
    Object.assign(state, local)
    writeMirror()
    setStatus('error')
  } finally {
    syncing = false
  }
}

// === ЗАПУСК ДВИЖКА ===
export function initOffline(uid) {
  userId = uid
  if (!state.meta) state.meta = { moduleAt: {}, updatedAt: 0 }
  if (!banner) {
    banner = document.createElement('div')
    banner.className = 'offline-banner'
    document.body.appendChild(banner)
  }
  writeMirror()
  setInterval(stampChanges, STAMP_EVERY)
  setInterval(() => { if (dirty && online()) syncNow() }, RETRY_EVERY)
  window.addEventListener('online', () => { setStatus('sync'); syncNow() })
  window.addEventListener('offline', () => { writeMirror(); setStatus('offline') })
  window.addEventListener('focus', () => { if (dirty && online()) syncNow() })
  window.addEventListener('pagehide', writeMirror)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') writeMirror() })
  // сетевые ошибки офлайна не должны превращаться в красный экран
  window.addEventListener('unhandledrejection', e => {
    if (!online() && /fetch|network|load failed/i.test(String(e.reason?.message || e.reason || ''))) e.preventDefault()
  })
  setStatus(online() ? (dirty ? 'local' : 'cloud') : 'offline')
}