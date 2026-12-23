// One open document: autosave, undo, conflict detection, and nothing lost when saving fails.
import {confirmBox, failed, h, toast} from './ui.js'
import {S, when} from './text.js'

const keep = id => 'studio-unsaved-' + id
const store = {get: id => { try { return JSON.parse(localStorage.getItem(keep(id))) } catch { return null } }, set: (id, v) => { try { v ? localStorage.setItem(keep(id), JSON.stringify(v)) : localStorage.removeItem(keep(id)) } catch {} }}
export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** states: saved, waiting, saving, offline, conflict, denied */
export function openDraft(ops, item, {onchange = () => {}, onstate = () => {}, editable = true, delay = 1200} = {}) {
  let doc = structuredClone(item.draft), saved = JSON.stringify(doc), past = [], future = [], timer = 0, running = null, state = 'saved', group = '', wait = 4000
  const d = {
    item,
    get doc() { return doc }, get version() { return item.version }, get state() { return state }, get dirty() { return JSON.stringify(doc) !== saved },
    get canUndo() { return past.length > 0 }, get canRedo() { return future.length > 0 },
    /** edit(d => { d.title.ar = 'x' }, 'title.ar'): edits with the same name in a row are one undo step. */
    edit(change, name = '') {
      if (!editable) return
      const next = structuredClone(doc)
      change(next)
      if (same(next, doc)) return
      if (!name || name !== group) { past.push(doc); if (past.length > 100) past.shift() }
      group = name; future = []; doc = next; touched()
    },
    undo() { if (!past.length) return; future.push(doc); doc = past.pop(); group = ''; touched(true) },
    redo() { if (!future.length) return; past.push(doc); doc = future.pop(); group = ''; touched(true) },
    /** Saves now. Resolves true when everything on screen is stored. */
    async flush() { clearTimeout(timer); if (running) await running; if (d.dirty && state !== 'conflict') await save(); return !d.dirty },
    replace(next, version) { doc = structuredClone(next); saved = JSON.stringify(doc); item.version = version; item.draft = structuredClone(next); past = []; future = []; group = ''; store.set(item.id, null); set('saved'); onchange(true) },
    close() { clearTimeout(timer) },
  }
  const set = next => { state = next; onstate(next) }
  function touched(whole) { onchange(whole); if (!d.dirty) { store.set(item.id, null); clearTimeout(timer); return set('saved') } store.set(item.id, {doc, version: item.version, at: Date.now()}); if (state !== 'conflict') { set('waiting'); clearTimeout(timer); timer = setTimeout(save, delay) } }
  function save() {
    if (running || !d.dirty) return running
    const sending = doc
    set('saving')
    running = ops.save_draft(item.id, item.version, sending).then(r => {
      item.version = r.version; item.updated_at = r.updated_at; item.draft = structuredClone(sending); saved = JSON.stringify(sending); wait = 4000
      running = null
      if (d.dirty) { set('waiting'); timer = setTimeout(save, delay) } else { store.set(item.id, null); set('saved') }
    }, async e => {
      running = null
      if (e.code === 'network') { set('offline'); clearTimeout(timer); timer = setTimeout(save, wait); wait = Math.min(wait * 2, 60000); return }
      if (e.code === 'conflict') { set('conflict'); return resolve() }
      set('denied'); failed(e)
    })
    return running
  }
  async function resolve() {
    let theirs
    try { theirs = await ops.get_item(item.id) } catch (e) { return failed(e) }
    const mine = await confirmBox(S('حفظ شخص آخر نسخة أحدث', 'Someone else saved a newer version'), S(`آخر حفظ: ${when(theirs.updated_at)}. اختر النسخة التي تبقى. نسختهم تُحفظ في السجل قبل استبدالها.`, `Last saved: ${when(theirs.updated_at)}. Choose which version stays. Theirs is kept in the history before it is replaced.`), {yes: S('إبقاء نسختي', 'Keep mine'), no: S('استخدام نسختهم', 'Use theirs')})
    if (!mine) { d.replace(theirs.draft, theirs.version); return toast(S('تم تحميل النسخة الأحدث.', 'The newer version is loaded.')) }
    try { await ops.save_version(item.id, theirs.version, S('قبل الاستبدال', 'Before replacing')); item.version = theirs.version; state = 'waiting'; await save() } catch (e) { failed(e) }
  }
  // Work that never reached the server, from an earlier visit.
  const left = store.get(item.id)
  if (left && editable && !same(left.doc, item.draft)) setTimeout(async () => {
    if (await confirmBox(S('لديك تعديلات لم تُحفظ', 'You have unsaved changes'), S(`من ${when(left.at)}. هل تريد استعادتها؟`, `From ${when(left.at)}. Bring them back?`), {yes: S('استعادة', 'Bring back'), no: S('تجاهل', 'Discard')})) { past.push(doc); doc = left.doc; touched(true) } else store.set(item.id, null)
  })
  return d
}
export const stateText = s => ({saved: S('محفوظ', 'Saved'), waiting: S('تعديلات غير محفوظة', 'Unsaved changes'), saving: S('جارٍ الحفظ…', 'Saving…'), offline: S('غير متصل، سنحاول مجددًا', 'Offline, trying again'), conflict: S('تعارض في النسخ', 'Version conflict'), denied: S('لم يُحفظ', 'Not saved')})[s]
export const stateBadge = () => { const node = h('span.save-state', {role: 'status', 'aria-live': 'polite'}); node.set = s => { node.textContent = stateText(s); node.dataset.state = s }; node.set('saved'); return node }
