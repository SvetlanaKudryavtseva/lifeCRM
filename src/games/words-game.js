// ============================================================
//  games/words-game.js — ИГРА 1 «WORD SPRINT»
//  Начальный экран прежнего вида. В бою: REVIEW → тема.
//  Всё время боя уходит в таймер фокуса, категория
//  «Английский язык» — через focus-bridge, посекундно.
// ============================================================

import { state, saveState, dateKey } from '../state.js'
import * as store from '../words-store.js'
import * as S from './shell.js'
import { beginPlay, endPlay, openFocusTimer, focusCategoryName } from './focus-bridge.js'

let tickTimer = null
let nextTimeout = null
const game = { dict: 'self', topicId: null, queue: [], i: 0, correct: 0, firstTry: 0, missed: [], times: [], options: [], start: 0, locked: false, attempts: 0, wrongPicks: [], token: 0, cleared: 0 }

const todayKey = () => dateKey(new Date())
const mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
function partOfDay() {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { label: 'УТРО', fr: 'bonjour' }
  if (h >= 12 && h < 18) return { label: 'ДЕНЬ', fr: 'bon après-midi' }
  if (h >= 18 && h < 23) return { label: 'ВЕЧЕР', fr: 'bonsoir' }
  return { label: 'НОЧЬ', fr: 'bonne nuit' }
}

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
  const d = store.mode()
  const s = store.stats(d)
  const t = store.topicById(d, store.activeTopicId(d))
  const review = store.reviewQueue(d)
  const date = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).toUpperCase()
  const greet = d === 'svyat' ? 'hello, Svyat!' : `${p.fr}, ${S.esc(state.user?.name || 'Света')}`
  const html = `
    <div class="gm-page">
      <div class="gm-landing">
        <div class="gm-meta"><span>(01) ${p.label} · WORD SPRINT</span><span>${date}</span></div>
        <div class="gm-fr">${greet}</div>
        <h2 class="gm-title">ПЕРЕЗАГРУЗИ<br>ГОЛОВУ</h2>
        <p class="gm-sub">${d === 'svyat' ? 'Слушай слово, выбирай перевод и пробуй ещё, пока не попадёшь' : 'Английские слова на скорость — и кабинет откроется'}</p>
        <div class="gm-modes">
          ${store.DICTS.map(x => `<button class="gm-mode ${d === x.id ? 'active' : ''}" data-mode="${x.id}">🇬🇧 ${x.label}</button>`).join('')}
        </div>
        <div class="gm-topic-chips">
          ${store.topics(d).map(x => `<button class="gm-topic ${x.id === t?.id ? 'active' : ''}" data-topic="${x.id}">${S.esc(x.title)}</button>`).join('')}
        </div>
        ${review.length ? `<div class="gm-review-note">🔁 В начале игры — <b>REVIEW</b>: ${review.length} слов${review.length === 1 ? 'о' : review.length < 5 ? 'а' : ''} с ошибками прошлых раз</div>` : '<div class="gm-review-note clean">Банк ошибок пуст — повторение не нужно 🌿</div>'}
        <div class="gm-stats">
          <div class="gm-stat"><div class="gm-stat-val">${s.streak || 0}</div><div class="gm-stat-lab">дней подряд</div></div>
          <div class="gm-stat"><div class="gm-stat-val">${s.bestSeconds ? s.bestSeconds.toFixed(1).replace('.', ',') : '—'}</div><div class="gm-stat-lab">рекорд, сек</div></div>
          <div class="gm-stat"><div class="gm-stat-val">${t ? t.words.length : 0}</div><div class="gm-stat-lab">слов в теме</div></div>
        </div>
        <button class="gm-start center" id="gmStart">Начать${t ? ': ' + S.esc(t.title) : ''}</button>
        <div class="gm-focus-note">⏱ время боя само уходит в таймер фокуса → <b>${S.esc(focusCategoryName())}</b></div>
        <button class="gm-admin-link" id="gmManage">📚 темы и слова — в кабинете</button>
      </div>
    </div>`
  S.mount(html, root => {
    root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { store.setMode(b.dataset.mode); S.beep('tap'); landing() }))
    root.querySelectorAll('[data-topic]').forEach(b => b.addEventListener('click', () => { store.setActiveTopic(store.mode(), b.dataset.topic); S.beep('tap'); landing() }))
    root.querySelector('#gmStart').addEventListener('click', () => { S.beep('tap'); start() })
    root.querySelector('#gmManage').addEventListener('click', () => {
      stop()
      S.hide()
      document.getElementById('english-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, e => { if (e.key === 'Enter') start() }, landing)
}

// === БОЙ ===
export function start(preset = null) {
  store.ensureLanguage()
  S.ensureAudioMeta()
  stop()
  if (preset?.dict) store.setMode(preset.dict)
  if (preset?.topicId) store.setActiveTopic(preset.dict || store.mode(), preset.topicId)
  const d = store.mode()
  const tid = store.activeTopicId(d)
  const main = store.wordsOf(d, tid)
  if (store.allWords(d).length < 4 || !main.length) {
    S.toastMsg('В теме меньше четырёх слов — добавь слова в разделе «Английский язык»')
    landing()
    return false
  }
  game.dict = d; game.topicId = tid
  game.queue = [...store.reviewQueue(d), ...S.shuffle(main).map(w => ({ entry: w, topicId: tid, kind: 'main' }))]
  game.i = 0; game.correct = 0; game.firstTry = 0; game.missed = []; game.times = []; game.cleared = 0
  beginPlay('words')
  nextQuestion()
  return true
}

function nextQuestion() {
  clearInterval(tickTimer); tickTimer = null
  if (game.i >= game.queue.length) return finish()
  const cur = game.queue[game.i]
  const pool = store.allWords(game.dict).filter(x => x.word !== cur.entry.word)
  game.options = S.shuffle([cur.entry.trans, ...S.shuffle(pool).slice(0, 3).map(x => x.trans)])
  game.start = Date.now()
  game.locked = false; game.attempts = 0; game.wrongPicks = []
  game.token++
  renderGame()
}

function phaseInfo() {
  const cur = game.queue[game.i]
  const phaseItems = game.queue.filter(q => q.kind === cur.kind)
  const idx = phaseItems.indexOf(cur) + 1
  if (cur.kind === 'review') return { kicker: 'PHASE 1', title: 'REVIEW', ru: 'повторение слов, в которых были ошибки', idx, total: phaseItems.length, cls: 'review' }
  const t = store.topicById(game.dict, game.topicId)
  const hasReview = game.queue.some(q => q.kind === 'review')
  return { kicker: hasReview ? 'PHASE 2' : 'PHASE 1', title: (t?.title || 'TOPIC').toUpperCase(), ru: t?.titleRu || '', idx, total: phaseItems.length, cls: 'main' }
}

function renderGame() {
  clearInterval(tickTimer); tickTimer = null
  const cur = game.queue[game.i]
  if (!cur) return finish()
  const w = cur.entry
  const ph = phaseInfo()
  const svyat = game.dict === 'svyat'
  const m = S.muted()
  const canSpeak = 'speechSynthesis' in window
  const html = `
    <div class="gm-page">
      <div class="gm-play">
        <div class="gm-meta">
          <span>${ph.idx} / ${ph.total}</span>
          ${svyat ? '<span class="gm-attempt" id="gmAttempt">попытка 1</span>' : ''}
          <span class="gm-timer" id="gmTimer">0,0 с</span>
        </div>
        <div class="gm-phase ${ph.cls}">
          <span class="gm-phase-kicker">${ph.kicker}</span>
          <h3 class="gm-phase-title">${S.esc(ph.title)}</h3>
          <span class="gm-phase-ru">${S.esc(ph.ru)}</span>
        </div>
        <div class="gm-prompt">🇬🇧 ЧТО ЗНАЧИТ?</div>
        <div class="gm-word-row">
          ${w.emoji ? `<span class="gm-pic">${w.emoji}</span>` : ''}
          <h2 class="gm-word">${S.esc(w.word)}</h2>
        </div>
        ${svyat ? `
          <div class="gm-sayrow">
            <button class="gm-speak ${m || !canSpeak ? 'off' : ''}" id="gmSayWord" ${m || !canSpeak ? 'disabled' : ''}
              title="${!canSpeak ? 'Браузер не поддерживает озвучку' : m ? 'Звук выключен — включи 🔊 сверху' : 'Прослушать слово ещё раз'}">🔊</button>
            <span class="gm-sayhint">${m ? 'звук выключен' : 'слово произносится само — нажми, чтобы повторить'}</span>
          </div>` : ''}
        <div class="gm-retry" id="gmRetry" hidden><span class="gm-retry-en"></span><span class="gm-retry-ru"></span></div>
        <div class="gm-options">
          ${game.options.map((o, i) => `<button class="gm-option" data-idx="${i}"><span class="gm-option-num">${i + 1}</span><span>${S.esc(o)}</span></button>`).join('')}
        </div>
        <div class="gm-hint">${svyat ? 'ошибся? пробуй ещё, пока не попадёшь — цифры 1–4 тоже работают' : 'нажми ответ или цифру 1–4'}</div>
      </div>
    </div>`
  S.mount(html, bindGame, keys, renderGame)
}

function bindGame(root) {
  const t = root.querySelector('#gmTimer')
  tickTimer = setInterval(() => {
    if (!t.isConnected) { clearInterval(tickTimer); tickTimer = null; return }
    t.textContent = ((Date.now() - game.start) / 1000).toFixed(1).replace('.', ',') + ' с'
  }, 100)
  root.querySelectorAll('.gm-option').forEach(b => b.addEventListener('click', () => answer(+b.dataset.idx)))
  if (game.dict === 'svyat') {
    const say = root.querySelector('#gmSayWord')
    const w = game.queue[game.i].entry
    say.addEventListener('click', () => S.speak(w.word, say))
    S.speak(w.word, say)
  }
}
function keys(e) {
  if (game.locked || e.key < '1' || e.key > '4') return
  const i = +e.key - 1
  const btn = document.querySelectorAll('#games-overlay .gm-option')[i]
  if (btn && !btn.disabled && i < game.options.length) answer(i)
}

function answer(idx) {
  if (game.locked) return
  const cur = game.queue[game.i]
  if (!cur) return
  const w = cur.entry
  const ok = game.options[idx] === w.trans
  const btns = document.querySelectorAll('#games-overlay .gm-option')

  if (ok) {
    game.locked = true
    clearInterval(tickTimer); tickTimer = null
    game.times.push((Date.now() - game.start) / 1000)
    game.correct++
    if (game.attempts === 0) {
      game.firstTry++
      if (cur.kind === 'review') { store.clearMiss(game.dict, w.word); game.cleared++ }
    } else game.missed.push({ entry: w, chosen: game.wrongPicks.join(', ') })
    S.beep('ok')
    btns.forEach((b, i) => { b.disabled = true; if (game.options[i] === w.trans) b.classList.add('correct') })
    const token = ++game.token
    nextTimeout = setTimeout(() => { if (token !== game.token) return; game.i++; nextQuestion() }, 500)
    return
  }

  if (game.attempts === 0) store.recordMiss(game.dict, w, cur.topicId)

  if (game.dict === 'self') {
    game.locked = true
    clearInterval(tickTimer); tickTimer = null
    game.times.push((Date.now() - game.start) / 1000)
    game.missed.push({ entry: w, chosen: game.options[idx] })
    S.beep('no')
    btns.forEach((b, i) => {
      b.disabled = true
      if (game.options[i] === w.trans) b.classList.add('correct')
      else if (i === idx) b.classList.add('wrong')
    })
    const token = ++game.token
    nextTimeout = setTimeout(() => { if (token !== game.token) return; game.i++; nextQuestion() }, 900)
    return
  }

  game.locked = true
  game.attempts++
  game.wrongPicks.push(game.options[idx])
  btns[idx].disabled = true
  btns[idx].classList.add('wrong')
  S.beep('no')
  const p = S.pickPhrase()
  const banner = document.querySelector('#games-overlay #gmRetry')
  if (banner) {
    banner.hidden = false
    banner.querySelector('.gm-retry-en').textContent = p.en
    banner.querySelector('.gm-retry-ru').textContent = p.ru
    banner.classList.remove('pop'); void banner.offsetWidth; banner.classList.add('pop')
  }
  const a = document.querySelector('#games-overlay #gmAttempt')
  if (a) a.textContent = 'попытка ' + (game.attempts + 1)
  const token = ++game.token
  const unlock = () => { if (token === game.token) game.locked = false }
  if (!S.muted() && 'speechSynthesis' in window) { S.speak(p.en, null, unlock); setTimeout(unlock, 2600) }
  else setTimeout(unlock, 900)
}

function finish() {
  clearInterval(tickTimer); tickTimer = null
<<<<<<< HEAD
=======
  const earned = endPlay()
>>>>>>> 98f7963a01d6d9847aa144efb75d413cd4300c13
  const s = store.stats(game.dict)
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
  const s = store.stats(game.dict)
  const avg = game.times.length ? game.times.reduce((a, b) => a + b, 0) / game.times.length : 0
  const score = game.dict === 'svyat' ? game.firstTry : game.correct
  const perfect = score === game.queue.length
  const m = S.muted()
  const canSpeak = 'speechSynthesis' in window
  const bank = store.mistakeCount(game.dict)
  const html = `
    <div class="gm-page">
      <div class="gm-result">
        <div class="gm-result-emoji">${perfect ? '🏆' : score >= game.queue.length * .7 ? '✨' : '💪'}</div>
        <h2 class="gm-result-title">${perfect ? 'Безупречно!' : 'Готово!'}</h2>
        <div class="gm-result-stats">
          <div class="gm-rstat"><div class="gm-rval">${score}/${game.queue.length}</div><div class="gm-rlab">${game.dict === 'svyat' ? 'с первой попытки' : 'правильных'}</div></div>
          <div class="gm-rstat"><div class="gm-rval">${avg.toFixed(1).replace('.', ',')} с</div><div class="gm-rlab">среднее</div></div>
          <div class="gm-rstat"><div class="gm-rval">${s.bestSeconds ? s.bestSeconds.toFixed(1).replace('.', ',') : '—'} с</div><div class="gm-rlab">рекорд</div></div>
          <div class="gm-rstat"><div class="gm-rval">${s.streak}</div><div class="gm-rlab">дней подряд</div></div>
        </div>
        <div class="gm-focus-earn">
          <span class="gm-earn-ico">⏱</span>
          <span class="gm-earn-text"><b>+${mmss(earned)}</b> записано в таймер фокуса · категория «${S.esc(focusCategoryName())}»</span>
          <button class="gm-earn-btn" id="gmOpenFocus">Открыть таймер</button>
        </div>
        <div class="gm-bank-note">${game.cleared ? `🌿 Из повторения ушло ${game.cleared} слов. ` : ''}В банке повторения: <b>${bank}</b> — они придут в следующую игру первыми.</div>
        ${game.missed.length ? `
          <div class="gm-wrong">
            <div class="gm-wrong-title">Разобрать ошибки — слово, перевод и живой пример</div>
            ${game.missed.map((w, i) => {
              const ex = store.exampleFor(w.entry)
              return `
              <div class="gm-wrong-item">
                <div class="gm-wrong-head"><b class="gm-w">${S.esc(w.entry.word)}</b><span class="gm-arrow">→</span><span class="gm-ok">${S.esc(w.entry.trans)}</span><span class="gm-chosen">ты: ${S.esc(w.chosen)}</span></div>
                <div class="gm-example">
                  <button class="gm-speak ${m || !canSpeak ? 'off' : ''}" data-speak="${i}" ${m || !canSpeak ? 'disabled' : ''} title="${m ? 'Звук выключен' : 'Прослушать пример'}">🔊</button>
                  <div class="gm-example-text"><span class="gm-en">${S.esc(ex.en)}</span>${ex.ru ? `<span class="gm-ru">${S.esc(ex.ru)}</span>` : ''}</div>
                </div>
              </div>`
            }).join('')}
          </div>` : '<div class="gm-perfect">Ни одной ошибки — слова сидят крепко 🌟</div>'}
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
      const w = game.missed[+b.dataset.speak]
      S.speak(store.exampleFor(w.entry).en, b)
    }))
  }, null, () => renderResult(earned))
}