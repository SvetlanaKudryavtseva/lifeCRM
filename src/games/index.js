// ============================================================
//  games/index.js — ВИТРИНА ИГР И ВОРОТА КАБИНЕТА
//  После входа первым открывается этот экран: две игры,
//  режимы и темы, банк повторения. В кабинет — только после
//  игры или по домику сверху.
// ============================================================

import { state } from '../state.js'
import * as store from '../words-store.js'
import * as S from './shell.js'
import * as wordsGame from './words-game.js'
import * as phrasalGame from './phrasal-game.js'

function partOfDay() {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return { label: 'УТРО', fr: 'bonjour' }
  if (h >= 12 && h < 18) return { label: 'ДЕНЬ', fr: 'bon après-midi' }
  if (h >= 18 && h < 23) return { label: 'ВЕЧЕР', fr: 'bonsoir' }
  return { label: 'НОЧЬ', fr: 'bonne nuit' }
}

export function showGames() {
  store.ensureLanguage()
  S.ensureAudioMeta()
  S.setHubFn(renderHub)
  renderHub()
}
export function hideGames() { S.hide() }

// Совместимость со старыми вызовами: без пресета — витрина,
// с пресетом (тема из кабинета) — сразу WORD SPRINT.
export function showWords(preset = null) {
  store.ensureLanguage()
  S.ensureAudioMeta()
  S.setHubFn(renderHub)
  if (preset) wordsGame.start(preset)
  else renderHub()
}
export function hideWords() { S.hide() }

function renderHub() {
  const p = partOfDay()
  const d = store.mode()
  const ws = store.stats(d)
  const ps = phrasalGame.stats()
  const topic = store.topicById(d, store.activeTopicId(d))
  const review = store.reviewQueue(d)
  const date = new Date().toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }).toUpperCase()
  const greet = d === 'svyat' ? 'hello, Svyat!' : `${p.fr}, ${S.esc(state.user?.name || 'Света')}`

  const html = `
    <div class="gm-page hub">
      <div class="gm-hub">
        <div class="gm-meta"><span>(01) ${p.label} · ИГРЫ</span><span>${date}</span></div>
        <div class="gm-fr">${greet}</div>
        <h2 class="gm-title">ПЕРЕЗАГРУЗИ<br>ГОЛОВУ</h2>
        <p class="gm-sub">две игры на английском — кабинет откроется после любой из них или по домику сверху</p>
        ${review.length ? `<div class="gm-review-note">🔁 В WORD SPRINT первыми придут <b>${review.length}</b> слов${review.length === 1 ? 'о' : review.length < 5 ? 'а' : ''} с ошибками прошлых раз</div>` : '<div class="gm-review-note clean">Банк ошибок пуст — повторение не нужно 🌿</div>'}

        <div class="gm-hub-grid">
          <article class="gm-game-card sprint">
            <div class="gm-game-kicker">GAME 01 · SPEED</div>
            <h3 class="gm-game-title">WORD SPRINT</h3>
            <div class="gm-game-ru">слова на скорость</div>
            <p class="gm-game-desc">Слушай или читай слово и выбирай перевод на время. Сначала повторение ошибок, затем тема. У Свята слово произносится само, а ошибка даёт ещё попытку.</p>
            <div class="gm-game-modes">
              ${store.DICTS.map(x => `<button class="gm-mode ${d === x.id ? 'active' : ''}" data-mode="${x.id}">🇬🇧 ${x.label}</button>`).join('')}
            </div>
            <div class="gm-game-topics">
              ${store.topics(d).map(t => `<button class="gm-topic ${t.id === topic?.id ? 'active' : ''}" data-topic="${t.id}">${S.esc(t.title)}</button>`).join('')}
            </div>
            <div class="gm-game-stats">
              <span><b>${ws.streak || 0}</b> дней подряд</span>
              <span><b>${ws.bestSeconds ? ws.bestSeconds.toFixed(1).replace('.', ',') : '—'}</b> рекорд, с</span>
              <span><b>${topic ? topic.words.length : 0}</b> слов в теме</span>
            </div>
            <button class="gm-start" id="gmPlayWords">▶ Играть в WORD SPRINT</button>
          </article>

          <article class="gm-game-card phrasal">
            <div class="gm-game-kicker">GAME 02 · COLLOCATIONS</div>
            <h3 class="gm-game-title">PHRASAL PAIRS</h3>
            <div class="gm-game-ru">фразовые глаголы: согласование</div>
            <p class="gm-game-desc">Сначала найди существительное-партнёр: <span class="gm-inline-pair">put off <i>+</i> issue</span>. Неверный вариант гаснет, выбор продолжается. Верная пара открывает第二步 — перевод глагола, и только потом новое слово.</p>
            <div class="gm-game-diagram">
              <span class="gm-dia-verb">put off</span><span class="gm-dia-plus">+</span><span class="gm-dia-noun">issue</span><span class="gm-dia-arrow">→</span><span class="gm-dia-trans">откладывать</span>
            </div>
            <div class="gm-game-stats">
              <span><b>${ps.streak || 0}</b> дней подряд</span>
              <span><b>${ps.bestSeconds ? ps.bestSeconds.toFixed(1).replace('.', ',') : '—'}</b> рекорд, с</span>
              <span><b>${16}</b> пар в колоде</span>
            </div>
            <button class="gm-start amber" id="gmPlayPhrasal">▶ Играть в PHRASAL PAIRS</button>
          </article>
        </div>

        <div class="gm-hub-foot">
          <span class="gm-hint">клавиши 1–4 работают в обеих играх · Enter не нужен</span>
          <button class="gm-admin-link" id="gmManage">📚 темы и слова — в кабинете</button>
        </div>
      </div>
    </div>`

  S.mount(html, root => {
    root.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { store.setMode(b.dataset.mode); S.beep('tap'); renderHub() }))
    root.querySelectorAll('[data-topic]').forEach(b => b.addEventListener('click', () => { store.setActiveTopic(store.mode(), b.dataset.topic); S.beep('tap'); renderHub() }))
    root.querySelector('#gmPlayWords').addEventListener('click', () => { S.beep('tap'); wordsGame.start() })
    root.querySelector('#gmPlayPhrasal').addEventListener('click', () => { S.beep('tap'); phrasalGame.start() })
    root.querySelector('#gmManage').addEventListener('click', () => {
      S.hide()
      document.getElementById('english-container')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }, e => {
    if (e.key === '1') wordsGame.start()
    if (e.key === '2') phrasalGame.start()
  }, renderHub)
}