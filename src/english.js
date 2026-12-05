// ============================================================
//  english.js — раздел кабинета «Английский язык»
//  Темы хранятся здесь: карточки тем, слова, ручное добавление,
//  импорт CSV/TSV из Excel по темам, предпросмотр и откат пачки.
// ============================================================

import * as store from './words-store.js'
import { showWords } from './words.js'
import './english.css'

let root = null
const ui = {
  dict: 'self',
  openTopic: null,
  editing: null,        // { topicId, index }
  renaming: null,       // topicId
  draft: '',
  parsed: null,
  target: null,         // topicId для импорта
  newTitle: '',
  undo: null            // { kind:'word'|'topic'|'import', payload, label }
}

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export function renderEnglish() {
  root = document.getElementById('english-container')
  if (!root) return
  store.ensureLanguage()
  if (!ui.target || !store.topicById(ui.dict, ui.target)) ui.target = store.activeTopicId(ui.dict)
  const d = ui.dict
  const list = store.topics(d)

  root.innerHTML = `
    <section class="en-card">
      <div class="en-top">
        <div class="en-titlewrap">
          <span class="en-badge">📚</span>
          <div>
            <div class="en-kicker">07 · Английский язык</div>
            <h2 class="en-title">English</h2>
          </div>
        </div>
        <div class="en-dicts">
          ${store.DICTS.map(x => `<button class="en-dict ${d === x.id ? 'active' : ''}" data-dict="${x.id}">${x.label}</button>`).join('')}
        </div>
      </div>
      <div class="en-sub">темы, слова и импорт из Excel — игра берёт темы отсюда</div>

      <div class="en-topics">
        ${list.map(t => topicCard(d, t)).join('')}
        <div class="en-topic new">
          <input class="en-input" id="enNewTitle" placeholder="New topic name (English)" value="${esc(ui.newTitle)}" maxlength="60">
          <input class="en-input" id="enNewTitleRu" placeholder="Название по-русски" maxlength="60">
          <button class="en-btn primary" id="enAddTopic">＋ тема</button>
        </div>
      </div>

      <div class="en-import">
        <div class="en-import-head">
          <div class="en-admin-sub">Импорт из Excel / CSV по темам</div>
          <select class="en-select" id="enTarget">
            ${list.map(t => `<option value="${t.id}" ${t.id === ui.target ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}
          </select>
        </div>
        <div class="en-drop" id="enDrop">
          <textarea class="en-textarea" id="enPaste" placeholder="Вставь сюда диапазон из Excel (Ctrl+C → Ctrl+V) или перетащи .csv / .tsv файл&#10;колонки: слово | ударное слово | перевод | пример | перевод примера | emoji">${esc(ui.draft)}</textarea>
          <div class="en-drop-row">
            <label class="en-btn">📄 файл CSV/TSV<input type="file" id="enFile" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" hidden></label>
            <button class="en-btn" id="enClear">очистить</button>
          </div>
        </div>
        <div id="enPreview">${previewHtml()}</div>
        <div class="en-import-actions">
          <button class="en-btn primary" id="enCommit" ${ui.parsed && ui.parsed.rows.some(r => !r.errors.length) ? '' : 'disabled'}>Добавить слова</button>
          ${store.lastImport() ? '<button class="en-btn warn" id="enUndoImport">откатить последний импорт</button>' : ''}
        </div>
      </div>

      <div class="en-manual">
        <div class="en-admin-sub">Добавить слово вручную в тему</div>
        <select class="en-select" id="enManualTopic">
          ${list.map(t => `<option value="${t.id}" ${t.id === ui.target ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}
        </select>
        <div class="en-manual-row">
          <input class="en-input" id="enW" placeholder="a jar of jam" maxlength="60">
          <input class="en-input" id="enF" placeholder="jar (ударное)" maxlength="30">
          <input class="en-input" id="enT" placeholder="банка варенья" maxlength="80">
        </div>
        <div class="en-manual-row">
          <input class="en-input" id="enE" placeholder="пример (англ.)" maxlength="160">
          <input class="en-input" id="enER" placeholder="перевод примера" maxlength="160">
          <input class="en-input en-emoji" id="enEm" placeholder="🍓" maxlength="4">
          <button class="en-btn primary" id="enAddWord">＋</button>
        </div>
      </div>

      ${ui.undo ? `<div class="en-undo">${esc(ui.undo.label)}${ui.undo.kind !== 'import' ? ' <button id="enUndo">вернуть</button>' : ''}</div>` : ''}
    </section>`

  bind()
}

function topicCard(d, t) {
  const miss = Object.values(store.mistakesOf(d)).filter(m => m.topicId === t.id).length
  const open = ui.openTopic === t.id
  return `
    <div class="en-topic ${open ? 'open' : ''}">
      ${ui.renaming === t.id ? `
        <div class="en-rename">
          <input class="en-input" id="enRenTitle" value="${esc(t.title)}" maxlength="60">
          <input class="en-input" id="enRenRu" value="${esc(t.titleRu)}" maxlength="60">
          <button class="en-btn primary" data-rensave="${t.id}">✓</button>
          <button class="en-btn" data-rencancel="1">✕</button>
        </div>` : `
        <div class="en-topic-head">
          <div class="en-topic-names">
            <div class="en-topic-title">${esc(t.title)}</div>
            <div class="en-topic-ru">${esc(t.titleRu)}</div>
          </div>
          <div class="en-topic-meta">${t.words.length} слов · ${miss} на повторении</div>
        </div>
        <div class="en-topic-actions">
          <button class="en-btn primary" data-play="${t.id}">▶ Играть</button>
          <button class="en-btn" data-open="${t.id}">${open ? 'скрыть слова' : '📖 слова'}</button>
          <button class="en-btn icon" data-ren="${t.id}" title="Переименовать">✎</button>
          <button class="en-btn icon danger" data-deltopic="${t.id}" title="Удалить тему">×</button>
        </div>`}
      ${open ? `<ul class="en-words">${t.words.map((w, i) => wordRow(d, t, w, i)).join('') || '<li class="en-empty">В теме пока нет слов — импортируй CSV или добавь вручную.</li>'}</ul>` : ''}
    </div>`
}

function wordRow(d, t, w, i) {
  if (ui.editing && ui.editing.topicId === t.id && ui.editing.index === i) {
    return `
      <li class="en-word editing">
        <div class="en-edit">
          <input class="en-input" id="edW" value="${esc(w.word)}" maxlength="60">
          <input class="en-input" id="edF" value="${esc(w.focus || '')}" placeholder="ударное слово" maxlength="30">
          <input class="en-input" id="edT" value="${esc(w.trans)}" maxlength="80">
          <input class="en-input" id="edE" value="${esc(w.example || '')}" placeholder="пример (англ.)" maxlength="160">
          <input class="en-input" id="edER" value="${esc(w.exampleRu || '')}" placeholder="перевод примера" maxlength="160">
          <input class="en-input en-emoji" id="edEm" value="${esc(w.emoji || '')}" maxlength="4">
          <div class="en-edit-actions">
            <button class="en-btn primary" data-edsave="${t.id}:${i}">Сохранить</button>
            <button class="en-btn" data-edcancel="1">Отмена</button>
          </div>
        </div>
      </li>`
  }
  return `
    <li class="en-word">
      <span class="en-word-emoji">${w.emoji || '📖'}</span>
      <div class="en-word-main">
        <span class="en-word-title">${esc(w.word)}</span>
        <span class="en-word-trans">${esc(w.trans)}</span>
        ${w.example ? `<span class="en-word-ex">${esc(w.example)}</span>` : ''}
      </div>
      <button class="en-btn icon" data-ed="${t.id}:${i}" title="Править">✎</button>
      <button class="en-btn icon danger" data-delword="${t.id}:${i}" title="Удалить">×</button>
    </li>`
}

function previewHtml() {
  if (!ui.parsed) return '<div class="en-preview-empty">Предпросмотр появится после вставки таблицы или выбора файла.</div>'
  const good = ui.parsed.rows.filter(r => !r.errors.length).length
  const bad = ui.parsed.rows.length - good
  return `
    <div class="en-preview">
      <div class="en-preview-meta">распознано строк: ${ui.parsed.rows.length} · готово к добавлению: <b>${good}</b> · с проблемами: <b>${bad}</b> · разделитель: ${ui.parsed.delim === '\t' ? 'табуляция' : ui.parsed.delim}</div>
      <table class="en-table">
        <thead><tr><th>#</th><th>слово</th><th>ударное</th><th>перевод</th><th>пример</th><th>статус</th></tr></thead>
        <tbody>
          ${ui.parsed.rows.slice(0, 12).map(r => `
            <tr class="${r.errors.length ? 'bad' : ''}">
              <td>${r.line}</td><td>${esc(r.row.word)}</td><td>${esc(r.row.focus || '')}</td><td>${esc(r.row.trans)}</td><td class="ex">${esc(r.row.example || '')}</td>
              <td>${r.errors.length ? '⚠ ' + esc(r.errors.join(', ')) : '✓'}</td>
            </tr>`).join('')}
        </tbody>
      </table>
      ${ui.parsed.rows.length > 12 ? `<div class="en-preview-more">…и ещё ${ui.parsed.rows.length - 12} строк</div>` : ''}
    </div>`
}

function refreshPreview() {
  const box = root.querySelector('#enPreview')
  if (box) box.innerHTML = previewHtml()
  const commit = root.querySelector('#enCommit')
  if (commit) commit.disabled = !(ui.parsed && ui.parsed.rows.some(r => !r.errors.length))
}

function bind() {
  root.querySelectorAll('[data-dict]').forEach(b => b.addEventListener('click', () => {
    ui.dict = b.dataset.dict; ui.openTopic = null; ui.editing = null; ui.target = store.activeTopicId(ui.dict); renderEnglish()
  }))
  root.querySelector('#enAddTopic').addEventListener('click', () => {
    const title = root.querySelector('#enNewTitle').value.trim()
    const ru = root.querySelector('#enNewTitleRu').value.trim()
    if (!title) return
    store.addTopic(ui.dict, title, ru)
    ui.newTitle = ''
    renderEnglish()
  })
  root.querySelectorAll('[data-play]').forEach(b => b.addEventListener('click', () => showWords({ dict: ui.dict, topicId: b.dataset.play })))
  root.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => { ui.openTopic = ui.openTopic === b.dataset.open ? null : b.dataset.open; ui.editing = null; renderEnglish() }))
  root.querySelectorAll('[data-ren]').forEach(b => b.addEventListener('click', () => { ui.renaming = b.dataset.ren; renderEnglish() }))
  root.querySelectorAll('[data-rensave]').forEach(b => b.addEventListener('click', () => {
    store.renameTopic(ui.dict, b.dataset.rensave, root.querySelector('#enRenTitle').value, root.querySelector('#enRenRu').value)
    ui.renaming = null; renderEnglish()
  }))
  root.querySelectorAll('[data-rencancel]').forEach(b => b.addEventListener('click', () => { ui.renaming = null; renderEnglish() }))
  root.querySelectorAll('[data-deltopic]').forEach(b => b.addEventListener('click', () => {
    const payload = store.deleteTopic(ui.dict, b.dataset.deltopic)
    if (payload) { ui.undo = { kind: 'topic', payload, label: `Тема «${payload.removed.title}» удалена` }; ui.openTopic = null; renderEnglish() }
  }))
  root.querySelectorAll('[data-ed]').forEach(b => b.addEventListener('click', () => {
    const [tid, i] = b.dataset.ed.split(':'); ui.editing = { topicId: tid, index: +i }; renderEnglish()
  }))
  root.querySelectorAll('[data-edsave]').forEach(b => b.addEventListener('click', () => {
    const [tid, i] = b.dataset.edsave.split(':')
    store.updateWord(ui.dict, tid, +i, {
      word: root.querySelector('#edW').value, focus: root.querySelector('#edF').value,
      trans: root.querySelector('#edT').value, example: root.querySelector('#edE').value,
      exampleRu: root.querySelector('#edER').value, emoji: root.querySelector('#edEm').value
    })
    ui.editing = null; renderEnglish()
  }))
  root.querySelectorAll('[data-edcancel]').forEach(b => b.addEventListener('click', () => { ui.editing = null; renderEnglish() }))
  root.querySelectorAll('[data-delword]').forEach(b => b.addEventListener('click', () => {
    const [tid, i] = b.dataset.delword.split(':')
    const payload = store.deleteWord(ui.dict, tid, +i)
    if (payload) { ui.undo = { kind: 'word', payload, label: `Слово «${payload.removed.word}» удалено` }; renderEnglish() }
  }))

  // импорт
  const paste = root.querySelector('#enPaste')
  paste.addEventListener('input', () => { ui.draft = paste.value; ui.parsed = store.parseTable(ui.draft); refreshPreview() })
  root.querySelector('#enFile').addEventListener('change', e => {
    const f = e.target.files[0]
    if (!f) return
    f.text().then(txt => { ui.draft = txt; paste.value = txt; ui.parsed = store.parseTable(txt); refreshPreview() })
  })
  const drop = root.querySelector('#enDrop')
  drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over') })
  drop.addEventListener('dragleave', () => drop.classList.remove('over'))
  drop.addEventListener('drop', e => {
    e.preventDefault(); drop.classList.remove('over')
    const f = e.dataTransfer.files[0]
    if (f) f.text().then(txt => { ui.draft = txt; paste.value = txt; ui.parsed = store.parseTable(txt); refreshPreview() })
  })
  root.querySelector('#enClear').addEventListener('click', () => { ui.draft = ''; ui.parsed = null; paste.value = ''; refreshPreview() })
  root.querySelector('#enTarget').addEventListener('change', e => { ui.target = e.target.value })
  root.querySelector('#enCommit').addEventListener('click', () => {
    if (!ui.parsed) return
    const res = store.importRows(ui.dict, ui.target, ui.parsed.rows)
    ui.draft = ''; ui.parsed = null
    ui.undo = { kind: 'import', payload: null, label: `Импортировано ${res.added} слов, пропущено ${res.skipped}` }
    renderEnglish()
  })
  const undoImport = root.querySelector('#enUndoImport')
  if (undoImport) undoImport.addEventListener('click', () => {
    const n = store.undoLastImport()
    ui.undo = { kind: 'import', payload: null, label: `Откачено ${n} слов последнего импорта` }
    renderEnglish()
  })

  // ручное добавление
  root.querySelector('#enManualTopic').addEventListener('change', e => { ui.target = e.target.value })
  root.querySelector('#enAddWord').addEventListener('click', () => {
    const tid = root.querySelector('#enManualTopic').value
    const res = store.addWord(ui.dict, tid, {
      word: root.querySelector('#enW').value, focus: root.querySelector('#enF').value,
      trans: root.querySelector('#enT').value, example: root.querySelector('#enE').value,
      exampleRu: root.querySelector('#enER').value, emoji: root.querySelector('#enEm').value || '📖'
    })
    if (res.ok) { ui.openTopic = tid; renderEnglish() }
    else {
      const w = root.querySelector('#enW')
      w.classList.add('dup'); w.title = res.error
      setTimeout(() => w.classList.remove('dup'), 700)
    }
  })

  const undo = root.querySelector('#enUndo')
  if (undo) undo.addEventListener('click', () => {
    if (ui.undo.kind === 'word') store.restoreWord(ui.dict, ui.undo.payload)
    if (ui.undo.kind === 'topic') store.restoreTopic(ui.dict, ui.undo.payload)
    ui.undo = null
    renderEnglish()
  })
}