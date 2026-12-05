// ============================================================
//  words.js — движок игры «Перезагрузи голову» (без контента)
//  Фазы: REVIEW (повторение ошибок) → тема. Слова и темы живут
//  в words-store.js и src/data/*.json, управление — в кабинете.
// ============================================================

import { state, saveState, dateKey } from './state.js'
import * as store from './words-store.js'
import './words.css'

const RETRY_PHRASES = [
  { en: 'Try again!', ru: 'Попробуй ещё!' },
  { en: 'Not quite — have another go!', ru: 'Не совсем — попробуй ещё раз!' },
  { en: 'Almost! Try once more!', ru: 'Почти! Попробуй ещё разок!' },
  { en: 'Give it another shot!', ru: 'Сделай ещё одну попытку!' },
  { en: 'Oops! Try again!', ru: 'Упс! Попробуй ещё!' },
  { en: 'You can do it — try again!', ru: 'Ты сможешь — попробуй ещё!' },
  { en: 'So close! One more try!', ru: 'Так близко! Ещё одна попытка!' },
  { en: 'Keep going — try again!', ru: 'Продолжай — попробуй ещё!' }
]

let overlay = null
let screen = 'landing'
let tickTimer = null, nextTimeout = null, keyHandler = null, audioCtx = null, lastPhrase = -1
const game = { dict: 'self', topicId: null, queue: [], i: 0, correct: 0, firstTry: 0, missed: [], times: [], options: [], start: 0, locked: false, attempts: 0, wrongPicks: [], token: 0, cleared: 0 }

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const shuffle = a => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));[r[i], r[j]] = [r[j], r[i]] } return r }
const todayKey = () => dateKey(new Date())

function partOfDay() {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { label: 'УТРО', fr: 'bonjour' }
  if (h >= 12 && h < 18) return { label: 'ДЕНЬ', fr: 'bon après-midi' }
  if (h >= 18 && h < 23) return { label: 'ВЕЧЕР', fr: 'bonsoir' }
  return { label: 'НОЧЬ', fr: 'bonne nuit' }
}

// Подсветка ударного слова внутри фразы/примера
function markWord(sentence, word, focus) {
  const target = focus || word
  const i = sentence.toLowerCase().indexOf(String(target).toLowerCase())
  if (i < 0) return esc(sentence)
  return esc(sentence.slice(0, i)) + '<mark>' + esc(sentence.slice(i, i + target.length)) + '</mark>' + esc(sentence.slice(i + target.length))
}
const phrase = w => markWord(w.word, w.word, w.focus)

// === ЗВУК ===
function beep(kind) {
  if (state.language.wordsGame.muted) return
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)()
    if (audioCtx.state === 'suspended') audioCtx.resume()
    const t = audioCtx.currentTime
    const seq = kind === 'ok' ? [[660, 0, .09], [880, .09, .12]] : kind === 'no' ? [[180, 0, .16]] : [[520, 0, .06]]
    seq.forEach(([f, at, dur]) => {
      const o = audioCtx.createOscillator(), g = audioCtx.createGain()
      o.type = kind === 'no' ? 'sawtooth' : 'sine'
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, t + at)
      g.gain.exponentialRampToValueAtTime(kind === 'no' ? .12 : .18, t + at + .015)
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + dur)
      o.connect(g).connect(audioCtx.destination)
      o.start(t + at); o.stop(t + at + dur + .02)
    })
  } catch { /* без звука игра продолжается */ }
}
function stopSpeech() { if ('speechSynthesis' in window) window.speechSynthesis.cancel() }
function speak(text, btn = null, onend = null) {
  if (state.language.wordsGame.muted || !('speechSynthesis' in window)) { onend?.(); return }
  stopSpeech()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'en-US'; u.rate = .92
  const v = window.speechSynthesis.getVoices().find(x => x.lang.startsWith('en'))
  if (v) u.voice = v
  if (btn) btn.classList.add('speaking')
  u.onend = u.onerror = () => { if (btn) btn.classList.remove('speaking'); onend?.() }
  window.speechSynthesis.speak(u)
}

// === ВОРОТА ===
export function showWords(preset = null) {
  store.ensureLanguage()
  if (preset?.dict) store.setMode(preset.dict)
  if (preset?.topicId) store.setActiveTopic(preset.dict || store.mode(), preset.topicId)
  if (!overlay) {
    overlay = document.createElement('div')
    overlay.id = 'words-overlay'
    document.body.appendChild(overlay)
  }
  overlay.style.display = 'block'
  document.body.classList.add('wd-lock')
  if (!keyHandler) {
    keyHandler = e => {
      if (!overlay || overlay.style.display === 'none') return
      if (screen === 'game' && !game.locked && e.key >= '1' && e.key <= '4') {
        const i = +e.key - 1
        const btn = overlay.querySelectorAll('.wd-option')[i]
        if (btn && !btn.disabled && i < game.options.length) answer(i)
      } else if (screen === 'landing' && e.key === 'Enter') startGame()
    }
    document.addEventListener('keydown', keyHandler)
  }
  screen = 'landing'
  render()
}
export function hideWords() {
  clearInterval(tickTimer); tickTimer = null
  clearTimeout(nextTimeout); nextTimeout = null
  game.token++
  stopSpeech()
  if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null }
  if (overlay) { overlay.style.display = 'none'; overlay.innerHTML = '' }
  document.body.classList.remove('wd-lock')
}

function topbar() {
  const muted = state.language.wordsGame.muted
  return `
    <div class="wd-topbar">
      <button class="wd-home-btn" id="wdHome" title="Пропустить игру и войти в кабинет">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 12 3l9 6.5V20a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 20Z"/><path d="M9 21.5V12h6v9.5"/></svg>
        Кабинет Светы
      </button>
      <div class="wd-topbar-right">
        <button class="wd-sound" id="wdSound" aria-pressed="${!muted}" title="${muted ? 'Включить звук' : 'Выключить звук'}">${muted ? '🔇' : '🔊'}</button>
        <button class="wd-topbar-btn" disabled>✳️ Общаться</button>
        <button class="wd-topbar-btn" disabled>📤 Поделиться</button>
        <span class="wd-avatar">С</span>
      </div>
    </div>`
}

function render() {
  clearInterval(tickTimer); tickTimer = null
  game.token++
  stopSpeech()
  overlay.innerHTML = topbar() + (screen === 'landing' ? landing() : screen === 'game' ? gamePage() : result())
  overlay.querySelector('#wdHome').addEventListener('click', hideWords)
  overlay.querySelector('#wdSound').addEventListener('click', () => {
    state.language.wordsGame.muted = !state.language.wordsGame.muted
    saveState(); stopSpeech(); render()
  })
  if (screen === 'landing') bindLanding()
  else if (screen === 'game') bindGame()
  else bindResult()
}

// === НАЧАЛЬНЫЙ ЭКРАН: режим + тема + очередь повторения ===
function landing() {
  const p = partOfDay()
  const d = store.mode()
  const s = store.stats(d)
  const t = store.topicById(d, store.activeTopicId(d))
  const review = store.reviewQueue(d)
  const date = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).toUpperCase()
  const greet = d === 'svyat' ? 'hello, Svyat!' : `${p.fr}, ${esc(state.user.name || 'Света')}`
  return `
    <div class="wd-page wd-landing-page">
      <div class="wd-landing">
        <div class="wd-meta"><span>(01) ${p.label}</span><span>${date}</span></div>
        <div class="wd-fr">${greet}</div>
        <h2 class="wd-title">ПЕРЕЗАГРУЗИ<br>ГОЛОВУ</h2>
        <p class="wd-sub">${d === 'svyat' ? 'Слушай слово, выбирай перевод и пробуй ещё, пока не попадёшь' : 'Английские слова на скорость — и кабинет откроется'}</p>
        <div class="wd-modes">
          ${store.DICTS.map(x => `<button class="wd-mode clickable ${d === x.id ? 'active' : ''}" data-mode="${x.id}">🇬🇧 ${x.label}</button>`).join('')}
        </div>
        <div class="wd-topic-chips">
          ${store.topics(d).map(x => `<button class="wd-chip ${x.id === t?.id ? 'active' : ''}" data-topic="${x.id}">${esc(x.title)}</button>`).join('')}
        </div>
        ${review.length ? `<div class="wd-review-note">🔁 В начале игры — <b>REVIEW</b>: ${review.length} слов${review.length === 1 ? 'о' : review.length < 5 ? 'а' : ''} с ошибками прошлых раз</div>` : '<div class="wd-review-note clean">Банк ошибок пуст — повторение не нужно 🌿</div>'}
        <div class="wd-stats">
          <div class="wd-stat"><div class="wd-stat-val">${s.streak || 0}</div><div class="wd-stat-lab">дней подряд</div></div>
          <div class="wd-stat"><div class="wd-stat-val">${s.bestSeconds ? s.bestSeconds.toFixed(1).replace('.', ',') : '—'}</div><div class="wd-stat-lab">рекорд, сек</div></div>
          <div class="wd-stat"><div class="wd-stat-val">${t ? t.words.length : 0}</div><div class="wd-stat-lab">слов в теме</div></div>
        </div>
        <button class="wd-start" id="wdStart">Начать${t ? ': ' + esc(t.title) : ''}</button>
        <button class="wd-admin-link" id="wdManage">📚 темы и слова — в кабинете</button>
      </div>
    </div>`
}
function bindLanding() {
  overlay.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { store.setMode(b.dataset.mode); beep('tap'); render() }))
  overlay.querySelectorAll('[data-topic]').forEach(b => b.addEventListener('click', () => { store.setActiveTopic(store.mode(), b.dataset.topic); beep('tap'); render() }))
  overlay.querySelector('#wdStart').addEventListener('click', () => { beep('tap'); startGame() })
  overlay.querySelector('#wdManage').addEventListener('click', () => {
    hideWords()
    document.getElementById('english-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

// === ИГРА: REVIEW → ТЕМА ===
function startGame() {
  store.ensureLanguage()
  const d = store.mode()
  const tid = store.activeTopicId(d)
  const main = store.wordsOf(d, tid)
  if (store.allWords(d).length < 4 || !main.length) {
    hideWords()
    document.getElementById('english-container')?.scrollIntoView({ behavior: 'smooth' })
    return
  }
  clearTimeout(nextTimeout)
  game.dict = d; game.topicId = tid
  game.queue = [...store.reviewQueue(d), ...shuffle(main).map(w => ({ entry: w, topicId: tid, kind: 'main' }))]
  game.i = 0; game.correct = 0; game.firstTry = 0; game.missed = []; game.times = []; game.cleared = 0
  screen = 'game'
  nextQuestion()
}
function nextQuestion() {
  if (game.i >= game.queue.length) return finish()
  const cur = game.queue[game.i]
  const pool = store.allWords(game.dict).filter(x => x.word !== cur.entry.word)
  game.options = shuffle([cur.entry.trans, ...shuffle(pool).slice(0, 3).map(x => x.trans)])
  game.start = Date.now()
  game.locked = false; game.attempts = 0; game.wrongPicks = []
  game.token++
  render()
}
function phaseInfo() {
  const cur = game.queue[game.i]
  const phaseItems = game.queue.filter(q => q.kind === cur.kind)
  const idx = phaseItems.indexOf(cur) + 1
  if (cur.kind === 'review') return { kicker: 'PHASE 1', title: 'REVIEW', ru: 'повторение слов, в которых были ошибки', idx, total: phaseItems.length }
  const t = store.topicById(game.dict, game.topicId)
  const hasReview = game.queue.some(q => q.kind === 'review')
  return { kicker: hasReview ? 'PHASE 2' : 'PHASE 1', title: (t?.title || 'TOPIC').toUpperCase(), ru: t?.titleRu || '', idx, total: phaseItems.length }
}
function gamePage() {
  const cur = game.queue[game.i]
  const w = cur.entry
  const ph = phaseInfo()
  const muted = state.language.wordsGame.muted
  const canSpeak = 'speechSynthesis' in window
  const svyat = game.dict === 'svyat'
  return `
    <div class="wd-page wd-game-page">
      <div class="wd-game">
        <div class="wd-meta">
          <span>${ph.idx} / ${ph.total}</span>
          ${svyat ? '<span class="wd-attempt" id="wdAttempt">попытка 1</span>' : ''}
          <span class="wd-timer" id="wdTimer">0,0 с</span>
        </div>
        <div class="wd-phase ${cur.kind}">
          <span class="wd-phase-kicker">${ph.kicker}</span>
          <h3 class="wd-phase-title">${esc(ph.title)}</h3>
          <span class="wd-phase-ru">${esc(ph.ru)}</span>
        </div>
        <div class="wd-prompt">🇬🇧 ЧТО ЗНАЧИТ?</div>
        <div class="wd-word-row">
          ${w.emoji ? `<span class="wd-pic">${w.emoji}</span>` : ''}
          <h2 class="wd-word">${phrase(w)}</h2>
        </div>
        ${svyat ? `
          <div class="wd-sayrow">
            <button class="wd-speak ${muted || !canSpeak ? 'off' : ''}" id="wdSayWord" ${muted || !canSpeak ? 'disabled' : ''}
              title="${!canSpeak ? 'Браузер не поддерживает озвучку' : muted ? 'Звук выключен — включи 🔊 сверху' : 'Прослушать слово ещё раз'}">🔊</button>
            <span class="wd-sayhint">${muted ? 'звук выключен' : 'слово произносится само — нажми, чтобы повторить'}</span>
          </div>` : ''}
        <div class="wd-retry" id="wdRetry" hidden>
          <span class="wd-retry-en"></span>
          <span class="wd-retry-ru"></span>
        </div>
        <div class="wd-options">
          ${game.options.map((o, i) => `<button class="wd-option" data-idx="${i}"><span class="wd-option-num">${i + 1}</span><span>${esc(o)}</span></button>`).join('')}
        </div>
        <div class="wd-hint">${svyat ? 'ошибся? пробуй ещё, пока не попадёшь — цифры 1–4 тоже работают' : 'нажми ответ или цифру 1–4'}</div>
      </div>
    </div>`
}
function bindGame() {
  const t = overlay.querySelector('#wdTimer')
  tickTimer = setInterval(() => { t.textContent = ((Date.now() - game.start) / 1000).toFixed(1).replace('.', ',') + ' с' }, 100)
  overlay.querySelectorAll('.wd-option').forEach(b => b.addEventListener('click', () => answer(+b.dataset.idx)))
  if (game.dict === 'svyat') {
    const say = overlay.querySelector('#wdSayWord')
    const w = game.queue[game.i].entry
    say.addEventListener('click', () => speak(w.word, say))
    speak(w.word, say)
  }
}
function pickPhrase() {
  let i = Math.floor(Math.random() * RETRY_PHRASES.length)
  if (i === lastPhrase) i = (i + 1) % RETRY_PHRASES.length
  lastPhrase = i
  return RETRY_PHRASES[i]
}
function answer(idx) {
  if (game.locked) return
  const cur = game.queue[game.i]
  const w = cur.entry
  const ok = game.options[idx] === w.trans
  const btns = overlay.querySelectorAll('.wd-option')

  if (ok) {
    game.locked = true
    clearInterval(tickTimer); tickTimer = null
    game.times.push((Date.now() - game.start) / 1000)
    game.correct++
    if (game.attempts === 0) {
      game.firstTry++
      if (cur.kind === 'review') { store.clearMiss(game.dict, w.word); game.cleared++ }
    } else {
      game.missed.push({ entry: w, chosen: game.wrongPicks.join(', ') })
    }
    beep('ok')
    btns.forEach((b, i) => { b.disabled = true; if (game.options[i] === w.trans) b.classList.add('correct') })
    nextTimeout = setTimeout(() => { game.i++; nextQuestion() }, 500)
    return
  }

  // ошибка: запоминаем в банк повторения
  if (game.attempts === 0) store.recordMiss(game.dict, w, cur.topicId)

  if (game.dict === 'self') {
    game.locked = true
    clearInterval(tickTimer); tickTimer = null
    game.times.push((Date.now() - game.start) / 1000)
    game.missed.push({ entry: w, chosen: game.options[idx] })
    beep('no')
    btns.forEach((b, i) => {
      b.disabled = true
      if (game.options[i] === w.trans) b.classList.add('correct')
      else if (i === idx) b.classList.add('wrong')
    })
    nextTimeout = setTimeout(() => { game.i++; nextQuestion() }, 900)
    return
  }

  // Svyat: фраза поддержки голосом и над вариантами, затем ещё попытка
  game.locked = true
  game.attempts++
  game.wrongPicks.push(game.options[idx])
  btns[idx].disabled = true
  btns[idx].classList.add('wrong')
  beep('no')
  const p = pickPhrase()
  const banner = overlay.querySelector('#wdRetry')
  banner.hidden = false
  banner.querySelector('.wd-retry-en').textContent = p.en
  banner.querySelector('.wd-retry-ru').textContent = p.ru
  banner.classList.remove('pop'); void banner.offsetWidth; banner.classList.add('pop')
  const a = overlay.querySelector('#wdAttempt')
  if (a) a.textContent = 'попытка ' + (game.attempts + 1)
  const token = ++game.token
  const unlock = () => { if (token === game.token) game.locked = false }
  if (!state.language.wordsGame.muted && 'speechSynthesis' in window) {
    speak(p.en, null, unlock)
    setTimeout(unlock, 2600)
  } else setTimeout(unlock, 900)
}

// === РЕЗУЛЬТАТ ===
function finish() {
  const s = store.stats(game.dict)
  const today = todayKey()
  const avg = game.times.reduce((a, b) => a + b, 0) / game.times.length
  if (s.lastPlayed !== today) {
    const diff = s.lastPlayed ? Math.round((new Date(today + 'T12:00:00') - new Date(s.lastPlayed + 'T12:00:00')) / 86400000) : 99
    s.streak = diff === 1 ? (s.streak || 0) + 1 : 1
    s.lastPlayed = today
  } else if (!s.streak) s.streak = 1
  s.totalGames = (s.totalGames || 0) + 1
  if (!s.bestSeconds || avg < s.bestSeconds) s.bestSeconds = avg
  saveState()
  screen = 'result'
  render()
}
function result() {
  const s = store.stats(game.dict)
  const avg = game.times.reduce((a, b) => a + b, 0) / game.times.length
  const score = game.dict === 'svyat' ? game.firstTry : game.correct
  const perfect = score === game.queue.length
  const muted = state.language.wordsGame.muted
  const canSpeak = 'speechSynthesis' in window
  const bank = store.mistakeCount(game.dict)
  return `
    <div class="wd-page wd-result-page">
      <div class="wd-result">
        <div class="wd-result-emoji">${perfect ? '🏆' : score >= game.queue.length * .7 ? '✨' : '💪'}</div>
        <h2 class="wd-result-title">${perfect ? 'Безупречно!' : 'Готово!'}</h2>
        <div class="wd-result-stats">
          <div class="wd-rstat"><div class="wd-rval">${score}/${game.queue.length}</div><div class="wd-rlab">${game.dict === 'svyat' ? 'с первой попытки' : 'правильных'}</div></div>
          <div class="wd-rstat"><div class="wd-rval">${avg.toFixed(1).replace('.', ',')} с</div><div class="wd-rlab">среднее</div></div>
          <div class="wd-rstat"><div class="wd-rval">${s.bestSeconds.toFixed(1).replace('.', ',')} с</div><div class="wd-rlab">рекорд</div></div>
          <div class="wd-rstat"><div class="wd-rval">${s.streak}</div><div class="wd-rlab">дней подряд</div></div>
        </div>
        <div class="wd-bank-note">${game.cleared ? `🌿 Из повторения ушло ${game.cleared} слов${game.cleared === 1 ? 'о' : game.cleared < 5 ? 'а' : ''}. ` : ''}В банке повторения: <b>${bank}</b> — они придут в следующую игру первыми.</div>
        ${game.missed.length ? `
          <div class="wd-wrong">
            <div class="wd-wrong-title">Разобрать ошибки — слово, перевод и живой пример</div>
            ${game.missed.map((w, i) => {
              const ex = store.exampleFor(w.entry)
              return `
              <div class="wd-wrong-item">
                <div class="wd-wrong-head">
                  <b class="wd-w">${phrase(w.entry)}</b>
                  <span class="wd-arrow">→</span>
                  <span class="wd-ok">${esc(w.entry.trans)}</span>
                  <span class="wd-chosen">ты: ${esc(w.chosen)}</span>
                </div>
                <div class="wd-example">
                  <button class="wd-speak ${muted || !canSpeak ? 'off' : ''}" data-speak="${i}" ${muted || !canSpeak ? 'disabled' : ''}
                    title="${!canSpeak ? 'Браузер не поддерживает озвучку' : muted ? 'Звук выключен — включи 🔊 сверху' : 'Прослушать пример'}">🔊</button>
                  <div class="wd-example-text">
                    <span class="wd-en">${markWord(ex.en, w.entry.word, w.entry.focus)}</span>
                    ${ex.ru ? `<span class="wd-ru">${esc(ex.ru)}</span>` : ''}
                  </div>
                </div>
              </div>`
            }).join('')}
          </div>` : '<div class="wd-perfect">Ни одной ошибки — слова сидят крепко 🌟</div>'}
        <div class="wd-result-actions">
          <button class="wd-start" id="wdAgain">Ещё раз</button>
          <button class="wd-ghost" id="wdEnter">В кабинет →</button>
        </div>
      </div>
    </div>`
}
function bindResult() {
  overlay.querySelector('#wdAgain').addEventListener('click', startGame)
  overlay.querySelector('#wdEnter').addEventListener('click', hideWords)
  overlay.querySelectorAll('.wd-speak').forEach(b => b.addEventListener('click', () => {
    const w = game.missed[+b.dataset.speak]
    speak(store.exampleFor(w.entry).en, b)
  }))
}