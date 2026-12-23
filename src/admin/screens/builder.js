// Visual page builder: layers and library, live canvas, inspector. The canvas is preview.html,
// which draws with the same renderer as the public site.
import {blockGroups, blocks, devices, fixedLayout, kinds, motions, newBlock, styles, uid, validate} from '../../studio/schema.js'
import {openDraft, stateBadge} from '../lib/draft.js'
import {env, forget, items, media} from '../lib/env.js'
import {form, put} from '../lib/fields.js'
import {history, mayPublish, mayWrite, publish, status} from '../lib/publish.js'
import {S, pick, say} from '../lib/text.js'
import {fill, act, badge, button, dialogBox, drawer, empty, h, icon, iconButton, later, moved, select, sortable, tabs, toast} from '../lib/ui.js'
import {guard, preview, seoPreview} from './content.js'

const sizes = {desktop: 1440, tablet: 768, mobile: 390}
export async function builderScreen(id) {
  const item = await env.ops.get_item(id), writes = mayWrite(item), badgeNode = stateBadge(), live = h('span')
  let picked = null, device = 'desktop', lang = 'ar', left = 'layers', right = 'content', styleFor = 'base', data = null, ready = false
  const draft = openDraft(env.ops, item, {editable: writes, onstate: s => { badgeNode.set(s); if (s === 'saved') forget('items:' + item.kind); bar() }, onchange: whole => { bar(); draw(); layers(); if (whole) inspect() }})
  draft.onpublish = () => bar()
  guard(draft)
  const list = () => draft.doc.blocks || [], current = () => list().find(b => b.id === picked), index = () => list().findIndex(b => b.id === picked)

  // ---- canvas
  const frame = h('iframe', {title: S('معاينة الصفحة', 'Page preview'), src: 'preview.html?edit=1'}), stage = h('div.stage', frame)
  const send = m => frame.contentWindow?.postMessage({studio: 1, ...m}, location.origin)
  let queued = 0
  function draw() { if (!ready || !data) return; cancelAnimationFrame(queued); queued = requestAnimationFrame(() => { const site = {...data.site, items: {...data.site.items, page: (data.site.items.page || []).map(p => p.id === item.id ? {...draft.doc, id: p.id, key: p.key} : p)}}; send({type: 'render', site, blobs: data.blobs, blocks: list(), lang, home: item.key === 'home', picked, writes}) }) }
  function fit() { const width = sizes[device], scale = Math.min(1, (stage.clientWidth - 24) / width); frame.style.width = width + 'px'; frame.style.height = (stage.clientHeight - 24) / scale + 'px'; frame.style.transform = `scale(${scale})`; frame.style.marginInlineStart = `${-(width - width * scale) / 2}px`; frame.style.marginInlineEnd = `${-(width - width * scale) / 2}px` }
  const onmessage = e => {
    if (e.source !== frame.contentWindow || e.origin !== location.origin || !e.data?.studio) return
    const m = e.data
    if (m.type === 'ready') { ready = true; draw() }
    if (m.type === 'pick') choose(m.id, false)
    if (m.type === 'text' && writes) draft.edit(d => { const b = d.blocks.find(x => x.id === m.id); if (b) put(b.props, [m.field, lang], String(m.value).slice(0, 1200)) }, m.id + m.field)
    if (m.type === 'text') inspect()
    if (m.type === 'key') keys(m)
  }
  addEventListener('message', onmessage)
  const watcher = new ResizeObserver(fit); watcher.observe(stage)
  const loadData = async () => { data = await env.ops.get_preview(); draw() }
  loadData().catch(e => toast(e.code || 'error', 'bad'))

  // ---- editing
  function choose(next, scroll = true) { picked = next; layers(); inspect(); send({type: 'pick', id: next, scroll}); page.classList.toggle('picked', Boolean(next)) }
  const change = (fn, name) => draft.edit(d => { d.blocks ||= []; fn(d.blocks, d) }, name)
  function add(block, to = picked ? index() + 1 : list().length) {
    if (blocks[block.type]?.once && list().some(b => b.type === block.type)) return toast(S('هذا القسم موجود بالفعل في الصفحة.', 'This section is already on the page.'), 'bad')
    if (block.type === 'hero' && block.variant === 'wing' && list().some(b => b.type === 'hero' && b.variant === 'wing')) block.variant = 'plain'
    change(b => { b.splice(to, 0, block) }); left = 'layers'; leftTabs.set('layers'); choose(block.id)
  }
  const shift = (from, to) => { if (to >= 0 && to < list().length) change((b, d) => { d.blocks = moved(b, from, to) }) }
  const copy = b => add({...structuredClone(b), id: uid()}, list().findIndex(x => x.id === b.id) + 1)
  const remove = b => { change((all, d) => { d.blocks = all.filter(x => x.id !== b.id) }); choose(null); toast(S('تم حذف القسم. استخدم التراجع لإعادته.', 'Section removed. Use undo to bring it back.')) }
  const hide = b => change(all => { const x = all.find(y => y.id === b.id); x.responsive ||= {}; x.responsive.base = {...x.responsive.base, hide: !x.responsive.base?.hide} })

  // ---- left: layers and library
  const leftBody = h('div.side-body')
  function layers() {
    if (left !== 'layers') return
    const node = h('ol.layers', ...list().map((b, i) => h('li', {draggable: writes, data: {id: b.id}, class: (b.id === picked ? 'on ' : '') + (b.responsive?.base?.hide ? 'off' : '')}, h('span.grip', icon('drag')), h('button.layer', {type: 'button', 'aria-current': String(b.id === picked), onclick: () => choose(b.id)}, h('b', blocks[b.type] ? say(blocks[b.type]) : b.type), h('small', pick(b.props?.title || b.props?.line1 || b.props?.text) || '')),
      writes && h('span.layer-tools', iconButton(S('أعلى', 'Move up'), 'up', () => shift(i, i - 1), {disabled: !i}), iconButton(S('أسفل', 'Move down'), 'down', () => shift(i, i + 1), {disabled: i === list().length - 1}), iconButton(b.responsive?.base?.hide ? S('إظهار', 'Show') : S('إخفاء', 'Hide'), b.responsive?.base?.hide ? 'hide' : 'eye', () => hide(b)), iconButton(S('نسخ', 'Duplicate'), 'copy', () => copy(b)), iconButton(S('حذف', 'Remove'), 'trash', () => remove(b))))))
    if (writes) sortable(node, shift)
    const focused = document.activeElement?.closest?.('.layers li')?.dataset.id, label = document.activeElement?.getAttribute?.('aria-label')
    fill(leftBody, list().length ? node : empty(S('الصفحة فارغة', 'The page is empty'), S('أضف أول قسم من المكتبة.', 'Add the first section from the library.')), writes ? button(S('إضافة قسم', 'Add section'), () => { left = 'add'; leftTabs.set('add'); library() }, {ic: 'plus', kind: 'ghost'}) : '')
    if (focused) [...leftBody.querySelectorAll(`li[data-id="${focused}"] button`)].find(b => b.getAttribute('aria-label') === label)?.focus()
  }
  function library() {
    fill(leftBody, ...Object.entries(blockGroups).map(([key, name]) => h('div.group', h('h3', say(name)), h('div.library', ...Object.entries(blocks).filter(([, b]) => b.group === key).map(([type, b]) => h('button', {type: 'button', onclick: () => add(newBlock(type))}, say(b)))))), later(async () => {
      const saved = await items('section')
      return h('div.group', h('h3', S('أقسام محفوظة', 'Saved sections')), saved.length ? h('div.library', ...saved.map(s => h('button', {type: 'button', onclick: () => add({...structuredClone(s.draft.block), id: uid()})}, pick(s.draft.title)))) : h('p.note', S('احفظ أي قسم من لوحة خصائصه لاستخدامه مجددًا.', 'Save any section from its panel to use it again.')))
    }, 1))
  }
  const leftTabs = tabs([['layers', S('الطبقات', 'Layers')], ...(writes ? [['add', S('إضافة', 'Add')]] : [])], left, v => { left = v; v === 'add' ? library() : layers() }, S('اللوحة', 'Panel'))

  // ---- right: inspector
  const rightBody = h('div.side-body')
  function inspect() {
    const b = current()
    if (!b) return fill(rightBody, empty(S('اختر قسمًا', 'Choose a section'), S('اضغط على أي قسم في الصفحة أو في الطبقات لتعديله.', 'Click any section on the page or in the layers to edit it.')))
    const s = blocks[b.type]
    if (!s) return fill(rightBody, empty(S('قسم غير معروف', 'Unknown section')))
    const i = index(), problems = validate(item.kind, draft.doc, item.key).filter(p => p.path.startsWith(`blocks.${i}.`)), guardText = s.guard?.[b.variant], locked = fixedLayout(b)
    const panes = {
      content: () => [guardText && h('p.note', icon('lock'), say(guardText)), s.variants && h('label', S('الشكل', 'Style'), select(S('الشكل', 'Variant'), s.variants.filter(v => !(v.v === 'wing' && item.key !== 'home' && b.variant !== 'wing')).map(v => [v.v, say(v)]), b.variant, v => { change(all => { all[i].variant = v }); inspect() })),
        form(s.fields.filter(f => !f.bind), {read: p => p.reduce((v, k) => v?.[k], b.props), write: (p, v, name) => { change(all => put(all[i].props, p, v), name && b.id + name); if (!name) inspect() }, locales: [lang], variant: b.variant, at: `blocks.${i}.props.`, problems, disabled: !writes})],
      style: () => [locked ? h('p.note', icon('lock'), S('هذا مشهد متحرك له تخطيط ثابت. يمكنك إخفاؤه لكل جهاز.', 'This is a scroll scene with a fixed layout. You can hide it per device.')) : null, h('div.seg', tabs(Object.entries(devices).map(([k, v]) => [k, say(v)]), styleFor, v => { styleFor = v; inspect() }, S('الجهاز', 'Device'))),
        h('div.form', ...Object.entries(styles).filter(([k, x]) => (!locked || k === 'hide') && (x.responsive || styleFor === 'base')).map(([k, x]) => { const v = b.responsive?.[styleFor]?.[k], set = n => { change(all => { all[i].responsive ||= {}; all[i].responsive[styleFor] = {...all[i].responsive[styleFor], [k]: n}; if (!n) delete all[i].responsive[styleFor][k] }); inspect() }
          return x.bool ? h('label.switch', h('input', {type: 'checkbox', checked: Boolean(v), disabled: !writes, onchange: e => set(e.target.checked)}), h('span', say(x))) : h('label', say(x), select(say(x), x.options.map(o => [o.v, say(o)]), v || '', set)) }))],
      motion: () => [h('label', S('الحركة عند الظهور', 'When it appears'), select(S('الحركة', 'Motion'), motions.map(o => [o.v, say(o)]), b.motion?.preset || 'reveal', v => change(all => { all[i].motion = {preset: v} }))), h('p.note', S('تُحترم دائمًا إعدادات تقليل الحركة على جهاز الزائر.', 'A visitor’s reduced-motion setting is always respected.'))],
      data: () => { const bound = s.fields.filter(f => f.bind); return bound.length ? form(bound, {read: p => b.bindings?.[p[0]], write: (p, v) => { change(all => { all[i].bindings = {...all[i].bindings, [p[0]]: v} }); inspect() }, disabled: !writes}) : h('p.note', s.fields.some(f => f.t === 'ref') ? S('يعرض هذا القسم المحتوى المنشور تلقائيًا، أو العناصر التي تختارها في تبويب المحتوى.', 'This section shows published content automatically, or the items chosen in the Content tab.') : S('محتوى هذا القسم مكتوب فيه مباشرة.', 'This section holds its own content.')) },
    }
    fill(rightBody, h('div.inspect-head', h('h2', say(s)), badge(b.id)), tabs([['content', S('المحتوى', 'Content')], ['style', S('التنسيق', 'Style')], ['motion', S('الحركة', 'Motion')], ['data', S('البيانات', 'Data')]], right, v => { right = v; inspect() }, S('الخصائص', 'Properties')), h('div.inspect', ...[panes[right]()].flat()), env.can('design.write') && button(S('حفظ كقسم جاهز', 'Save as reusable section'), () => saveAs('section', b), {kind: 'ghost', ic: 'library'}))
  }
  function saveAs(kind, block) {
    const name = h('input', {required: true, maxLength: 100})
    const box = dialogBox(kind === 'section' ? S('حفظ القسم', 'Save section') : S('حفظ الصفحة كقالب', 'Save page as template'), h('form.form', {onsubmit: async e => { e.preventDefault(); const title = {ar: name.value.trim(), en: name.value.trim()}, key = kind + '-' + Date.now().toString(36); const made = await act(e.submitter, () => env.ops.create_draft(kind, key, kind === 'section' ? {title, block: structuredClone(block)} : {title, blocks: structuredClone(list())}), S('تم الحفظ في المكتبة.', 'Saved to the library.')); if (made) { forget('items:' + kind); box.close() } }}, h('label', S('الاسم', 'Name'), name), h('div.row.end', button(S('حفظ', 'Save'), null, {type: 'submit', kind: 'primary'}))))
    name.focus()
  }
  function settings() {
    const node = h('div')
    const paint = () => fill(node, form(kinds[item.kind].fields, {read: p => p.reduce((v, k) => v?.[k], draft.doc), write: (p, v, name) => { draft.edit(d => put(d, p, v), 'page' + name); if (!name) paint(); else if (item.kind === 'page') fill(seo, seoPreview(draft.doc, 'page')) }, problems: validate(item.kind, draft.doc, item.key), disabled: !writes}), seo)
    const seo = h('div', item.kind === 'page' ? seoPreview(draft.doc, 'page') : '')
    paint(); drawer(S('إعدادات الصفحة', 'Page settings'), node)
  }

  // ---- top bar
  const undo = iconButton(S('تراجع', 'Undo'), 'undo', () => { draft.undo(); }), redo = iconButton(S('إعادة', 'Redo'), 'redo', () => draft.redo()), name = h('h1')
  function bar() { name.textContent = pick(draft.doc.title) || item.key; undo.disabled = !draft.canUndo; redo.disabled = !draft.canRedo; fill(live, item.kind === 'page' ? status(item) : badge(S('قالب', 'Template'))) }
  function keys(e) {
    const mod = e.ctrlKey || e.metaKey
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault?.(); e.shiftKey ? draft.redo() : draft.undo() }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault?.(); draft.redo() }
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault?.(); draft.flush() }
  }
  const onkey = e => { if (!e.target.closest('input,textarea,select,dialog')) keys(e); else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') keys(e) }
  addEventListener('keydown', onkey)
  const deviceTabs = h('div.tabs', {role: 'group', 'aria-label': S('حجم الشاشة', 'Screen size')}, ...Object.keys(sizes).map(k => h('button', {type: 'button', 'aria-label': {desktop: S('مكتب 1440', 'Desktop 1440'), tablet: S('لوحي 768', 'Tablet 768'), mobile: S('هاتف 390', 'Phone 390')}[k], 'aria-pressed': String(k === device), onclick: e => { device = k; deviceTabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === e.currentTarget))); fit() }}, icon(k))))
  const page = h('div.builder', h('div.builder-bar', iconButton(S('رجوع', 'Back'), 'back', () => env.go('#/' + item.kind), {class: 'back'}), h('div.what', name, live, badgeNode), h('div.row', undo, redo, deviceTabs, tabs([['ar', 'ع'], ['en', 'EN']], lang, v => { lang = v; draw(); inspect() }, S('لغة المحتوى', 'Content language'))),
    h('div.row', button(S('الإعدادات', 'Settings'), settings, {kind: 'ghost', ic: 'settings'}), button(S('السجل', 'History'), () => history(draft), {kind: 'ghost', ic: 'history'}), item.kind === 'page' && env.can('design.write') && button(S('حفظ كقالب', 'Save as template'), () => saveAs('template'), {kind: 'ghost', ic: 'template'}), item.kind === 'page' && button(S('معاينة', 'Preview'), () => preview(draft, lang), {kind: 'ghost', ic: 'eye'}), item.kind === 'page' && (writes || mayPublish(item)) && button(mayPublish(item) ? S('نشر', 'Publish') : S('طلب نشر', 'Ask to publish'), () => publish(draft), {kind: 'primary'}))),
    h('aside.side.left', {'aria-label': S('الأقسام', 'Sections')}, leftTabs, leftBody), stage, h('aside.side.right', {'aria-label': S('الخصائص', 'Properties')}, rightBody))
  page.leave = () => { removeEventListener('message', onmessage); removeEventListener('keydown', onkey); watcher.disconnect() }
  bar(); layers(); inspect()
  return page
}
