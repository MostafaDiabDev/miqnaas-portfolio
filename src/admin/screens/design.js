// Theme, header and footer: a form beside the live site, versioned and published like content.
import {globals, validate} from '../../studio/schema.js'
import {openDraft, stateBadge} from '../lib/draft.js'
import {env} from '../lib/env.js'
import {form, put} from '../lib/fields.js'
import {history, mayPublish, mayWrite, publish, status} from '../lib/publish.js'
import {S, say} from '../lib/text.js'
import {fill, button, h, heading, icon, iconButton, tabs, toast} from '../lib/ui.js'
import {guard} from './content.js'

const channel = c => { const v = parseInt(c, 16) / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }
const light = hex => .2126 * channel(hex.slice(1, 3)) + .7152 * channel(hex.slice(3, 5)) + .0722 * channel(hex.slice(5, 7))
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + .05) / (y + .05) }

export async function designScreen(key) {
  const item = await env.ops.get_global(key), spec = globals[key], writes = mayWrite(item), badgeNode = stateBadge(), live = h('span'), body = h('div'), notes = h('div')
  const names = [...new Set(spec.fields.map(f => f.tab || 'main'))]
  let tab = names[0], device = 'desktop', lang = 'ar', data = null, ready = false
  const draft = openDraft(env.ops, item, {editable: writes, onstate: s => { badgeNode.set(s); head() }, onchange: whole => { if (whole) paint(); head(); draw(); warn() }})
  draft.onpublish = () => head()
  guard(draft)
  const undo = iconButton(S('تراجع', 'Undo'), 'undo', () => draft.undo()), redo = iconButton(S('إعادة', 'Redo'), 'redo', () => draft.redo())
  const head = () => { fill(live, status(item)); undo.disabled = !draft.canUndo; redo.disabled = !draft.canRedo }
  function paint() { fill(body, form(spec.fields.filter(f => (f.tab || 'main') === tab), {read: p => p.reduce((v, k) => v?.[k], draft.doc), write: (p, v, name) => { draft.edit(d => put(d, p, v), name); if (!name) paint() }, problems: validate('global', draft.doc, key), disabled: !writes})) }
  function warn() {
    if (key !== 'theme') return
    const d = draft.doc, pairs = [[S('النص على الخلفية الفاتحة', 'Text on the light background'), d.ink, d.paper], [S('النص على الخلفية الثانوية', 'Text on the second background'), d.ink, d.stone], [S('الأساسي على الخلفية الفاتحة', 'Primary on light'), d.rust, d.paper], [S('الأساسي على الخلفية الداكنة', 'Primary on dark'), d.ember, d.night], [S('نص الأزرار', 'Button text'), '#000000', d.ember]]
    const low = pairs.filter(([, a, b]) => /^#[0-9a-f]{6}$/i.test(a) && /^#[0-9a-f]{6}$/i.test(b) && contrast(a, b) < 4.5)
    fill(notes, ...low.map(([name, a, b]) => h('p.note.warn', S(`تباين ضعيف: ${name} (${contrast(a, b).toFixed(1)}:1، والمطلوب 4.5:1).`, `Low contrast: ${name} (${contrast(a, b).toFixed(1)}:1, 4.5:1 is needed).`))))
  }
  const frame = h('iframe', {title: S('معاينة الموقع', 'Site preview'), src: 'preview.html?edit=1'}), stage = h('div.stage', frame)
  const send = m => frame.contentWindow?.postMessage({studio: 1, ...m}, location.origin)
  let queued = 0
  const draw = () => { if (!ready || !data) return; cancelAnimationFrame(queued); queued = requestAnimationFrame(() => send({type: 'render', site: {...data.site, [key]: draft.doc}, blobs: data.blobs, blocks: data.site.items.page.find(p => p.key === 'home').blocks, lang, home: true, picked: null, writes: false})) }
  const fit = () => { const width = device === 'desktop' ? 1280 : 390, scale = Math.min(1, (stage.clientWidth - 24) / width); frame.style.width = width + 'px'; frame.style.height = (stage.clientHeight - 24) / scale + 'px'; frame.style.transform = `scale(${scale})`; frame.style.marginInline = `${-(width - width * scale) / 2}px` }
  const onmessage = e => { if (e.source === frame.contentWindow && e.origin === location.origin && e.data?.type === 'ready') { ready = true; draw() } }
  addEventListener('message', onmessage)
  const watcher = new ResizeObserver(fit); watcher.observe(stage)
  env.ops.get_preview().then(d => { data = d; draw() }, () => toast(S('تعذّر تحميل المعاينة.', 'The preview could not be loaded.'), 'bad'))
  const tabNames = {main: S('العام', 'General'), colours: S('الألوان', 'Colours'), type: S('الخطوط', 'Type'), layout: S('التخطيط', 'Layout')}
  const node = h('div', heading(say(spec), {actions: [badgeNode, live, undo, redo, button(S('السجل', 'History'), () => history(draft), {kind: 'ghost', ic: 'history'}), (writes || mayPublish(item)) && button(S('نشر', 'Publish'), () => publish(draft), {kind: 'primary'})]}),
    !writes && h('p.note', icon('lock'), S('للقراءة فقط حسب دورك.', 'Read only for your role.')),
    h('div.split', h('div', names.length > 1 && tabs(names.map(n => [n, tabNames[n]]), tab, v => { tab = v; paint() }, S('الأقسام', 'Sections')), notes, body), h('div.split-view', h('div.toolbar', tabs([['desktop', S('مكتب', 'Desktop')], ['mobile', S('هاتف', 'Phone')]], device, v => { device = v; fit() }, S('الحجم', 'Size')), tabs([['ar', 'ع'], ['en', 'EN']], lang, v => { lang = v; draw() }, S('اللغة', 'Language'))), stage)))
  node.leave = () => { removeEventListener('message', onmessage); watcher.disconnect() }
  paint(); head(); warn()
  return node
}
