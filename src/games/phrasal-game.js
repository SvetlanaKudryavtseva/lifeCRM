// ============================================================
//  games/phrasal-game.js — ИГРА 2 «PHRASAL PAIRS»
<<<<<<< HEAD
//  Начальный экран в прежнем виде. В бою два шага:
//  существительное-партнёр (ошибка не гасит выбор) → перевод
//  глагола → новое слово. Ошибки уходят в банк повторения.
=======
//  Два шага: существительное-партнёр (ошибка не гасит выбор)
//  → перевод глагола → новое слово.
//  Время боя посекундно уходит в категорию «Английский язык».
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
// ============================================================

import { state, saveState, dateKey } from '../state.js'
import * as store from '../words-store.js'
import * as S from './shell.js'
import { beginPlay, endPlay, openFocusTimer, focusCategoryName } from './focus-bridge.js'
import DATA from '../data/collocations.json'

const PAIRS = DATA.pairs
const NOUN_POOL = [...new Set([...PAIRS.map(p => p.noun), ...DATA.extraNouns])]
const todayKey = () => dateKey(new Date())
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function partOfDay() {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { label: 'УТРО', fr: 'bonjour' }
  if (h >= 12 && h < 18) return { label: 'ДЕНЬ', fr: 'bon après-midi' }
  if (h >= 18 && h < 23) return { label: 'ВЕЧЕР', fr: 'bonsoir' }
  return { label: 'НОЧЬ', fr: 'bonne nuit' }
}

let tickTimer = null
let nextTimeout = null
const game = { queue: [], i: 0, stage: 1, options: [], start: 0, locked: false, attempts: 0, wrongNouns: [], wrongTrans: [], missed: [], times: [], clean: 0, token: 0, nounPicked: null }

function ensureStats() {
  if (!state.language) state.language = {}
  if (!state.language.phrasalGame) state.language.phrasalGame = { streak: 0, lastPlayed: null, bestSeconds: null, totalGames: 0 }
  return state.language.phrasalGame
}
export function stats() { ensureStats(); return state.language.phrasalGame }

<<<<<<< HEAD
// Полная остановка циклов игры (при смене игры и выходе)
=======
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
export function stop() {
  clearInterval(tickTimer); tickTimer = null
  clearTimeout(nextTimeout); nextTimeout = null
  game.token++
  game.locked = true
<<<<<<< HEAD
}

// === НАЧАЛЬНЫЙ ЭКРАН ИГРЫ ===
=======
  endPlay()
}

// === НАЧАЛЬНЫЙ ЭКРАН ===
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
export function landing() {
  store.ensureLanguage()
  const p = partOfDay()
  const s = stats()
  const bank = store.mistakeCount('self')
  const date = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).toUpperCase()
  const html = `
    <div class="gm-page">
      <div class="gm-landing">
        <div class="gm-meta"><span>(02) ${p.label} · PHRASAL PAIRS</span><span>${date}</span></div>
        <div class="gm-fr">${p.fr}, ${S.esc(state.user?.name || 'Света')}</div>
        <h2 class="gm-title">ПЕРЕЗАГРУЗИ<br>ГОЛОВУ</h2>
        <p class="gm-sub">сначала существительное-партнёр, затем перевод глагола — и только потом новое слово</p>
        <div class="gm-diagram">
          <span class="gm-dia-verb">put off</span><span class="gm-dia-plus">+</span><span class="gm-dia-noun">issue</span><span class="gm-dia-arrow">→</span><span class="gm-dia-trans">откладывать</span>
        </div>
        ${bank ? `<div class="gm-review-note">🔁 ${bank} пар${bank === 1 ? 'а' : bank < 5 ? 'ы' : ''} с ошибками ждут в повторении WORD SPRINT</div>` : '<div class="gm-review-note clean">Банк ошибок пуст — пары идут с чистого листа 🌿</div>'}
        <div class="gm-stats">
          <div class="gm-stat"><div class="gm-stat-val">${s.streak || 0}</div><div class="gm-stat-lab">дней подряд</div></div>
          <div class="gm-stat"><div class="gm-stat-val">${s.bestSeconds ? s.bestSeconds.toFixed(1).replace('.', ',') : '—'}</div><div class="gm-stat-lab">рекорд, сек</div></div>
          <div class="gm-stat"><div class="gm-stat-val">${PAIRS.length}</div><div class="gm-stat-lab">пар в колоде</div></div>
        </div>
        <button class="gm-start center amber" id="gmStart">Начать: PHRASAL PAIRS</button>
        <div class="gm-focus-note">⏱ время боя само уходит в таймер фокуса → <b>${S.esc(focusCategoryName())}</b></div>
        <button class="gm-admin-link" id="gmManage">📚 фразовые глаголы — в кабинете</button>
      </div>
    </div>`
  S.mount(html, root => {
    root.querySelector('#gmStart').addEventListener('click', () => { S.beep('tap'); start() })
    root.querySelector('#gmManage').addEventListener('click', () => {
      stop()
      S.hide()
      document.getElementById('english-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, e => { if (e.key === 'Enter') start() }, landing)
}

// === БОЙ ===
export function start() {
  store.ensureLanguage()
  S.ensureAudioMeta()
  stop()
  game.queue = S.shuffle(PAIRS)
  game.i = 0; game.missed = []; game.times = []; game.clean = 0
  beginPlay('phrasal')
  nextWord()
  return true
}

function nextWord() {
  clearInterval(tickTimer); tickTimer = null
  if (game.i >= game.queue.length) return finish()
  game.stage = 1
  game.attempts = 0
  game.wrongNouns = []; game.wrongTrans = []
  game.nounPicked = null
  game.start = Date.now()
  game.locked = false
  game.token++
  buildOptions()
  render()
}

function buildOptions() {
  const p = game.queue[game.i]
  if (game.stage === 1) {
    const wrong = S.shuffle(NOUN_POOL.filter(n => n !== p.noun)).slice(0, 3)
    game.options = S.shuffle([p.noun, ...wrong])
  } else {
    const wrong = S.shuffle(PAIRS.filter(x => x.verb !== p.verb)).slice(0, 3).map(x => x.trans)
    game.options = S.shuffle([p.trans, ...wrong])
  }
}

function render() {
  clearInterval(tickTimer); tickTimer = null
  const p = game.queue[game.i]
  if (!p) return finish()
  const m = S.muted()
  const canSpeak = 'speechSynthesis' in window
  const step1 = game.stage === 1
  const html = `
    <div class="gm-page">
      <div class="gm-play">
        <div class="gm-meta">
          <span>${game.i + 1} / ${game.queue.length}</span>
          <span class="gm-attempt" id="gmAttempt">попытка ${game.attempts + 1}</span>
          <span class="gm-timer" id="gmTimer">0,0 с</span>
        </div>
        <div class="gm-phase ${step1 ? 'step1' : 'step2'}">
          <span class="gm-phase-kicker">${step1 ? 'STEP 1 · COLLOCATION' : 'STEP 2 · MEANING'}</span>
          <h3 class="gm-phase-title">${step1 ? 'PARTNER NOUN' : 'RUSSIAN MEANING'}</h3>
          <span class="gm-phase-ru">${step1 ? 'выбери существительное, с которым живёт этот глагол' : 'теперь выбери перевод фразового глагола'}</span>
        </div>
        <div class="gm-prompt">${step1 ? '🤝 С ЧЕМ СОГЛАСУЕТСЯ?' : '🇷🇺 ЧТО ЗНАЧИТ?'}</div>
        <div class="gm-word-row">
          <h2 class="gm-word">${S.esc(p.verb)}</h2>
          <button class="gm-speak ${m || !canSpeak ? 'off' : ''}" id="gmSayVerb" ${m || !canSpeak ? 'disabled' : ''} title="${m ? 'Звук выключен — включи 🔊 сверху' : 'Прослушать глагол'}">🔊</button>
        </div>
        ${!step1 ? `<div class="gm-pair"><span class="gm-pair-verb">${S.esc(p.verb)}</span><span class="gm-pair-plus">+</span><span class="gm-pair-noun">${S.esc(game.nounPicked)}</span><span class="gm-pair-ok">✓</span><span class="gm-pair-ru">${S.esc(p.nounRu)}</span></div>` : ''}
        <div class="gm-retry" id="gmRetry" hidden><span class="gm-retry-en"></span><span class="gm-retry-ru"></span></div>
        <div class="gm-options">
          ${game.options.map((o, i) => `<button class="gm-option" data-idx="${i}"><span class="gm-option-num">${i + 1}</span><span>${S.esc(o)}</span></button>`).join('')}
        </div>
        <div class="gm-hint">${step1 ? 'неверный вариант гаснет — выбор продолжается, пока не найдёшь пару' : 'верный перевод открывает следующее слово'}</div>
      </div>
    </div>`
  S.mount(html, bind, keys, render)
}

function bind(root) {
  const t = root.querySelector('#gmTimer')
  tickTimer = setInterval(() => {
    if (!t.isConnected) { clearInterval(tickTimer); tickTimer = null; return }
    t.textContent = ((Date.now() - game.start) / 1000).toFixed(1).replace('.', ',') + ' с'
  }, 100)
  root.querySelectorAll('.gm-option').forEach(b => b.addEventListener('click', () => answer(+b.dataset.idx)))
  const say = root.querySelector('#gmSayVerb')
  const p = game.queue[game.i]
  say.addEventListener('click', () => S.speak(p.verb, say))
  if (game.stage === 1) S.speak(p.verb, say)
}
function keys(e) {
  if (game.locked || e.key < '1' || e.key > '4') return
  const i = +e.key - 1
  const btn = document.querySelectorAll('#games-overlay .gm-option')[i]
  if (btn && !btn.disabled && i < game.options.length) answer(i)
}

function answer(idx) {
  if (game.locked) return
  const p = game.queue[game.i]
  if (!p) return
  const btns = document.querySelectorAll('#games-overlay .gm-option')
  const correct = game.stage === 1 ? p.noun : p.trans
  const ok = game.options[idx] === correct

  if (ok) {
    game.locked = true
    btns.forEach((b, i) => { b.disabled = true; if (game.options[i] === correct) b.classList.add('correct') })
    const token = ++game.token
    if (game.stage === 1) {
      S.beep('step')
      game.nounPicked = p.noun
      nextTimeout = setTimeout(() => {
        if (token !== game.token) return
        game.stage = 2
        game.locked = false
        buildOptions()
        render()
      }, 650)
    } else {
      S.beep('ok')
      clearInterval(tickTimer); tickTimer = null
      game.times.push((Date.now() - game.start) / 1000)
      if (game.attempts === 0) {
        game.clean++
        store.clearMiss('self', p.verb)
      }
      nextTimeout = setTimeout(() => { if (token !== game.token) return; game.i++; nextWord() }, 650)
    }
    return
  }

  if (game.attempts === 0) {
    const entry = store.findWord('self', p.verb)?.entry || { word: p.verb, trans: p.trans }
    store.recordMiss('self', entry, 'phrasal-verbs')
    game.missed.push({ pair: p, wrongNouns: game.wrongNouns, wrongTrans: game.wrongTrans })
  }
  game.attempts++
  if (game.stage === 1) game.wrongNouns.push(game.options[idx])
  else game.wrongTrans.push(game.options[idx])
  btns[idx].disabled = true
  btns[idx].classList.add('wrong')
  S.beep('no')
  const phrase = S.pickPhrase()
  const banner = document.querySelector('#games-overlay #gmRetry')
  if (banner) {
    banner.hidden = false
    banner.querySelector('.gm-retry-en').textContent = phrase.en
    banner.querySelector('.gm-retry-ru').textContent = phrase.ru
    banner.classList.remove('pop'); void banner.offsetWidth; banner.classList.add('pop')
  }
  const a = document.querySelector('#games-overlay #gmAttempt')
  if (a) a.textContent = 'попытка ' + (game.attempts + 1)
  const token = ++game.token
  game.locked = true
  const unlock = () => { if (token === game.token) game.locked = false }
  if (!S.muted() && 'speechSynthesis' in window) { S.speak(phrase.en, null, unlock); setTimeout(unlock, 2600) }
  else setTimeout(unlock, 900)
}

function finish() {
  clearInterval(tickTimer); tickTimer = null
<<<<<<< HEAD
=======
  const earned = endPlay()
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
  const s = ensureStats()
  const today = todayKey()
  const avg = game.times.length ? game.times.reduce((a, b) => a + b, 0) / game.times.length : 0
  if (s.lastPlayed !== today) {
    const diff = s.lastPlayed ? Math.round((new Date(today + 'T12:00:00') - new Date(s.lastPlayed + 'T12:00:00')) / 86400000) : 99
    s.streak = diff === 1 ? (s.streak || 0) + 1 : 1
    s.lastPlayed = today
  } else if (!s.streak) s.streak = 1
  s.totalGames = (s.totalGames || 0) + 1
  if (avg && (!s.bestSeconds || avg < s.bestSeconds)) s.bestSeconds = avg
<<<<<<< HEAD
=======
  if (state.focus?.englishGames) state.focus.englishGames.sessions = (state.focus.englishGames.sessions || 0) + 1
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
  saveState()
  renderResult(earned)
}

function renderResult(earned = 0) {
  const s = stats()
  const avg = game.times.length ? game.times.reduce((a, b) => a + b, 0) / game.times.length : 0
  const perfect = game.clean === game.queue.length
  const m = S.muted()
  const canSpeak = 'speechSynthesis' in window
  const html = `
    <div class="gm-page">
      <div class="gm-result">
        <div class="gm-result-emoji">${perfect ? '🏆' : game.clean >= game.queue.length * .7 ? '✨' : '💪'}</div>
        <h2 class="gm-result-title">${perfect ? 'Все пары с первой попытки!' : 'Готово!'}</h2>
        <div class="gm-result-stats">
          <div class="gm-rstat"><div class="gm-rval">${game.clean}/${game.queue.length}</div><div class="gm-rlab">чистых раундов</div></div>
          <div class="gm-rstat"><div class="gm-rval">${avg.toFixed(1).replace('.', ',')} с</div><div class="gm-rlab">среднее на слово</div></div>
          <div class="gm-rstat"><div class="gm-rval">${s.bestSeconds ? s.bestSeconds.toFixed(1).replace('.', ',') : '—'} с</div><div class="gm-rlab">рекорд</div></div>
          <div class="gm-rstat"><div class="gm-rval">${s.streak}</div><div class="gm-rlab">дней подряд</div></div>
        </div>
        <div class="gm-focus-earn">
          <span class="gm-earn-ico">⏱</span>
          <span class="gm-earn-text"><b>+${mmss(earned)}</b> записано в таймер фокуса · категория «${S.esc(focusCategoryName())}»</span>
          <button class="gm-earn-btn" id="gmOpenFocus">Открыть таймер</button>
        </div>
        <div class="gm-bank-note">В банке повторения: <b>${store.mistakeCount('self')}</b> — ошибочные пары придут в WORD SPRINT первыми.</div>
        ${game.missed.length ? `
          <div class="gm-wrong">
            <div class="gm-wrong-title">Разобрать пары — существительное, перевод и пример</div>
            ${game.missed.map((w, i) => `
              <div class="gm-wrong-item">
                <div class="gm-wrong-head">
                  <b class="gm-w">${S.esc(w.pair.verb)} + ${S.esc(w.pair.noun)}</b>
                  <span class="gm-arrow">→</span>
                  <span class="gm-ok">${S.esc(w.pair.trans)}</span>
                  <span class="gm-chosen">${w.wrongNouns.length ? 'не те пары: ' + S.esc(w.wrongNouns.join(', ')) : ''}${w.wrongTrans.length ? ' не те переводы: ' + S.esc(w.wrongTrans.join(', ')) : ''}</span>
                </div>
                <div class="gm-example">
                  <button class="gm-speak ${m || !canSpeak ? 'off' : ''}" data-speak="${i}" ${m || !canSpeak ? 'disabled' : ''} title="${m ? 'Звук выключен' : 'Прослушать пример'}">🔊</button>
                  <div class="gm-example-text"><span class="gm-en">${S.esc(w.pair.example)}</span><span class="gm-ru">${S.esc(w.pair.exampleRu)}</span></div>
                </div>
              </div>`).join('')}
          </div>` : '<div class="gm-perfect">Ни одной ошибки — пары сидят крепко 🌟</div>'}
        <div class="gm-result-actions">
          <button class="gm-start" id="gmAgain">Ещё раз</button>
          <button class="gm-ghost" id="gmHub">← начальный экран</button>
          <button class="gm-ghost" id="gmEnter">В кабинет →</button>
        </div>
      </div>
    </div>`
  S.mount(html, root => {
    root.querySelector('#gmAgain').addEventListener('click', () => start())
    root.querySelector('#gmHub').addEventListener('click', () => S.hub())
    root.querySelector('#gmEnter').addEventListener('click', () => { stop(); S.hide() })
<<<<<<< HEAD
=======
    root.querySelector('#gmOpenFocus').addEventListener('click', openFocusTimer)
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
    root.querySelectorAll('.gm-speak').forEach(b => b.addEventListener('click', () => {
      S.speak(game.missed[+b.dataset.speak].pair.example, b)
    }))
  }, null, () => renderResult(earned))
}