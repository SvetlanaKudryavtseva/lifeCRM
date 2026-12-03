// === ЛОКАЛЬНЫЙ МУЗЫКАЛЬНЫЙ ПЛЕЕР ===
// Файлы с компьютера/телефона, плейлист сохраняется в IndexedDB между сессиями.
// Таймер управляет воспроизведением: пауза таймера = пауза музыки,
// продолжить = музыка снова играет, стоп = музыка останавливается полностью.

const LS = { vol: 'lm_vol', mute: 'lm_mute', shuffle: 'lm_shuffle', repeat: 'lm_repeat' }

let tracks = []
let currentIndex = -1
let isPlaying = false
let pausedByTimer = false
let timerActive = false
let seeking = false
let db = null
let ui = {}
let vizRaf = null
let vizLevels = []
let audioCtx = null
let analyser = null
let freqData = null

const audio = new Audio()
audio.preload = 'metadata'
audio.volume = parseFloat(localStorage.getItem(LS.vol) ?? '0.8')
audio.muted = localStorage.getItem(LS.mute) === '1'
let shuffle = localStorage.getItem(LS.shuffle) === '1'
let repeat = localStorage.getItem(LS.repeat) || 'off' // off | all | one

// ---------- IndexedDB (с мягким откатом в память) ----------
function openDB() {
  return new Promise(resolve => {
    if (!('indexedDB' in window)) return resolve(null)
    try {
      const req = indexedDB.open('lifecrm-music', 1)
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains('tracks')) {
          req.result.createObjectStore('tracks', { keyPath: 'id' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
      req.onblocked = () => resolve(null)
    } catch { resolve(null) }
  })
}
function idbPut(rec) {
  if (!db) return
  try { db.transaction('tracks', 'readwrite').objectStore('tracks').put(rec) } catch {}
}
function idbDelete(id) {
  if (!db) return
  try { db.transaction('tracks', 'readwrite').objectStore('tracks').delete(id) } catch {}
}
function idbClear() {
  if (!db) return
  try { db.transaction('tracks', 'readwrite').objectStore('tracks').clear() } catch {}
}
function idbAll() {
  return new Promise(resolve => {
    if (!db) return resolve([])
    try {
      const req = db.transaction('tracks', 'readonly').objectStore('tracks').getAll()
      req.onsuccess = () => resolve(req.result || [])
      req.onerror = () => resolve([])
    } catch { resolve([]) }
  })
}

// ---------- Утилиты ----------
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)
const isAudioFile = f => /^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)
const cleanName = n => n.replace(/\.[^.]+$/, '')
function fmtClock(s) {
  if (!isFinite(s) || s <= 0) return '0:00'
  const m = Math.floor(s / 60), sec = Math.floor(s % 60)
  return `${m}:${String(sec).padStart(2, '0')}`
}
function paintRange(el) {
  if (!el) return
  const max = parseFloat(el.max) || 1
  const p = Math.min(100, Math.max(0, (parseFloat(el.value) / max) * 100))
  el.style.background = `linear-gradient(90deg, var(--lime) ${p}%, rgba(242,245,236,.18) ${p}%)`
}

// ---------- Визуализатор ----------
function ensureAudioGraph() {
  if (audioCtx || !window.AudioContext && !window.webkitAudioContext) return
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext
    audioCtx = new Ctx()
    const src = audioCtx.createMediaElementSource(audio)
    analyser = audioCtx.createAnalyser()
    analyser.fftSize = 256
    analyser.smoothingTimeConstant = .82
    src.connect(analyser)
    analyser.connect(audioCtx.destination)
    freqData = new Uint8Array(analyser.frequencyBinCount)
  } catch { audioCtx = null; analyser = null }
}
function vizLoop() {
  vizRaf = null
  const canvas = ui.viz
  if (!canvas || !canvas.isConnected) return
  const ctx = canvas.getContext('2d')
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const w = canvas.clientWidth, h = canvas.clientHeight
  if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
    canvas.width = w * dpr; canvas.height = h * dpr
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)

  const BARS = 48
  if (vizLevels.length !== BARS) vizLevels = new Array(BARS).fill(2)
  let alive = false
  if (analyser && isPlaying) {
    analyser.getByteFrequencyData(freqData)
    for (let i = 0; i < BARS; i++) {
      const bin = Math.floor(Math.pow(i / BARS, 1.6) * (freqData.length * .7))
      const target = 2 + (freqData[bin] / 255) * (h - 8)
      vizLevels[i] += (target - vizLevels[i]) * .35
    }
    alive = true
  } else {
    for (let i = 0; i < BARS; i++) {
      vizLevels[i] += (2 - vizLevels[i]) * .12
      if (vizLevels[i] > 2.6) alive = true
    }
  }
  const bw = w / BARS
  const grad = ctx.createLinearGradient(0, h, 0, 0)
  grad.addColorStop(0, '#B6D98C')
  grad.addColorStop(.6, '#C98FD3')
  grad.addColorStop(1, '#E8B84B')
  ctx.fillStyle = grad
  for (let i = 0; i < BARS; i++) {
    const bh = Math.max(2, vizLevels[i])
    const x = i * bw + bw * .22
    ctx.beginPath()
    ctx.roundRect ? ctx.roundRect(x, h - bh, bw * .56, bh, 2) : ctx.rect(x, h - bh, bw * .56, bh)
    ctx.fill()
  }
  if (alive || isPlaying) vizRaf = requestAnimationFrame(vizLoop)
}
function kickViz() { if (!vizRaf) vizRaf = requestAnimationFrame(vizLoop) }

// ---------- Управление воспроизведением ----------
function loadTrack(i, autoplay) {
  if (i < 0 || i >= tracks.length) return
  currentIndex = i
  audio.src = tracks[i].url
  audio.load()
  if (ui.title) ui.title.textContent = tracks[i].name
  if (ui.seek) { ui.seek.max = tracks[i].duration || 0; ui.seek.value = 0; paintRange(ui.seek) }
  if (ui.cur) ui.cur.textContent = '0:00'
  if (ui.dur) ui.dur.textContent = tracks[i].duration ? fmtClock(tracks[i].duration) : '—:—'
  renderList()
  if (autoplay) play()
  updateMusicUI()
}
function play() {
  if (!tracks.length) {
    if (ui.drop) { ui.drop.classList.remove('pulse'); void ui.drop.offsetWidth; ui.drop.classList.add('pulse') }
    return
  }
  if (currentIndex < 0) loadTrack(0, false)
  ensureAudioGraph()
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {})
  audio.play().catch(() => { pausedByTimer = false; updateMusicUI() })
}
function pause() { audio.pause() }
function stopFully() {
  audio.pause()
  try { audio.currentTime = 0 } catch {}
  pausedByTimer = false
  if (ui.seek) { ui.seek.value = 0; paintRange(ui.seek) }
  if (ui.cur) ui.cur.textContent = '0:00'
  updateMusicUI()
}
function nextIndex(auto) {
  if (!tracks.length) return -1
  if (shuffle && tracks.length > 1) {
    let r = currentIndex
    while (r === currentIndex) r = Math.floor(Math.random() * tracks.length)
    return r
  }
  if (currentIndex + 1 < tracks.length) return currentIndex + 1
  if (repeat === 'all') return 0
  return auto ? -1 : 0
}
function playNext(auto = false) {
  const n = nextIndex(auto)
  if (n === -1) { stopFully(); return }
  loadTrack(n, true)
}
function playPrev() {
  if (!tracks.length) return
  if (audio.currentTime > 3) { audio.currentTime = 0; return }
  const p = currentIndex - 1 >= 0 ? currentIndex - 1 : tracks.length - 1
  loadTrack(p, true)
}

// ---------- Хуки для таймера ----------
export function musicSetTimerActive(v) { timerActive = v }
export function musicStart() { if (tracks.length && !isPlaying) { pausedByTimer = false; play() } }
export function musicPause() { if (isPlaying) { pausedByTimer = true; pause() } }
export function musicResume() { if (pausedByTimer && tracks.length) { pausedByTimer = false; play() } }
export function musicStop() { stopFully() }

// ---------- Файлы ----------
async function addFiles(fileList) {
  const files = Array.from(fileList || []).filter(isAudioFile)
  if (!files.length) return
  for (const file of files) {
    const rec = { id: uid(), name: cleanName(file.name), size: file.size, type: file.type, addedAt: Date.now(), blob: file }
    const track = { id: rec.id, name: rec.name, duration: 0, url: URL.createObjectURL(file) }
    tracks.push(track)
    idbPut(rec)
    probeDuration(track)
  }
  renderList()
  if (currentIndex < 0) loadTrack(0, false)
  if (timerActive && !isPlaying) play()
  updateMusicUI()
}
const probeQueue = []
let probing = false
function probeDuration(track) {
  probeQueue.push(track)
  if (probing) return
  probing = true
  const probe = new Audio()
  const step = () => {
    const t = probeQueue.shift()
    if (!t) { probing = false; probe.src = ''; return }
    const done = () => {
      probe.onloadedmetadata = null; probe.onerror = null
      renderList()
      if (tracks[currentIndex] && tracks[currentIndex].id === t.id && ui.seek) {
        ui.seek.max = t.duration || 0; paintRange(ui.seek)
        if (ui.dur) ui.dur.textContent = t.duration ? fmtClock(t.duration) : '—:—'
      }
      step()
    }
    probe.onloadedmetadata = () => { t.duration = probe.duration || 0; done() }
    probe.onerror = () => { t.duration = 0; done() }
    probe.src = t.url
  }
  step()
}
function removeTrack(id) {
  const i = tracks.findIndex(t => t.id === id)
  if (i === -1) return
  URL.revokeObjectURL(tracks[i].url)
  tracks.splice(i, 1)
  idbDelete(id)
  if (i === currentIndex) {
    stopFully()
    currentIndex = -1
    if (tracks.length) loadTrack(Math.min(i, tracks.length - 1), false)
    else { audio.removeAttribute('src'); audio.load(); if (ui.title) ui.title.textContent = 'Файлы не добавлены' }
  } else if (i < currentIndex) currentIndex--
  renderList(); updateMusicUI()
}
function clearAll() {
  stopFully()
  tracks.forEach(t => URL.revokeObjectURL(t.url))
  tracks = []; currentIndex = -1
  idbClear()
  audio.removeAttribute('src'); audio.load()
  if (ui.title) ui.title.textContent = 'Файлы не добавлены'
  if (ui.dur) ui.dur.textContent = '—:—'
  renderList(); updateMusicUI()
}

// ---------- Рендер ----------
function renderList() {
  if (!ui.list) return
  if (!tracks.length) { ui.list.innerHTML = ''; return }
  ui.list.innerHTML = tracks.map((t, i) => `
    <li class="track ${i === currentIndex ? 'current' : ''} ${i === currentIndex && isPlaying ? 'playing' : ''}" data-i="${i}">
      <span class="track-idx">${i === currentIndex ? '<span class="eq"><i></i><i></i><i></i></span>' : i + 1}</span>
      <span class="track-name" title="${t.name}">${t.name}</span>
      <span class="track-dur">${t.duration ? fmtClock(t.duration) : '—:—'}</span>
      <button class="track-del" data-del="${t.id}" title="Убрать из плейлиста">×</button>
    </li>`).join('')
}
function updateMusicUI() {
  const card = ui.card
  if (!card) return
  card.classList.toggle('playing', isPlaying)
  if (ui.play) {
    ui.play.innerHTML = isPlaying
      ? '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>'
      : '<svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5z"/></svg>'
    ui.play.title = isPlaying ? 'Пауза музыки' : 'Играть'
  }
  if (ui.mute) {
    ui.mute.classList.toggle('muted', audio.muted)
    ui.mute.innerHTML = audio.muted
      ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4z"/><line x1="16" y1="9" x2="22" y2="15"/><line x1="22" y1="9" x2="16" y2="15"/></svg>'
      : '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/></svg>'
    ui.mute.title = audio.muted ? 'Включить звук' : 'Выключить звук полностью'
  }
  if (ui.chip) {
    let cls = 'off', text = 'файлы не добавлены', live = false
    if (audio.muted && isPlaying) { cls = 'warn'; text = 'звук выключен'; live = true }
    else if (isPlaying) { cls = ''; text = 'играет'; live = true }
    else if (pausedByTimer) { cls = 'warn'; text = 'пауза таймера' }
    else if (tracks.length) { cls = 'off'; text = 'пауза' }
    ui.chip.className = `chip ${cls} ${live ? 'live' : ''}`
    ui.chip.innerHTML = `<span class="dot"></span>${text}`
  }
  if (ui.count) ui.count.textContent = `${tracks.length} ${tracks.length % 10 === 1 && tracks.length % 100 !== 11 ? 'трек' : [2, 3, 4].includes(tracks.length % 10) && ![12, 13, 14].includes(tracks.length % 100) ? 'трека' : 'треков'}`
  if (ui.shuffle) ui.shuffle.classList.toggle('active', shuffle)
  if (ui.repeat) {
    ui.repeat.classList.toggle('active', repeat !== 'off')
    ui.repeat.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/></svg>' + (repeat === 'one' ? '<span class="badge">1</span>' : '')
    ui.repeat.title = repeat === 'off' ? 'Повтор выключен' : repeat === 'all' ? 'Повтор всего плейлиста' : 'Повтор одного трека'
  }
  if (ui.empty) ui.empty.style.display = tracks.length ? 'none' : 'block'
  if (ui.listWrap) ui.listWrap.style.display = tracks.length ? 'block' : 'none'
  renderList()
  kickViz()
}

export function renderMusic() {
  const container = document.getElementById('music-container')
  if (!container) return
  container.innerHTML = `
    <section class="music-card" id="musicPanel">
      <div class="music-top">
        <div>
          <div class="card-label">03 · Музыка для фокуса</div>
          <div class="card-title">Твои файлы — твой ритм</div>
        </div>
        <div class="music-top-actions">
          <span class="chip off" id="mpChip"><span class="dot"></span>файлы не добавлены</span>
          <button class="icon-btn" id="mpMute" title="Выключить звук полностью"></button>
        </div>
      </div>

      <div class="music-stage">
        <svg class="disc" viewBox="0 0 100 100" aria-hidden="true">
          <g class="spin">
            <circle cx="50" cy="50" r="48" fill="#0d1a08"/>
            <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(242,245,236,.14)" stroke-width="1"/>
            <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(242,245,236,.10)" stroke-width="1"/>
            <circle cx="50" cy="50" r="30" fill="none" stroke="rgba(242,245,236,.10)" stroke-width="1"/>
            <circle cx="50" cy="50" r="22" fill="none" stroke="rgba(242,245,236,.10)" stroke-width="1"/>
            <circle cx="50" cy="50" r="15" fill="#C98FD3"/>
            <circle cx="50" cy="50" r="4" fill="#16280F"/>
            <path d="M50 6a44 44 0 0 1 31 13" stroke="rgba(182,217,140,.7)" stroke-width="2" fill="none" stroke-linecap="round"/>
          </g>
        </svg>
        <div class="now">
          <div class="now-title" id="mpTitle">Файлы не добавлены</div>
          <div class="now-sub" id="mpCount">0 треков</div>
          <canvas class="viz" id="mpViz"></canvas>
        </div>
      </div>

      <div class="transport">
        <button class="icon-btn" id="mpShuffle" title="Перемешать">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.97a4 4 0 0 0 3.3-1.7l5.46-8.6A4 4 0 0 1 16.03 6H22"/><path d="M2 6h1.97a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.04a4 4 0 0 1-3.3-1.8l-.36-.45"/></svg>
        </button>
        <button class="icon-btn" id="mpPrev" title="Предыдущий трек">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h2v14H6z"/><path d="M20 5v14L9 12z"/></svg>
        </button>
        <button class="play-big" id="mpPlay" title="Играть"></button>
        <button class="icon-btn" id="mpNext" title="Следующий трек">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M16 5h2v14h-2z"/><path d="M4 5v14l11-7z"/></svg>
        </button>
        <button class="icon-btn" id="mpStop" title="Остановить полностью">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
        </button>
        <button class="icon-btn" id="mpRepeat" title="Повтор"></button>
      </div>

      <div class="seek-row">
        <span id="mpCur">0:00</span>
        <input type="range" id="mpSeek" min="0" max="0" step="1" value="0" disabled>
        <span id="mpDur" style="text-align:right">—:—</span>
      </div>

      <div class="vol-row">
        <button class="icon-btn" id="mpVolIcon" title="Громкость">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/></svg>
        </button>
        <input type="range" id="mpVol" min="0" max="100" step="1" value="${Math.round(audio.volume * 100)}">
        <span class="vol-val" id="mpVolVal">${Math.round(audio.volume * 100)}%</span>
        <label class="icon-btn" for="mpFile" title="Добавить аудиофайлы">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14"/><path d="M5 12h14"/></svg>
        </label>
        <input type="file" id="mpFile" accept="audio/*,.mp3,.m4a,.aac,.ogg,.opus,.wav,.flac" multiple hidden>
      </div>

      <div class="dropzone" id="mpDrop">
        <div class="dz-title">Перетащи аудиофайлы сюда или нажми «＋»</div>
        <div class="dz-sub">mp3, m4a, wav, ogg, flac — с компьютера или из файлов телефона.<br>Плейлист сохранится в этом браузере. Нет файлов? <a href="https://www.youtube.com/watch?v=jfKfPfyJRdk" target="_blank" rel="noopener">lo-fi на YouTube ↗</a></div>
      </div>

      <div id="mpListWrap" style="display:none">
        <div class="playlist-head">
          <span class="card-label">Плейлист</span>
          <button class="link-btn" id="mpClear">очистить всё</button>
        </div>
        <ul class="playlist" id="mpList"></ul>
      </div>

      <div class="music-foot">Таймер управляет музыкой: <b>пауза таймера</b> — музыка затихает, <b>продолжить</b> — снова играет, <b>стоп</b> — выключается совсем.</div>
    </section>`

  ui = {
    card: document.getElementById('musicPanel'),
    chip: document.getElementById('mpChip'),
    mute: document.getElementById('mpMute'),
    title: document.getElementById('mpTitle'),
    count: document.getElementById('mpCount'),
    viz: document.getElementById('mpViz'),
    play: document.getElementById('mpPlay'),
    prev: document.getElementById('mpPrev'),
    next: document.getElementById('mpNext'),
    stop: document.getElementById('mpStop'),
    shuffle: document.getElementById('mpShuffle'),
    repeat: document.getElementById('mpRepeat'),
    seek: document.getElementById('mpSeek'),
    cur: document.getElementById('mpCur'),
    dur: document.getElementById('mpDur'),
    vol: document.getElementById('mpVol'),
    volVal: document.getElementById('mpVolVal'),
    file: document.getElementById('mpFile'),
    drop: document.getElementById('mpDrop'),
    empty: document.getElementById('mpDrop'),
    listWrap: document.getElementById('mpListWrap'),
    list: document.getElementById('mpList'),
    clear: document.getElementById('mpClear')
  }

  ui.play.addEventListener('click', () => (isPlaying ? pause() : play()))
  ui.prev.addEventListener('click', playPrev)
  ui.next.addEventListener('click', () => playNext(false))
  ui.stop.addEventListener('click', stopFully)
  ui.mute.addEventListener('click', () => {
    audio.muted = !audio.muted
    localStorage.setItem(LS.mute, audio.muted ? '1' : '0')
    updateMusicUI()
  })
  ui.shuffle.addEventListener('click', () => {
    shuffle = !shuffle
    localStorage.setItem(LS.shuffle, shuffle ? '1' : '0')
    updateMusicUI()
  })
  ui.repeat.addEventListener('click', () => {
    repeat = repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off'
    localStorage.setItem(LS.repeat, repeat)
    updateMusicUI()
  })
  ui.vol.addEventListener('input', () => {
    audio.volume = parseInt(ui.vol.value, 10) / 100
    if (audio.volume > 0 && audio.muted) { audio.muted = false; localStorage.setItem(LS.mute, '0') }
    localStorage.setItem(LS.vol, String(audio.volume))
    ui.volVal.textContent = `${ui.vol.value}%`
    paintRange(ui.vol)
    updateMusicUI()
  })
  ui.seek.addEventListener('pointerdown', () => { seeking = true })
  ui.seek.addEventListener('pointerup', () => { seeking = false })
  ui.seek.addEventListener('input', () => {
    if (tracks[currentIndex]) {
      try { audio.currentTime = parseFloat(ui.seek.value) } catch {}
      ui.cur.textContent = fmtClock(parseFloat(ui.seek.value))
    }
    paintRange(ui.seek)
  })
  ui.file.addEventListener('change', () => { addFiles(ui.file.files); ui.file.value = '' })
  ui.drop.addEventListener('click', () => ui.file.click())
  ui.clear.addEventListener('click', clearAll)
  ui.list.addEventListener('click', e => {
    const del = e.target.closest('[data-del]')
    if (del) { e.stopPropagation(); removeTrack(del.dataset.del); return }
    const row = e.target.closest('.track')
    if (row) loadTrack(parseInt(row.dataset.i, 10), true)
  })
  ;['dragenter', 'dragover'].forEach(ev => ui.card.addEventListener(ev, e => { e.preventDefault(); ui.card.classList.add('drag') }))
  ;['dragleave', 'drop'].forEach(ev => ui.card.addEventListener(ev, e => { e.preventDefault(); ui.card.classList.remove('drag') }))
  ui.card.addEventListener('drop', e => addFiles(e.dataTransfer.files))

  paintRange(ui.vol)
  paintRange(ui.seek)
  updateMusicUI()
  kickViz()

  openDB().then(async database => {
    db = database
    const recs = await idbAll()
    if (!recs.length) return
    recs.sort((a, b) => a.addedAt - b.addedAt)
    recs.forEach(r => {
      if (!r.blob) return
      tracks.push({ id: r.id, name: r.name, duration: 0, url: URL.createObjectURL(r.blob) })
    })
    tracks.forEach(probeDuration)
    if (tracks.length && currentIndex < 0) loadTrack(0, false)
    renderList(); updateMusicUI()
  })
}

// ---------- События аудиоэлемента ----------
audio.addEventListener('play', () => { isPlaying = true; updateMusicUI() })
audio.addEventListener('pause', () => { isPlaying = false; updateMusicUI() })
audio.addEventListener('ended', () => {
  if (repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); return }
  playNext(true)
})
audio.addEventListener('timeupdate', () => {
  if (seeking) return
  if (ui.cur) ui.cur.textContent = fmtClock(audio.currentTime)
  if (ui.seek && tracks[currentIndex]) {
    ui.seek.disabled = !tracks[currentIndex].duration
    ui.seek.max = tracks[currentIndex].duration || 0
    ui.seek.value = audio.currentTime
    paintRange(ui.seek)
  }
})
audio.addEventListener('loadedmetadata', () => {
  const t = tracks[currentIndex]
  if (t && isFinite(audio.duration)) {
    t.duration = audio.duration
    if (ui.dur) ui.dur.textContent = fmtClock(audio.duration)
    if (ui.seek) { ui.seek.max = audio.duration; ui.seek.disabled = false; paintRange(ui.seek) }
    renderList()
  }
})
audio.addEventListener('error', () => {
  if (ui.title && tracks[currentIndex]) ui.title.textContent = `Не удалось прочитать: ${tracks[currentIndex].name}`
  isPlaying = false
  updateMusicUI()
})