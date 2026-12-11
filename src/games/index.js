// ============================================================
//  games/index.js — НАЧАЛЬНЫЙ ЭКРАН И МАРШРУТИЗАЦИЯ ИГР
//  Начальный экран прежнего вида. Выбор игры — в кнопке Games.
//  Галочка «дефолт» сразу переключает экран на эту игру и
//  запоминает её как стартовую; переключение гасит таймеры
//  предыдущей игры, чтобы циклы не накладывались.
// ============================================================

import { state, saveState } from '../state.js'
import * as store from '../words-store.js'
import * as S from './shell.js'
import * as wordsGame from './words-game.js'
import * as phrasalGame from './phrasal-game.js'

const GAMES = [
  { id: 'words', icon: '⚡', title: 'WORD SPRINT', ru: 'слова на скорость' },
  { id: 'phrasal', icon: '🤝', title: 'PHRASAL PAIRS', ru: 'фразовые глаголы: пары' }
]
let current = 'words'

const defaultId = () => state.language?.defaultGame === 'phrasal' ? 'phrasal' : 'words'
const titleOf = id => GAMES.find(g => g.id === id)?.title || ''

function stopAll() {
  wordsGame.stop()
  phrasalGame.stop()
}

function configureMenu() {
  S.setGamesMenu({
    items: GAMES,
    current,
    defaultId: defaultId(),
    onDefault(id) {
      state.language.defaultGame = id
      saveState()
      S.toastMsg(`${titleOf(id)} — теперь стартовая игра, экран переключён`)
      switchTo(id, false)
    },
    onPick(id) { switchTo(id, false) },
    onPlay(id) { switchTo(id, true) }
  })
}

function switchTo(id, play) {
  stopAll()
  current = id
  configureMenu()
  if (play) {
    S.beep('tap')
    if (id === 'phrasal') phrasalGame.start()
    else wordsGame.start()
  } else {
    renderLanding()
  }
}

function renderLanding() {
  configureMenu()
  if (current === 'phrasal') phrasalGame.landing()
  else wordsGame.landing()
}

export function showGames() {
  store.ensureLanguage()
  S.ensureAudioMeta()
  S.setHubFn(() => { stopAll(); renderLanding() })
  stopAll()
  current = defaultId()
  renderLanding()
}
export function hideGames() { stopAll(); S.hide() }

// Совместимость со старыми вызовами: без пресета — начальный экран,
// с пресетом (тема из кабинета) — сразу WORD SPRINT.
export function showWords(preset = null) {
  store.ensureLanguage()
  S.ensureAudioMeta()
  S.setHubFn(() => { stopAll(); renderLanding() })
  stopAll()
  if (preset) { current = 'words'; configureMenu(); wordsGame.start(preset) }
  else { current = defaultId(); renderLanding() }
}
export function hideWords() { stopAll(); S.hide() }