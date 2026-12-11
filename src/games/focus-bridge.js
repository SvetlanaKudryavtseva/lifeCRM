// ============================================================
//  games/focus-bridge.js — ВРЕМЯ ИГР → ТАЙМЕР ФОКУСА
//  Считает реальное время боя (WORD SPRINT / PHRASAL PAIRS)
//  и каждую секунду дописывает его в категорию «Английский язык».
//  Один цикл на все игры, пауза при уходе со вкладки,
//  обязательный сброс на землю при выходе и закрытии страницы.
// ============================================================

import { addFocusSeconds, flushFocus, ensureFocus, ENGLISH_CATEGORY } from '../timer.js'
import * as S from './shell.js'

let run = null           // { game, last, carry, earned }
let loop = null
let lastEarned = 0

function startLoop() {
  if (loop) return
  loop = setInterval(() => tick(false), 1000)
}
function stopLoop() {
  if (loop) { clearInterval(loop); loop = null }
}

function tick(force) {
  if (!run) return
  const now = Date.now()
  if (document.hidden && !force) { run.last = now; return }
  const dt = Math.max(0, (now - run.last) / 1000)
  run.last = now
  run.carry += dt
  const whole = Math.floor(run.carry)
  if (whole > 0) {
    run.carry -= whole
    run.earned += whole
    addFocusSeconds(whole, run.game)
    S.setFocusChip(run.earned, true)
  }
}

// Старт боя: новый отсчёт, предыдущий (если был) закрыт
export function beginPlay(game) {
  endPlay()
  ensureFocus()
  run = { game, last: Date.now(), carry: 0, earned: 0 }
  lastEarned = 0
  S.setFocusChip(0, true)
  startLoop()
}

// Конец боя: дописываем остаток и сохраняем
export function endPlay() {
  if (!run) return 0
  tick(true)
  const total = run.earned
  lastEarned = total
  run = null
  stopLoop()
  S.setFocusChip(total, false)
  flushFocus()
  return total
}

export const earnedSeconds = () => (run ? run.earned : lastEarned)
export const isPlaying = () => !!run
export const focusCategoryName = () => ENGLISH_CATEGORY

// Открыть таймер фокуса из экрана результата
export function openFocusTimer() {
  endPlay()
  S.hide()
  const el = document.getElementById('timer-container')
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

document.addEventListener('visibilitychange', () => {
  if (!run) return
  if (document.visibilityState === 'hidden') { tick(true); run.last = Date.now(); flushFocus() }
  else run.last = Date.now()
})
window.addEventListener('pagehide', () => { if (run) { tick(true); flushFocus() } })
window.addEventListener('blur', () => { if (run) tick(true) })