// ============================================================
//  words.js — ИГРА "ПЕРЕЗАГРУЗИ ГОЛОВУ"
//  Три экрана:
//    1. Начальный (приветствие + статистика + кнопка "Начать")
//    2. Игра (слово → 4 варианта перевода → таймер)
//    3. Результат (среднее время, правильные/неправильные)
//  Плюс админка: добавление слов вручную или списком.
// ============================================================

import { state, saveState, dateKey } from './state.js'
import './words.css'

let root = null
let els = {}

// === ЭКРАНЫ ===
const SCREENS = {
  LANDING: 'landing',
  GAME: 'game',
  RESULT: 'result',
  ADMIN: 'admin'
}
let currentScreen = SCREENS.LANDING

// === СОСТОЯНИЕ ИГРЫ ===
let gameWords = []          // перемешанный список слов на эту игру
let gameIndex = 0           // текущее слово
let correctCount = 0
let wrongWords = []         // слова, где ошиблись
let answerTimes = []        // время ответа на каждое слово (сек)
let questionStart = null    // timestamp начала текущего вопроса
let options = []            // 4 варианта ответа для текущего слова

// === ВРЕМЯ СУТОК ДЛЯ ПРИВЕТСТВИЯ ===
function getGreeting() {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { ru: 'ДОБРОЕ УТРО', fr: 'bonjour' }
  if (h >= 12 && h < 18) return { ru: 'ДОБРЫЙ ДЕНЬ', fr: 'bon après-midi' }
  if (h >= 18 && h < 23) return { ru: 'ДОБРЫЙ ВЕЧЕР', fr: 'bonsoir' }
  return { ru: 'ДОБРОЙ НОЧИ', fr: 'bonne nuit' }
}

// === УТИЛИТЫ ===
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const shuffle = arr => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}
const todayKey = () => dateKey(new Date())

// === РЕНДЕР ===
export function renderWords() {
  root = document.getElementById('words-container')
  if (!root) return

  root.innerHTML = `
    <section class="wd-card" id="wdCard">
      <!-- Контент рендерится динамически в зависимости от экрана -->
    </section>
  `
  els = { card: root.querySelector('#wdCard') }
  renderCurrentScreen()
}

function renderCurrentScreen() {
  if (currentScreen === SCREENS.LANDING) renderLanding()
  else if (currentScreen === SCREENS.GAME) renderGame()
  else if (currentScreen === SCREENS.RESULT) renderResult()
  else if (currentScreen === SCREENS.ADMIN) renderAdmin()
}

// === ЭКРАН 1: НАЧАЛЬНЫЙ ===
function renderLanding() {
  const g = getGreeting()
  const name = state.user.name || 'Света'
  const wg = state.language.wordsGame || { streak: 0, bestSeconds: null, totalGames: 0 }
  const dictCount = (state.language.dictionary || []).length

  els.card.innerHTML = `
    <div class="wd-landing">
      <div class="wd-landing-top">
        <span class="wd-kicker">(01) ВЕЧЕР</span>
        <span class="wd-date">${new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).toUpperCase()}</span>
      </div>

      <div class="wd-landing-greet">
        <div class="wd-fr">${g.fr}, ${name}</div>
        <h2 class="wd-title">ПЕРЕЗАГРУЗИ<br>ГОЛОВУ</h2>
      </div>

      <p class="wd-sub">Английские слова на скорость — проверим, сколько секунд в среднем уходит на одно слово</p>

      <div class="wd-modes">
        <button class="wd-mode" disabled title="скоро">📚 примеры</button>
        <button class="wd-mode" disabled title="скоро">🇫🇷 слова</button>
        <button class="wd-mode active">🇬🇧 words</button>
      </div>

      <div class="wd-stats">
        <div class="wd-stat">
          <div class="wd-stat-val">${wg.streak || 0}</div>
          <div class="wd-stat-lab">дней подряд</div>
        </div>
        <div class="wd-stat">
          <div class="wd-stat-val">${wg.bestSeconds ? wg.bestSeconds.toFixed(1) : '—'}</div>
          <div class="wd-stat-lab">рекорд, сек</div>
        </div>
        <div class="wd-stat">
          <div class="wd-stat-val">${dictCount}</div>
          <div class="wd-stat-lab">слов в базе</div>
        </div>
      </div>

      <div class="wd-actions">
        <button class="wd-btn primary" id="wdStart">Начать</button>
        <button class="wd-btn" id="wdAdmin">⚙️ Слова</button>
      </div>
    </div>
  `

  document.getElementById('wdStart').addEventListener('click', startGame)
  document.getElementById('wdAdmin').addEventListener('click', () => {
    currentScreen = SCREENS.ADMIN
    renderCurrentScreen()
  })
}

// === ЭКРАН 2: ИГРА ===
function startGame() {
  const dict = state.language.dictionary || []
  if (dict.length < 4) {
    alert(`Нужно минимум 4 слова в словаре, сейчас ${dict.length}. Добавь слова через кнопку "⚙️ Слова".`)
    return
  }
  gameWords = shuffle(dict)
  gameIndex = 0
  correctCount = 0
  wrongWords = []
  answerTimes = []
  currentScreen = SCREENS.GAME
  renderCurrentScreen()
  showNextQuestion()
}

function showNextQuestion() {
  if (gameIndex >= gameWords.length) {
    finishGame()
    return
  }

  const word = gameWords[gameIndex]
  const dict = state.language.dictionary || []

  // Генерируем 3 неправильных варианта из других слов
  const others = dict.filter(w => w.word !== word.word)
  const wrong = shuffle(others).slice(0, 3).map(w => w.trans)
  options = shuffle([word.trans, ...wrong])

  questionStart = Date.now()
  renderGame()
}

function renderGame() {
  if (gameIndex >= gameWords.length) return
  const word = gameWords[gameIndex]

  els.card.innerHTML = `
    <div class="wd-game">
      <div class="wd-game-top">
        <span class="wd-progress">${gameIndex + 1} / ${gameWords.length}</span>
        <span class="wd-timer" id="wdTimer">0.0 с</span>
      </div>

      <div class="wd-game-prompt">🇬🇧 ЧТО ЗНАЧИТ?</div>

      <h2 class="wd-game-word">${esc(word.word)}</h2>

      <div class="wd-options">
        ${options.map((opt, i) => `
          <button class="wd-option" data-idx="${i}">
            <span class="wd-option-num">${i + 1}</span>
            <span class="wd-option-text">${esc(opt)}</span>
          </button>
        `).join('')}
      </div>

      <div class="wd-game-hint">нажми ответ или цифру 1–4</div>
    </div>
  `

  // Таймер обновления
  const timerEl = document.getElementById('wdTimer')
  const timerInterval = setInterval(() => {
    if (questionStart) {
      const elapsed = (Date.now() - questionStart) / 1000
      timerEl.textContent = elapsed.toFixed(1) + ' с'
    }
  }, 100)

  // Клик по варианту
  els.card.querySelectorAll('.wd-option').forEach(btn => {
    btn.addEventListener('click', () => {
      clearInterval(timerInterval)
      handleAnswer(parseInt(btn.dataset.idx, 10))
    })
  })

  // Клавиши 1-4
  const keyHandler = e => {
    if (e.key >= '1' && e.key <= '4') {
      const idx = parseInt(e.key, 10) - 1
      if (idx < options.length) {
        clearInterval(timerInterval)
        handleAnswer(idx)
        document.removeEventListener('keydown', keyHandler)
      }
    }
  }
  document.addEventListener('keydown', keyHandler)
  // Сохраним ссылку, чтобы можно было убрать (не критично)
  els.card._keyHandler = keyHandler
}

function handleAnswer(idx) {
  const word = gameWords[gameIndex]
  const chosen = options[idx]
  const correct = chosen === word.trans
  const elapsed = (Date.now() - questionStart) / 1000

  answerTimes.push(elapsed)
  if (correct) correctCount++
  else wrongWords.push({ word: word.word, correct: word.trans, chosen })

  // Подсветка правильного/неправильного
  els.card.querySelectorAll('.wd-option').forEach((btn, i) => {
    btn.disabled = true
    if (options[i] === word.trans) btn.classList.add('correct')
    else if (i === idx && !correct) btn.classList.add('wrong')
  })

  // Пауза 600 мс → следующее слово
  setTimeout(() => {
    gameIndex++
    showNextQuestion()
  }, 600)
}

// === ЭКРАН 3: РЕЗУЛЬТАТ ===
function finishGame() {
  currentScreen = SCREENS.RESULT

  // Обновляем статистику
  const wg = state.language.wordsGame || { streak: 0, lastPlayed: null, bestSeconds: null, totalGames: 0 }
  const today = todayKey()

  // Серия: если последний раз играли вчера или сегодня — продолжаем, иначе сброс
  if (wg.lastPlayed) {
    const last = new Date(wg.lastPlayed + 'T12:00:00')
    const diff = Math.round((new Date(today + 'T12:00:00') - last) / 86400000)
    wg.streak = diff <= 1 ? wg.streak + 1 : 1
  } else {
    wg.streak = 1
  }
  wg.lastPlayed = today
  wg.totalGames++

  const avgTime = answerTimes.reduce((a, b) => a + b, 0) / answerTimes.length
  if (!wg.bestSeconds || avgTime < wg.bestSeconds) wg.bestSeconds = avgTime
  state.language.wordsGame = wg
  saveState()

  renderCurrentScreen()
}

function renderResult() {
  const avgTime = answerTimes.reduce((a, b) => a + b, 0) / answerTimes.length
  const wg = state.language.wordsGame

  els.card.innerHTML = `
    <div class="wd-result">
      <div class="wd-result-emoji">${correctCount === gameWords.length ? '🏆' : correctCount >= gameWords.length * 0.7 ? '✨' : '💪'}</div>
      <h2 class="wd-result-title">Готово!</h2>

      <div class="wd-result-stats">
        <div class="wd-result-stat">
          <div class="wd-result-val">${correctCount} / ${gameWords.length}</div>
          <div class="wd-result-lab">правильных</div>
        </div>
        <div class="wd-result-stat">
          <div class="wd-result-val">${avgTime.toFixed(1)} с</div>
          <div class="wd-result-lab">среднее время</div>
        </div>
        <div class="wd-result-stat">
          <div class="wd-result-val">${wg.bestSeconds.toFixed(1)} с</div>
          <div class="wd-result-lab">рекорд</div>
        </div>
        <div class="wd-result-stat">
          <div class="wd-result-val">${wg.streak}</div>
          <div class="wd-result-lab">дней подряд</div>
        </div>
      </div>

      ${wrongWords.length ? `
        <div class="wd-wrong">
          <div class="wd-wrong-title">Разобрать ошибки:</div>
          ${wrongWords.map(w => `
            <div class="wd-wrong-item">
              <span class="wd-wrong-word">${esc(w.word)}</span>
              <span class="wd-wrong-arrow">→</span>
              <span class="wd-wrong-correct">${esc(w.correct)}</span>
              <span class="wd-wrong-chosen">(ты: ${esc(w.chosen)})</span>
            </div>
          `).join('')}
        </div>
      ` : '<div class="wd-perfect">Ни одной ошибки! Идеально 🌟</div>'}

      <div class="wd-result-actions">
        <button class="wd-btn primary" id="wdAgain">Ещё раз</button>
        <button class="wd-btn" id="wdHome">На главную</button>
      </div>
    </div>
  `

  document.getElementById('wdAgain').addEventListener('click', startGame)
  document.getElementById('wdHome').addEventListener('click', () => {
    currentScreen = SCREENS.LANDING
    renderCurrentScreen()
  })
}

// === ЭКРАН 4: АДМИНКА СЛОВ ===
function renderAdmin() {
  const dict = state.language.dictionary || []

  els.card.innerHTML = `
    <div class="wd-admin">
      <div class="wd-admin-head">
        <h2 class="wd-admin-title">Словарь</h2>
        <button class="wd-btn" id="wdBack">← Назад</button>
      </div>

      <div class="wd-admin-add">
        <h3 class="wd-admin-sub">Добавить слово</h3>
        <div class="wd-admin-row">
          <input class="wd-input" id="wdNewWord" placeholder="слово (например, persistent)" maxlength="50">
          <input class="wd-input" id="wdNewTrans" placeholder="перевод (настойчивый)" maxlength="50">
          <button class="wd-btn primary" id="wdAddOne">＋</button>
        </div>

        <h3 class="wd-admin-sub" style="margin-top:18px;">Или списком</h3>
        <textarea class="wd-textarea" id="wdBulk" placeholder="одно слово на строку, формат:&#10;run into - случайно встретить&#10;in light of - в свете, с учётом"></textarea>
        <button class="wd-btn" id="wdAddBulk">Добавить список</button>
      </div>

      <div class="wd-admin-list">
        <h3 class="wd-admin-sub">Всего слов: ${dict.length}</h3>
        <ul class="wd-list">
          ${dict.length ? dict.map((w, i) => `
            <li class="wd-list-item">
              <span class="wd-list-word">${esc(w.word)}</span>
              <span class="wd-list-trans">${esc(w.trans)}</span>
              <button class="wd-list-del" data-idx="${i}" title="Удалить">×</button>
            </li>
          `).join('') : '<li class="wd-list-empty">Словарь пуст. Добавь первое слово выше.</li>'}
        </ul>
      </div>
    </div>
  `

  document.getElementById('wdBack').addEventListener('click', () => {
    currentScreen = SCREENS.LANDING
    renderCurrentScreen()
  })

  // Добавление одного слова
  const addOne = () => {
    const wordEl = document.getElementById('wdNewWord')
    const transEl = document.getElementById('wdNewTrans')
    const word = wordEl.value.trim()
    const trans = transEl.value.trim()
    if (!word || !trans) return
    if (!state.language.dictionary) state.language.dictionary = []
    if (state.language.dictionary.some(w => w.word.toLowerCase() === word.toLowerCase())) {
      alert('Такое слово уже есть')
      return
    }
    state.language.dictionary.push({ word, trans, emoji: '📖' })
    saveState()
    wordEl.value = ''
    transEl.value = ''
    wordEl.focus()
    renderAdmin()
  }
  document.getElementById('wdAddOne').addEventListener('click', addOne)
  document.getElementById('wdNewTrans').addEventListener('keydown', e => { if (e.key === 'Enter') addOne() })

  // Массовое добавление
  document.getElementById('wdAddBulk').addEventListener('click', () => {
    const text = document.getElementById('wdBulk').value
    const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
    let added = 0
    if (!state.language.dictionary) state.language.dictionary = []
    lines.forEach(line => {
      const parts = line.split(/[-–—:]/).map(s => s.trim())
      if (parts.length >= 2) {
        const [word, trans] = parts
        if (word && trans && !state.language.dictionary.some(w => w.word.toLowerCase() === word.toLowerCase())) {
          state.language.dictionary.push({ word, trans, emoji: '📖' })
          added++
        }
      }
    })
    if (added) {
      saveState()
      document.getElementById('wdBulk').value = ''
      renderAdmin()
    } else {
      alert('Не удалось распознать ни одной пары. Формат: слово - перевод')
    }
  })

  // Удаление
  els.card.querySelectorAll('.wd-list-del').forEach(btn => {
    btn.addEventListener('click', () => {
      state.language.dictionary.splice(parseInt(btn.dataset.idx, 10), 1)
      saveState()
      renderAdmin()
    })
  })
}