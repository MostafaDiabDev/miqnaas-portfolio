// Forms made from the content schemas. Used by every editor, the builder's inspector and the theme.
import {safeLink, slugify} from '../../studio/schema.js'
import {env, items, media} from './env.js'
import {S, check, pick, say} from './text.js'
import {fill, act, button, dialogBox, empty, h, icon, iconButton, later, moved, search, select, sortable} from './ui.js'

const at = (doc, path) => path.reduce((v, k) => v?.[k], doc)
export function put(doc, path, value) {
  let v = doc
  path.slice(0, -1).forEach((k, i) => { v[k] ??= typeof path[i + 1] === 'number' ? [] : {}; v = v[k] })
  v[path.at(-1)] = value
}
const langs = {ar: ['العربية', 'Arabic'], en: ['الإنجليزية', 'English']}

/**
 * read(path) and write(path, value, name) reach the document.
 * locales: which languages to show; problems: from validate(); variant: for block fields.
 */
export function form(fields, {read, write, locales = ['ar', 'en'], problems = [], variant, base = [], at: where = '', disabled = false}) {
  const find = path => problems.filter(p => p.path === where + path.join('.') || p.path === path.join('.'))
  const wrap = (f, path, input, extra) => {
    const bad = find(path)
    return h('div.field', {data: {path: path.join('.')}, class: bad.length ? 'bad' : ''}, h('label', h('span.field-label', say(f), f.required ? h('i', ' *') : null), input), f.hint && h('small', say(f.hint)), extra, ...bad.map(p => h('small.error', check(p))))
  }
  const draw = (f, path) => {
    const value = read(path), set = (v, name = path.join('.')) => write(path, v, name)
    if (f.when && !f.when(read([]))) return null
    if (f.variants && !f.variants.includes(variant)) return null
    if (f.t === 'group') return h('fieldset', h('legend', say(f)), ...f.of.map(x => draw(x, [...path, x.k])))
    if (f.t === 'bool') return h('label.switch', h('input', {type: 'checkbox', checked: Boolean(value), disabled, onchange: e => set(e.target.checked, '')}), h('span', say(f)))
    if (f.t === 'list') return listField(f, path, value || [], set)
    if (f.t === 'media') return wrap(f, path, null, mediaField(f, value, set, disabled))
    if (f.t === 'ref') return wrap(f, path, null, refField(f, value, set, disabled))
    if (f.l) return h('div.pair', {class: locales.length > 1 ? 'two' : ''}, ...locales.map(l => {
      const p = [...path, l], one = {...f, ar: `${f.ar}${locales.length > 1 ? ' — ' + langs[l][0] : ''}`, en: `${f.en}${locales.length > 1 ? ' — ' + langs[l][1] : ''}`, required: f.required && l === 'ar'}
      return wrap(one, p, text(f, p, read(p) ?? '', v => write(p, v, p.join('.')), l))
    }))
    return wrap(f, path, text(f, path, value, set))
  }
  function text(f, path, value, set, lang) {
    const common = {disabled, value: value ?? '', maxLength: f.max, dir: lang ? (lang === 'ar' ? 'rtl' : 'ltr') : 'auto', lang, oninput: e => set(e.target.value)}
    if (f.t === 'area' || f.t === 'rich') return h('textarea', {...common, rows: f.t === 'rich' ? 12 : 3})
    if (f.t === 'number') return h('input', {type: 'number', disabled, value: value ?? '', min: f.min, max: f.max, dir: 'ltr', oninput: e => set(e.target.value === '' ? undefined : Number(e.target.value))})
    if (f.t === 'color') return h('span.colour', h('input', {type: 'color', disabled, value: /^#[0-9a-f]{6}$/i.test(value || '') ? value : '#000000', oninput: e => { set(e.target.value); e.target.nextSibling.value = e.target.value }}), h('input', {disabled, value: value ?? '', dir: 'ltr', maxLength: 7, 'aria-label': say(f), oninput: e => { set(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) e.target.previousSibling.value = e.target.value }}))
    if (f.t === 'select') return select(say(f), f.options.map(o => [o.v, say(o)]), value, v => set(v, ''))
    if (f.t === 'link') return linkField(value || '', set, disabled)
    if (f.t === 'slug') return h('span.slug', h('input', {...common, onblur: e => { const v = slugify(e.target.value); if (v !== e.target.value) { e.target.value = v; set(v) } }}), iconButton(S('إنشاء من العنوان', 'Make from the title'), 'undo', e => { const v = slugify(read(['title', lang])); e.currentTarget.previousSibling.value = v; set(v, '') }, {disabled}))
    return h('input', common)
  }
  function listField(f, path, list, set) {
    const node = h('ul.list')
    list.forEach((item, i) => node.append(h('li', {draggable: !disabled}, h('div.list-bar', h('span.grip', icon('drag')), h('b', summary(f, item) || `${i + 1}`), iconButton(S('أعلى', 'Up'), 'up', () => set(moved(list, i, i - 1), ''), {disabled: disabled || i === 0}), iconButton(S('أسفل', 'Down'), 'down', () => set(moved(list, i, i + 1), ''), {disabled: disabled || i === list.length - 1}), iconButton(S('حذف', 'Remove'), 'trash', () => set(list.filter((_, j) => j !== i), ''), {disabled: disabled || list.length <= (f.min || 0)})), h('div.list-body', ...f.of.map(x => draw(x, [...path, i, x.k]))))))
    if (!disabled) sortable(node, (from, to) => set(moved(list, from, to), ''))
    const blank = Object.fromEntries(f.of.map(x => [x.k, x.l ? {ar: '', en: ''} : x.t === 'list' ? [] : x.t === 'number' ? 50 : x.t === 'color' ? '#808080' : ['media', 'ref'].includes(x.t) ? null : '']))
    return h('fieldset.list-field', h('legend', say(f)), f.note && h('small', say(f.note)), ...find(path).map(p => h('small.error', check(p))), node, button(S('إضافة', 'Add'), () => set([...list, blank], ''), {ic: 'plus', kind: 'ghost', disabled: disabled || list.length >= (f.max || 60)}))
  }
  const summary = (f, item) => { const first = f.of.find(x => x.l || x.t === 'text'); return first ? (first.l ? pick(item?.[first.k]) : item?.[first.k] || '').slice(0, 60) : '' }
  return h('div.form', ...fields.map(f => draw(f, [...base, f.k])))
}

function linkField(value, set, disabled) {
  const kinds = [['', S('بدون رابط', 'No link')], ['brief', S('فتح نموذج المشروع', 'Open the project brief')], ['#', S('قسم في الصفحة الرئيسية', 'Section of the homepage')], ['page:', S('صفحة في الموقع', 'Page of the site')], ['url', S('رابط خارجي أو بريد أو هاتف', 'Web address, email or phone')]]
  const kindOf = v => v === '' || v === 'brief' ? v : v[0] === '#' ? '#' : v.startsWith('page:') ? 'page:' : 'url'
  const box = h('span.link-field'), warn = h('small.error', {hidden: true}, S('استخدم https:// أو mailto: أو tel:', 'Use https://, mailto: or tel:'))
  // Changing the type must not redraw the form, or the box for the address would vanish.
  const paint = kind => {
    const input = kind === '#' ? h('input', {disabled, dir: 'ltr', value: value.startsWith('#') ? value : '#', 'aria-label': S('معرّف القسم', 'Section id'), placeholder: '#work', oninput: e => set(e.target.value)})
      : kind === 'page:' ? later(async () => select(S('الصفحة', 'Page'), [['page:', '—'], ...(await items('page')).map(p => ['page:' + p.key, pick(p.draft.title)])], value, v => set(v, '')), 1)
      : kind === 'url' ? h('input', {disabled, dir: 'ltr', value: kindOf(value) === 'url' ? value : '', 'aria-label': S('العنوان', 'Address'), placeholder: 'https://', oninput: e => { warn.hidden = safeLink(e.target.value); set(e.target.value) }}) : null
    fill(box, select(S('نوع الرابط', 'Link type'), kinds, kind, next => { value = next === 'url' || next === '#' || next === 'page:' ? '' : next; set(next === 'brief' ? 'brief' : ''); paint(next) }), ...(input ? [input, warn] : []))
  }
  paint(kindOf(value))
  return box
}

export function mediaField(f, id, set, disabled) {
  const box = h('div.media-field')
  const paint = async () => {
    const m = id && (await media().catch(() => [])).find(x => x.id === id)
    fill(box, h('span.thumb', m ? thumb(m) : icon('media')), h('div', m ? h('b', m.title || m.path) : h('span', id ? S('ملف غير موجود', 'Missing file') : S('لا يوجد ملف', 'No file')), h('div.row', button(id ? S('تغيير', 'Change') : S('اختيار', 'Choose'), async () => { const next = await chooseMedia(f.kind); if (next) { id = next; set(next, ''); paint() } }, {kind: 'ghost', disabled}), id && button(S('إزالة', 'Remove'), () => { id = null; set(null, ''); paint() }, {kind: 'ghost', disabled}))))
  }
  paint()
  return box
}
export const thumb = m => m.kind === 'image' && m.url ? h('img', {src: m.url, alt: m.alt_ar || '', loading: 'lazy'}) : h('span.kind', {video: 'VIDEO', audio: 'AUDIO', model: '3D'}[m.kind] || 'FILE')
/** Opens the library; resolves with an id, or null. */
export const chooseMedia = kind => new Promise(done => {
  let chosen = null, words = ''
  const grid = h('div.media-grid.small'), box = dialogBox(S('مكتبة الوسائط', 'Media library'), [h('div.toolbar', search(S('بحث', 'Search'), v => { words = v.toLowerCase(); grid.reload() }), env.can('media.write') && uploadButton(id => { chosen = id; box.close() }, kind)), grid], {wide: true, onclose: () => done(chosen)})
  grid.reload = () => fill(grid, later(async () => {
    const list = (await media()).filter(m => (!kind || m.kind === kind) && (m.title + m.path + m.alt_ar + m.alt_en).toLowerCase().includes(words))
    return list.length ? list.map(m => h('button.media-card', {type: 'button', onclick: () => { chosen = m.id; box.close() }}, thumb(m), h('span', m.title || m.path))) : empty(S('لا توجد ملفات', 'No files'))
  }))
  grid.reload()
})
export function uploadButton(done, kind) {
  const accept = {image: 'image/*', video: 'video/mp4,video/webm', audio: '.mp3,.m4a,.ogg,.wav', model: '.glb'}[kind], input = h('input', {type: 'file', hidden: true, accept: accept || '.jpg,.jpeg,.png,.webp,.avif,.gif,.mp4,.webm,.mp3,.m4a,.ogg,.wav,.glb', multiple: !kind, onchange: async () => {
    const list = [...input.files]; input.value = ''
    let id
    for (const file of list) id = await act(go, async () => { const {forget} = await import('./env.js'), name = go.querySelector('span'), label = name.textContent; try { return await env.ops.add_media(file, await size(file), p => { name.textContent = p < 1 ? `${Math.round(p * 100)}%` : S('جارٍ الفحص…', 'Checking…') }) } finally { name.textContent = label; forget('media') } }, S('تم رفع ' + file.name, file.name + ' uploaded')) || id
    if (id) done(id)
  }}), go = button(S('رفع ملف', 'Upload'), () => input.click(), {ic: 'plus', kind: 'primary'})
  return h('span', go, input)
}
const size = file => file.type.startsWith('image/') ? createImageBitmap(file).then(b => { const s = {width: b.width, height: b.height}; b.close(); return s }, () => ({})) : Promise.resolve({})

function refField(f, value, set, disabled) {
  const box = h('div')
  const paint = () => fill(box, later(async () => {
    const label = x => pick(x.draft.title) + (x.published_version ? '' : S(' (غير منشور)', ' (not published)'))
    const all = await items(f.kind), name = id => { const x = all.find(y => y.id === id); return x ? pick(x.draft.title) : S('محذوف أو مؤرشف', 'Removed or archived') }
    if (!f.many) return select(say(f), [['', '—'], ...all.map(x => [x.id, label(x)])], value || '', v => set(v || null, ''))
    const list = value || [], rest = all.filter(x => !list.includes(x.id)), change = next => { value = next; set(next, ''); paint() }
    return [h('ul.chips', ...list.map((id, i) => h('li', name(id), iconButton(S('أعلى', 'Earlier'), 'up', () => change(moved(list, i, i - 1)), {disabled: disabled || !i}), iconButton(S('إزالة', 'Remove'), 'close', () => change(list.filter(x => x !== id)), {disabled})))), rest.length ? select(S('إضافة', 'Add'), [['', S('إضافة…', 'Add…')], ...rest.map(x => [x.id, label(x)])], '', v => v && change([...list, v])) : null]
  }, 1))
  paint()
  return box
}
