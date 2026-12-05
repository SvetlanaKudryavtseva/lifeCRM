// ============================================================
//  words-store.js — ЕДИНСТВЕННОЕ место, где знают схему слова
//  Темы, слова, банк ошибок, импорт CSV/TSV, откат пачек.
//  Живая правда — облако (state.language); JSON в src/data —
//  только заводские стартеры, доливаются один раз по флагу.
//  Все чтения защищены: сайдбар может спросить данные раньше,
//  чем прошла миграция, и не должен из-за этого падать.
// ============================================================

import { state, saveState, dateKey } from './state.js'
import selfPack from './data/words.self.json'
import svyatPack from './data/words.svyat.json'

const PACKS = { self: selfPack, svyat: svyatPack }
const OLD_GUESS = ['run into', 'in light of', 'considerate', 'nevertheless', 'play a key role', 'monetize', 'for the sake of argument', 'widespread']
export const DICTS = [
  { id: 'self', label: 'Светлана' },
  { id: 'svyat', label: 'Svyat' }
]
export const REVIEW_LIMIT = 6

const lower = s => String(s || '').trim().toLowerCase()
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
const today = () => dateKey(new Date())

// Приводим запись к схеме (ценники больше не хранятся)
function clean(w) {
  return {
    word: String(w.word || '').trim(),
    focus: w.focus ? String(w.focus).trim() : undefined,
    trans: String(w.trans || '').trim(),
    example: w.example ? String(w.example).trim() : undefined,
    exampleRu: w.exampleRu ? String(w.exampleRu).trim() : undefined,
    emoji: w.emoji || '📖'
  }
}

// === МИГРАЦИЯ И СТРУКТУРА ===
export function ensureLanguage() {
  if (!state.language) state.language = {}
  const L = state.language
  let changed = false
  if (!L.wordsGame) { L.wordsGame = { streak: 0, lastPlayed: null, bestSeconds: null, totalGames: 0, muted: false }; changed = true }
  if (!L.svyatGame) { L.svyatGame = { streak: 0, lastPlayed: null, bestSeconds: null, totalGames: 0 }; changed = true }
  if (!L.mistakes) { L.mistakes = { self: {}, svyat: {} }; changed = true }
  if (!L.mistakes.self) { L.mistakes.self = {}; changed = true }
  if (!L.mistakes.svyat) { L.mistakes.svyat = {}; changed = true }
  if (!L.activeTopic) { L.activeTopic = {}; changed = true }
  if (!L.topics) {
    L.topics = { self: [], svyat: [] }
    const selfLegacy = Array.isArray(L.dictionary) ? L.dictionary : []
    const svyatLegacy = (Array.isArray(L.svyatDictionary) ? L.svyatDictionary : [])
      .filter(w => !OLD_GUESS.includes(lower(w.word)))
    if (selfLegacy.length) L.topics.self.push({ id: 'phrasal-verbs', title: 'Phrasal Verbs', titleRu: 'Фразовые глаголы', words: selfLegacy.map(clean) })
    if (svyatLegacy.length) L.topics.svyat.push({ id: 'food-packaging', title: 'Food and Packaging', titleRu: 'Еда и упаковка', words: svyatLegacy.map(clean) })
    delete L.dictionary
    delete L.svyatDictionary
    changed = true
  }
  if (!L.topics.self) { L.topics.self = []; changed = true }
  if (!L.topics.svyat) { L.topics.svyat = []; changed = true }
  if ((L.packsApplied || 0) < 3) {
    DICTS.forEach(d => {
      PACKS[d.id].topics.forEach(pt => {
        let t = L.topics[d.id].find(x => x.id === pt.id)
        if (!t) { t = { id: pt.id, title: pt.title, titleRu: pt.titleRu, words: [] }; L.topics[d.id].push(t) }
        pt.words.forEach(w => {
          if (!t.words.some(x => lower(x.word) === lower(w.word))) t.words.push(clean(w))
        })
      })
    })
    L.packsApplied = 3
    changed = true
  }
  DICTS.forEach(d => {
    if (!L.topics[d.id].length) L.topics[d.id].push({ id: 'topic-' + uid(), title: 'New Topic', titleRu: 'Новая тема', words: [] })
    if (!L.activeTopic[d.id] || !L.topics[d.id].some(t => t.id === L.activeTopic[d.id])) L.activeTopic[d.id] = L.topics[d.id][0].id
    // чистим банк ошибок от удалённых слов
    const alive = new Set(allWords(d.id).map(w => lower(w.word)))
    Object.keys(L.mistakes[d.id]).forEach(k => { if (!alive.has(k)) { delete L.mistakes[d.id][k]; changed = true } })
  })
  if (L.activeMode !== 'self' && L.activeMode !== 'svyat') { L.activeMode = 'self'; changed = true }
  if (changed) saveState()
}

// === ЧТЕНИЕ (всё с защитой от раннего вызова) ===
export const topics = d => state.language?.topics?.[d] || []
export const topicById = (d, id) => topics(d).find(t => t.id === id) || null
export const wordsOf = (d, id) => (topicById(d, id)?.words) || []
export const allWords = d => topics(d).flatMap(t => t.words)
export const stats = d => (d === 'svyat' ? state.language?.svyatGame : state.language?.wordsGame) || { streak: 0, lastPlayed: null, bestSeconds: null, totalGames: 0, muted: false }
export const activeTopicId = d => state.language?.activeTopic?.[d] || null
export function setActiveTopic(d, id) { ensureLanguage(); state.language.activeTopic[d] = id; saveState() }
export function setMode(m) { ensureLanguage(); state.language.activeMode = m; saveState() }
export const mode = () => state.language?.activeMode || 'self'
export const mistakesOf = d => state.language?.mistakes?.[d] || {}
export function mistakeCount(d) { return Object.keys(mistakesOf(d)).length }
export const lastImport = () => state.language?.lastImport || null

export function findWord(d, word) {
  for (const t of topics(d)) {
    const i = t.words.findIndex(w => lower(w.word) === lower(word))
    if (i >= 0) return { topic: t, index: i, entry: t.words[i] }
  }
  return null
}

// === ТЕМЫ ===
export function addTopic(d, title, titleRu) {
  ensureLanguage()
  const t = { id: 'topic-' + uid(), title: title.trim() || 'New Topic', titleRu: (titleRu || '').trim() || 'Новая тема', words: [] }
  topics(d).push(t)
  state.language.activeTopic[d] = t.id
  saveState()
  return t
}
export function renameTopic(d, id, title, titleRu) {
  const t = topicById(d, id)
  if (!t) return
  t.title = title.trim() || t.title
  t.titleRu = (titleRu || '').trim() || t.titleRu
  saveState()
}
export function deleteTopic(d, id) {
  const list = topics(d)
  const i = list.findIndex(t => t.id === id)
  if (i < 0) return null
  const [removed] = list.splice(i, 1)
  if (state.language.activeTopic[d] === id) state.language.activeTopic[d] = list[0]?.id || null
  saveState()
  return { removed, index: i }
}
export function restoreTopic(d, payload) {
  topics(d).splice(Math.min(payload.index, topics(d).length), 0, payload.removed)
  saveState()
}

// === СЛОВА ===
export function validateRow(r) {
  const errors = []
  if (!String(r.word || '').trim()) errors.push('нет слова')
  if (!String(r.trans || '').trim()) errors.push('нет перевода')
  return errors
}
export function addWord(d, topicId, row) {
  const t = topicById(d, topicId)
  if (!t) return { ok: false, error: 'тема не найдена' }
  const errors = validateRow(row)
  if (errors.length) return { ok: false, error: errors.join(', ') }
  if (t.words.some(w => lower(w.word) === lower(row.word))) return { ok: false, error: 'дубль' }
  t.words.push(clean(row))
  saveState()
  return { ok: true }
}
export function updateWord(d, topicId, index, patch) {
  const t = topicById(d, topicId)
  if (!t || !t.words[index]) return
  const next = clean({ ...t.words[index], ...patch })
  if (!next.word || !next.trans) return
  t.words[index] = next
  saveState()
}
export function deleteWord(d, topicId, index) {
  const t = topicById(d, topicId)
  if (!t || !t.words[index]) return null
  const [removed] = t.words.splice(index, 1)
  delete state.language.mistakes[d][lower(removed.word)]
  saveState()
  return { removed, index, topicId }
}
export function restoreWord(d, payload) {
  const t = topicById(d, payload.topicId)
  if (!t) return
  t.words.splice(Math.min(payload.index, t.words.length), 0, payload.removed)
  saveState()
}

// === CSV / TSV: парсер с кавычками и авто-разделителем ===
function detectDelim(line) {
  const t = (line.match(/\t/g) || []).length
  const c = (line.match(/,/g) || []).length
  const s = (line.match(/;/g) || []).length
  if (t >= c && t >= s && t > 0) return '\t'
  if (s > c) return ';'
  return ','
}
function parseLine(line, d) {
  const out = []
  let cur = '', q = false
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) {
      if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++ } else q = false }
      else cur += ch
    } else if (ch === '"') q = true
    else if (ch === d) { out.push(cur); cur = '' }
    else cur += ch
  }
  out.push(cur)
  return out.map(s => s.trim())
}
const HEADER_MAP = {
  word: ['word', 'слово', 'term', 'фраза'],
  focus: ['focus', 'ударное', 'ударное слово', 'акцент'],
  trans: ['trans', 'translation', 'перевод', 'definition', 'значение'],
  example: ['example', 'пример', 'sentence'],
  exampleRu: ['exampleru', 'перевод примера', 'пример ru', 'ru'],
  emoji: ['emoji', 'эмодзи', 'иконка']
}
export function parseTable(text) {
  const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n').filter(l => l.trim() !== '')
  if (!lines.length) return { rows: [], mapping: null, delim: ',', hasHeader: false }
  const delim = detectDelim(lines[0])
  const first = parseLine(lines[0], delim).map(lower)
  const mapping = {}
  let hasHeader = false
  first.forEach((h, i) => {
    for (const key of Object.keys(HEADER_MAP)) {
      if (HEADER_MAP[key].includes(h)) { mapping[key] = i; hasHeader = true }
    }
  })
  const order = hasHeader ? mapping : { word: 0, focus: 1, trans: 2, example: 3, exampleRu: 4, emoji: 5 }
  const dataLines = hasHeader ? lines.slice(1) : lines
  const rows = dataLines.map((line, n) => {
    const cells = parseLine(line, delim)
    const row = {}
    Object.keys(order).forEach(k => { row[k] = cells[order[k]] || '' })
    if (!row.emoji) row.emoji = '📖'
    return { line: n + (hasHeader ? 2 : 1), row, errors: validateRow(row) }
  })
  return { rows, mapping: order, delim, hasHeader }
}

// === ИМПОРТ ПАЧКОЙ + ОТКАТ ===
export function importRows(d, topicId, parsed) {
  const t = topicById(d, topicId)
  if (!t) return { added: 0, skipped: 0 }
  const seen = new Set(t.words.map(w => lower(w.word)))
  const keys = []
  let skipped = 0
  parsed.forEach(p => {
    if (p.errors.length) { skipped++; return }
    const k = lower(p.row.word)
    if (seen.has(k)) { skipped++; return }
    seen.add(k)
    t.words.push(clean(p.row))
    keys.push(k)
  })
  const batch = { id: uid(), dict: d, topicId, keys, at: today() }
  state.language.lastImport = batch
  saveState()
  return { added: keys.length, skipped, batch }
}
export function undoLastImport() {
  const b = state.language.lastImport
  if (!b) return 0
  const t = topicById(b.dict, b.topicId)
  let n = 0
  if (t) {
    b.keys.forEach(k => {
      const i = t.words.findIndex(w => lower(w.word) === k)
      if (i >= 0) { t.words.splice(i, 1); n++ }
    })
  }
  state.language.lastImport = null
  saveState()
  return n
}

// === БАНК ОШИБОК И ПОВТОРЕНИЕ ===
export function recordMiss(d, entry, topicId) {
  ensureLanguage()
  const k = lower(entry.word)
  const m = state.language.mistakes[d]
  if (!m[k]) m[k] = { word: entry.word, topicId, count: 0, last: today() }
  m[k].count++
  m[k].last = today()
  m[k].topicId = topicId
  saveState()
}
export function clearMiss(d, word) {
  ensureLanguage()
  delete state.language.mistakes[d][lower(word)]
  saveState()
}
export function reviewQueue(d, limit = REVIEW_LIMIT) {
  const m = mistakesOf(d)
  return Object.values(m)
    .sort((a, b) => b.count - a.count || String(a.last).localeCompare(String(b.last)))
    .map(rec => findWord(d, rec.word))
    .filter(Boolean)
    .slice(0, limit)
    .map(f => ({ entry: f.entry, topicId: f.topic.id, kind: 'review' }))
}

// === ПРИМЕР ДЛЯ РАЗБОРА ОШИБОК ===
export function exampleFor(w) {
  if (w.example) return { en: w.example, ru: w.exampleRu || '' }
  return {
    en: `Today I learned the word "${w.word}" — it means "${w.trans}" in Russian.`,
    ru: `Сегодня я выучила слово «${w.word}» — по-русски оно значит «${w.trans}».`
  }
}