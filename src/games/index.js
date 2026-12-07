// ============================================================
//  games/index.js — НАЧАЛЬНЫЙ ЭКРАН И МАРШРУТИЗАЦИЯ ИГР
//  Начальный экран прежний: приветствие, крупный заголовок,
//  режимы/темы, статистика и «Начать» — без карточек-витрины.
//  Выбор игры живёт в кнопке Games сверху; галочка в списке
//  запоминает, какая игра открывается первой.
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

function configureMenu() {
  S.setGamesMenu({
    items: GAMES,
    current,
    defaultId: defaultId(),
    onDefault(id) {
      state.language.defaultGame = id
      saveState()
      const g = GAMES.find(x => x.id === id)
      S.toastMsg(`${g.title} теперь открывается первой на начальном экране`)
    },
    onPick(id) { current = id; renderLanding() },
    onPlay(id) { current = id; startCurrent() }
  })
}

function renderLanding() {
  configureMenu()
  if (current === 'phrasal') phrasalGame.landing()
  else wordsGame.landing()
}
function startCurrent() {
  configureMenu()
  if (current === 'phrasal') phrasalGame.start()
  else wordsGame.start()
}

export function showGames() {
  store.ensureLanguage()
  S.ensureAudioMeta()
  S.setHubFn(renderLanding)
  current = defaultId()
  renderLanding()
}
export function hideGames() { S.hide() }

// Совместимость со старыми вызовами: без пресета — начальный экран,
// с пресетом (тема из кабинета) — сразу WORD SPRINT.
export function showWords(preset = null) {
  store.ensureLanguage()
  S.ensureAudioMeta()
  S.setHubFn(renderLanding)
  if (preset) { current = 'words'; configureMenu(); wordsGame.start(preset) }
  else { current = defaultId(); renderLanding() }
}
export function hideWords() { S.hide() }