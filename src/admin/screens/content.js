// Lists and forms for every kind of content.
import {blocks, fieldsOf, kinds, newBlock, seoGaps, slugify, uid, untranslated, validate} from '../../studio/schema.js'
import {areaOf} from '../../studio/operations.js'
import {openDraft, stateBadge} from '../lib/draft.js'
import {env, forget, items, media, team} from '../lib/env.js'
import {form, put} from '../lib/fields.js'
import {archive, history, itemMenu, mayPublish, mayWrite, publish, status} from '../lib/publish.js'
import {S, pick, say, when} from '../lib/text.js'
import {fill, act, badge, button, denied, dialogBox, empty, h, heading, icon, iconButton, later, moved, pager, search, select, table, tabs} from '../lib/ui.js'

const uiKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
export const open = item => env.go(item.kind === 'page' || item.kind === 'template' ? '#/builder/' + item.id : '#/edit/' + item.id)

export async function createItem(kind) {
  if (kind === 'section') return                                   // sections are saved from the builder
  const spec = kinds[kind], templates = kind === 'page' ? await items('template').catch(() => []) : []
  const ar = h('input', {required: true, maxLength: 200, dir: 'rtl'}), en = h('input', {maxLength: 200, dir: 'ltr'})
  let from = templates[0]?.id || ''
  const go = button(S('إنشاء', 'Create'), null, {kind: 'primary', type: 'submit'})
  const box = dialogBox(S(`${spec.one[0]} جديد`, `New ${spec.one[1].toLowerCase()}`), h('form.form', {onsubmit: async e => {
    e.preventDefault()
    const title = {ar: ar.value.trim(), en: en.value.trim()}, doc = {title}
    if (spec.fields.some(f => f.k === 'slug')) doc.slug = {ar: slugify(title.ar) || uiKey(), en: slugify(title.en)}
    if (kind === 'page' || kind === 'template') doc.blocks = structuredClone(templates.find(t => t.id === from)?.draft.blocks || [newBlock('hero')]).map(b => ({...b, id: uid()}))
    if (kind === 'page' && doc.blocks[0]?.type === 'hero') doc.blocks[0].props.line1 = title
    if (kind === 'project') doc.concept = true
    const made = await act(go, () => env.ops.create_draft(kind, (slugify(title.en).replace(/[^a-z0-9-]/g, '') || kind) + '-' + uiKey(), doc))
    if (made) { forget('items:' + kind); box.close(); open({id: made.id, kind}) }
  }}, h('label', S('العنوان بالعربية', 'Arabic title'), ar), h('label', S('العنوان بالإنجليزية', 'English title'), en), templates.length ? h('label', S('ابدأ من', 'Start from'), select(S('القالب', 'Template'), [...templates.map(t => [t.id, pick(t.draft.title)]), ['', S('صفحة فارغة', 'Empty page')]], from, v => { from = v })) : null, h('div.row.end', go)))
  ar.focus()
}
export async function duplicate(item) {
  const doc = structuredClone(item.draft), key = uiKey()
  doc.title = {ar: (doc.title?.ar || '') + ' (نسخة)', en: doc.title?.en ? doc.title.en + ' (copy)' : ''}
  if (doc.slug) doc.slug = {ar: (doc.slug.ar || 'copy') + '-' + key, en: doc.slug.en ? doc.slug.en + '-' + key : ''}
  if (doc.blocks) doc.blocks = doc.blocks.map(b => ({...b, id: uid()}))
  const made = await act(null, () => env.ops.create_draft(item.kind, item.key.slice(0, 60) + '-' + key, doc), S('تم إنشاء نسخة كمسودة.', 'Copied as a draft.'))
  if (made) { forget('items:' + item.kind); open({id: made.id, kind: item.kind}) }
}

export function listScreen(kind) {
  const spec = kinds[kind], area = areaOf(kind), writes = env.can(area + '.write'), creates = writes && kind !== 'section', publishes = env.can(area + '.publish')
  let words = '', show = 'all', page = 0
  const size = 25, body = h('div')
  const load = () => fill(body, later(async () => {
    const [list, people] = await Promise.all([show === 'archived' ? env.ops.list_items(kind, {archived: true}) : items(kind), team()])
    const shown = list.filter(x => (pick(x.draft.title) + (x.draft.title?.ar || '') + (x.draft.title?.en || '') + x.key).toLowerCase().includes(words.toLowerCase()) && (show === 'all' || show === 'archived' || (show === 'published' ? x.published_version : show === 'draft' ? !x.published_version : x.review_version === x.version)))
    if (!shown.length) return words || show !== 'all' ? empty(S('لا توجد نتائج', 'No results')) : empty(S(`لا توجد عناصر بعد`, `Nothing here yet`), kind === 'testimonial' ? S('أضف آراء حقيقية فقط، بموافقة أصحابها.', 'Add real quotes only, with permission.') : kind === 'client' ? S('أضف العملاء الذين وافقوا على ذكر أسمائهم.', 'Add clients who agreed to be named.') : kind === 'section' ? S('افتح أي صفحة في المحرر واحفظ أحد أقسامها هنا.', 'Open a page in the builder and save one of its sections here.') : '', creates && button(S(`إضافة ${spec.one[0]}`, `Add ${spec.one[1].toLowerCase()}`), () => createItem(kind), {kind: 'primary', ic: 'plus'}))
    const reload = () => { forget('items:' + kind); load() }, order = async (x, by) => { const all = list.map(y => y.id), i = all.indexOf(x.id); await act(null, () => env.ops.reorder(kind, moved(all, i, i + by))); reload() }
    const featured = list.filter(x => x.featured_rank).sort((a, b) => a.featured_rank - b.featured_rank).map(x => x.id)
    const feature = async x => { await act(null, () => env.ops.feature_projects(x.featured_rank ? featured.filter(i => i !== x.id) : [...featured, x.id])); reload() }
    return [table([
      [S('العنوان', 'Title'), x => h('button.link', {type: 'button', onclick: () => open(x)}, pick(x.draft.title) || x.key), 'main'],
      [S('الحالة', 'Status'), x => [status(x), x.review_version === x.version && !x.archived_at ? badge(S('ينتظر النشر', 'Waiting to publish'), 'changed') : null]],
      [S('الإنجليزية', 'English'), x => { const n = untranslated(kind, x.draft, x.key); return n ? badge(S(`ناقص ${n}`, `${n} missing`), 'draft') : badge(S('مكتملة', 'Complete'), 'live') }],
      [S('آخر تعديل', 'Edited'), x => h('small', when(x.updated_at), x.updated_by ? h('br') : null, people.get(x.updated_by)?.name || '')],
      ...(kind === 'project' ? [[S('مميز', 'Featured'), x => h('button.star', {type: 'button', 'aria-pressed': String(Boolean(x.featured_rank)), 'aria-label': S('مميز في الصفحة الرئيسية', 'Featured on the homepage') + (x.featured_rank ? ' ' + x.featured_rank : ''), disabled: !publishes || !x.published_version || show === 'archived', onclick: () => feature(x)}, icon('star'), x.featured_rank ? String(x.featured_rank) : '')]] : []),
      ['', x => h('div.row.end', publishes && show === 'all' && !words ? [iconButton(S('أعلى', 'Move up'), 'up', () => order(x, -1), {disabled: list[0] === x}), iconButton(S('أسفل', 'Move down'), 'down', () => order(x, 1), {disabled: list.at(-1) === x})] : null,
        show === 'archived' ? writes && button(S('إعادة', 'Bring back'), () => archive(x, false, load), {kind: 'ghost'}) : itemMenu(x, reload, [[S('فتح', 'Open'), () => open(x)], writes && x.key !== 'home' && [S('إنشاء نسخة', 'Duplicate'), () => duplicate(x)]])), 'end'],
    ], shown.slice(page * size, page * size + size), {onrow: open, label: say(spec)}), pager(page, size, shown.length, n => { page = n; load() })]
  }))
  load()
  return h('div', heading(say(spec), {text: kind === 'project' ? S('أول ثلاثة مشاريع مميزة هي التي يهبط عليها الجناح في الصفحة الرئيسية.', 'The first three featured projects are where the wing lands on the homepage.') : '', actions: [creates && button(S(`إضافة ${spec.one[0]}`, `Add ${spec.one[1].toLowerCase()}`), () => createItem(kind), {kind: 'primary', ic: 'plus'})]}),
    h('div.toolbar', tabs([['all', S('الكل', 'All')], ['published', S('المنشور', 'Published')], ['draft', S('المسودات', 'Drafts')], ['review', S('ينتظر النشر', 'Waiting')], ['archived', S('الأرشيف', 'Archive')]], show, v => { show = v; page = 0; load() }, S('تصفية', 'Filter')), search(S('بحث بالعنوان', 'Search titles'), v => { words = v; page = 0; load() })), body)
}

/** Keeps the page from being left with unsaved work, and stops the draft's timers afterwards. */
export function guard(draft) {
  const warn = e => { if (draft.dirty) e.preventDefault() }
  addEventListener('beforeunload', warn)
  env.leave = async () => { const ok = await draft.flush(); if (ok || await import('../lib/ui.js').then(u => u.confirmBox(S('لم تُحفظ كل التعديلات', 'Some changes are not saved'), S('ستبقى نسخة منها على هذا الجهاز ونعرضها عند عودتك.', 'A copy stays on this device and is offered when you come back.'), {yes: S('المغادرة', 'Leave')}))) { removeEventListener('beforeunload', warn); draft.close(); env.leave = null; return true } return false }
}
const tabNames = {main: ['المحتوى', 'Content'], story: ['القصة والنتائج', 'Story and results'], facts: ['البيانات', 'Details'], media: ['الصور والمشهد', 'Media and scene'], seo: ['البحث والمشاركة', 'Search and sharing'], colours: ['الألوان', 'Colours'], type: ['الخطوط', 'Type'], layout: ['التخطيط', 'Layout']}

export async function editScreen(id, startTab) {
  const item = await env.ops.get_item(id), spec = kinds[item.kind], fields = fieldsOf(item.kind, item.key), writes = mayWrite(item)
  const badgeNode = stateBadge(), state = h('span'), body = h('div.panel'), title = h('span')
  let tab = 'main'
  const names = [...new Set(fields.map(f => f.tab || 'main'))]
  if (names.includes(startTab)) tab = startTab
  const draft = openDraft(env.ops, item, {editable: writes, onstate: s => { badgeNode.set(s); if (s === 'saved') { forget('items:' + item.kind); head() } }, onchange: whole => { if (whole) paint(); else side() }})
  draft.onpublish = () => head()
  guard(draft)
  const undo = iconButton(S('تراجع', 'Undo'), 'undo', () => draft.undo()), redo = iconButton(S('إعادة', 'Redo'), 'redo', () => draft.redo())
  const aside = h('div')
  function head() { fill(state, status(item)); title.textContent = pick(draft.doc.title) || item.key; undo.disabled = !draft.canUndo; redo.disabled = !draft.canRedo }
  function side() { head(); if (tab === 'seo') fill(aside, seoPreview(draft.doc, item.kind)) ; else fill(aside) }
  function paint() {
    const problems = validate(item.kind, draft.doc, item.key)
    fill(body, form(fields.filter(f => (f.tab || 'main') === tab), {read: p => p.reduce((v, k) => v?.[k], draft.doc), write: (p, v, name) => { draft.edit(d => put(d, p, v), name); if (!name) paint() }, problems, disabled: !writes}), aside)
    side()
  }
  paint()
  return h('div', heading(title, {crumbs: [[say(spec), '#/' + item.kind]], actions: [badgeNode, state, undo, redo, button(S('السجل', 'History'), () => history(draft), {kind: 'ghost', ic: 'history'}), spec.public && button(S('معاينة', 'Preview'), () => preview(draft), {kind: 'ghost', ic: 'eye'}), (mayPublish(item) || writes) && button(mayPublish(item) ? S('نشر', 'Publish') : S('طلب نشر', 'Ask to publish'), () => publish(draft), {kind: 'primary'})]}),
    !writes && h('p.note', item.archived_at ? S('العنصر مؤرشف: للقراءة فقط.', 'This item is archived: read only.') : S('للقراءة فقط حسب دورك.', 'Read only for your role.')),
    names.length > 1 && h('div.toolbar', tabs(names.map(n => [n, say(tabNames[n])]), tab, v => { tab = v; paint() }, S('أقسام النموذج', 'Form sections'))), body)
}
export async function preview(draft, lang = 'ar') { if (await draft.flush()) window.open(`preview.html?id=${draft.item.id}&lang=${lang}`, '_blank', 'noopener') }

export function seoPreview(doc, kind) {
  const s = doc.seo || {}, gaps = seoGaps(doc), names = {'title.ar': S('العنوان العربي', 'Arabic title'), 'title.en': S('العنوان الإنجليزي', 'English title'), 'description.ar': S('الوصف العربي', 'Arabic description'), 'description.en': S('الوصف الإنجليزي', 'English description'), image: S('صورة المشاركة', 'Sharing image')}
  const box = h('div.seo-preview')
  media().catch(() => []).then(list => {
    const image = list.find(m => m.id === (s.image || doc.cover || doc.image))
    fill(box, h('h3', S('كيف تظهر', 'How it looks')), h('p.note', S('شكل تقريبي. محركات البحث تقرر العرض والترتيب بنفسها.', 'An approximation. Search engines decide how and where a page appears.')), ...['ar', 'en'].map(l => h('div.pair.two', h('div.result', {dir: l === 'ar' ? 'rtl' : 'ltr'}, h('small', `mostafadiabdev.github.io › ${doc.slug?.[l] || doc.slug?.ar || ''}`), h('b', s.title?.[l] || doc.title?.[l] || '—'), h('p', s.description?.[l] || doc.summary?.[l] || S('بدون وصف', 'No description'))),
      h('div.share', {dir: l === 'ar' ? 'rtl' : 'ltr'}, image?.url ? h('img', {src: image.url, alt: ''}) : h('span.kind', S('بدون صورة', 'No image')), h('b', s.ogTitle?.[l] || s.title?.[l] || doc.title?.[l] || '—'), h('p', s.ogDescription?.[l] || s.description?.[l] || doc.summary?.[l] || '')))),
      gaps.length ? h('p', S('ينقص: ', 'Missing: '), gaps.map(g => names[g]).join(S('، ', ', '))) : h('p', badge(S('مكتمل', 'Complete'), 'live')))
  })
  return box
}
export {blocks}
