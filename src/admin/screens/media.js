// Media library: private until something that uses the file is published.
import {env, forget, items, media} from '../lib/env.js'
import {thumb, uploadButton} from '../lib/fields.js'
import {S, bytes, pick, when} from '../lib/text.js'
import {fill, act, badge, button, confirmBox, drawer, empty, h, heading, iconButton, later, search, table, tabs, toast} from '../lib/ui.js'
import {open} from './content.js'

const kindName = k => ({image: S('صورة', 'Image'), video: S('فيديو', 'Video'), audio: S('صوت', 'Audio'), model: S('نموذج ثلاثي الأبعاد', '3D model')})[k]
export function mediaScreen() {
  let words = '', kind = 'all', look = 'grid'
  const body = h('div')
  const load = () => fill(body, later(async () => {
    const [all, usage] = await Promise.all([kind === 'archived' ? env.ops.list_media_archive().then(l => l.map(m => ({...m, url: ''}))) : media(), env.ops.media_usage()]), used = new Map()
    for (const u of usage) used.set(u.media_id, new Set([...(used.get(u.media_id) || []), u.item_id]))
    const list = all.filter(m => (kind === 'all' || kind === 'archived' || m.kind === kind) && (m.title + m.path + m.alt_ar + m.alt_en).toLowerCase().includes(words.toLowerCase()))
    if (!list.length) return empty(S('لا توجد ملفات', 'No files'))
    const show = m => details(m, used.get(m.id) || new Set(), () => { forget('media'); load() }), place = m => m.source === 'static' ? badge(S('جزء من الموقع', 'Built in')) : m.public_path ? badge(S('عام', 'Public'), 'live') : badge(S('خاص', 'Private'), 'draft')
    return look === 'grid' ? h('div.media-grid', ...list.map(m => h('button.media-card', {type: 'button', onclick: () => show(m)}, thumb(m), h('span', m.title || m.path), h('small', [kindName(m.kind), bytes(m.bytes)].filter(Boolean).join(' · ')))))
      : table([[S('الملف', 'File'), m => h('button.link', {type: 'button', onclick: () => show(m)}, m.title || m.path), 'main'], [S('النوع', 'Type'), m => kindName(m.kind)], [S('الحجم', 'Size'), m => bytes(m.bytes) || '—'], [S('الوصول', 'Access'), place], [S('الاستخدام', 'Used in'), m => String(used.get(m.id)?.size || 0)], [S('أضيف', 'Added'), m => h('small', when(m.created_at))]], list, {onrow: show, label: S('الوسائط', 'Media')})
  }))
  load()
  return h('div', heading(S('مكتبة الوسائط', 'Media library'), {text: S('صور وفيديو وصوت ونماذج GLB حتى 50 ميجابايت. تبقى الملفات خاصة حتى تُنشر مع محتوى يستخدمها.', 'Images, video, audio and GLB models up to 50 MB. Files stay private until content that uses them is published.'), actions: [env.can('media.write') && uploadButton(() => { forget('media'); load() })]}),
    h('div.toolbar', tabs([['all', S('الكل', 'All')], ['image', S('صور', 'Images')], ['video', S('فيديو', 'Video')], ['audio', S('صوت', 'Audio')], ['model', '3D'], ['archived', S('الأرشيف', 'Archive')]], kind, v => { kind = v; load() }, S('النوع', 'Type')), search(S('بحث', 'Search'), v => { words = v; load() }), tabs([['grid', S('شبكة', 'Grid')], ['list', S('قائمة', 'List')]], look, v => { look = v; load() }, S('العرض', 'View'))), body)
}
function details(m, used, done) {
  const edit = env.can('media.write'), f = Object.fromEntries(['title', 'alt_ar', 'alt_en'].map(k => [k, h('input', {value: m[k] || '', disabled: !edit, maxLength: k === 'title' ? 160 : 300, dir: k === 'alt_en' ? 'ltr' : k === 'alt_ar' ? 'rtl' : 'auto'})]))
  const box = drawer(m.title || m.path, [
    h('div.media-view', m.kind === 'image' && m.url ? h('img', {src: m.url, alt: m.alt_ar || ''}) : m.kind === 'video' && m.url ? h('video', {src: m.url, controls: true, preload: 'metadata'}) : m.kind === 'audio' && m.url ? h('audio', {src: m.url, controls: true}) : thumb(m)),
    h('dl.facts', ...[[S('النوع', 'Type'), m.mime], [S('الحجم', 'Size'), bytes(m.bytes)], [S('الأبعاد', 'Dimensions'), m.width ? `${m.width} × ${m.height}` : ''], [S('أضيف', 'Added'), when(m.created_at)]].filter(([, v]) => v).flatMap(([k, v]) => [h('dt', k), h('dd', v)])),
    h('div.form', h('label', S('الاسم', 'Name'), f.title), h('label', S('النص البديل بالعربية', 'Arabic alt text'), f.alt_ar), h('label', S('النص البديل بالإنجليزية', 'English alt text'), f.alt_en)),
    h('h3', S('مستخدم في', 'Used in')), used.size ? later(async () => { const all = (await Promise.all(['page', 'project', 'service', 'article', 'client', 'testimonial', 'member', 'template', 'section', 'global'].map(k => items(k).catch(() => [])))).flat().filter(x => used.has(x.id)); return h('ul.lines', ...all.map(x => h('li', x.kind === 'global' ? h('a', {href: '#/' + x.key}, pick(x.draft.title)) : h('button.link', {type: 'button', onclick: () => { box.close(); open(x) }}, pick(x.draft.title))))) }, 1) : h('p.note', S('غير مستخدم.', 'Not used.')),
    h('div.row', edit && button(S('حفظ', 'Save'), e => act(e.currentTarget, async () => { await env.ops.update_media({...m, title: f.title.value, alt_ar: f.alt_ar.value, alt_en: f.alt_en.value}); box.close(); done() }, S('تم الحفظ. يظهر النص البديل عند النشر التالي.', 'Saved. New alt text appears with the next publish.')), {kind: 'primary'}),
      m.url && (m.source === 'static' || m.public_path) && button(S('نسخ الرابط', 'Copy URL'), async () => { await navigator.clipboard.writeText(new URL(m.url, location.href).href); toast(S('تم نسخ الرابط.', 'URL copied.'), 'good') }, {kind: 'ghost', ic: 'link'}),
      m.source === 'storage' && !m.verified_at && !m.archived_at && edit && button(S('فحص الملف', 'Check file'), async e => { if (await act(e.currentTarget, () => env.ops.check_media(m.id), S('الملف سليم.', 'The file is fine.'))) { box.close(); done() } }, {kind: 'ghost'}),
      m.source === 'storage' && env.can('media.delete') && button(m.archived_at ? S('إعادة', 'Bring back') : S('أرشفة', 'Archive'), async () => {
        if (!m.archived_at && !await confirmBox(S('أرشفة الملف؟', 'Archive this file?'), S('يختفي من المكتبة ويتوقف رابطه العام. لا يمكن أرشفة ملف مستخدم.', 'It leaves the library and its public URL stops working. Files in use cannot be archived.'), {yes: S('أرشفة', 'Archive'), danger: true})) return
        if (await act(null, () => env.ops.archive_media(m, !m.archived_at).then(() => true), S('تم.', 'Done.'))) { box.close(); done() }
      }, {kind: m.archived_at ? 'ghost' : 'danger', disabled: !m.archived_at && used.size > 0})), used.size > 0 && m.source === 'storage' && h('p.note', S('أزل الملف من المحتوى قبل أرشفته.', 'Remove the file from content before archiving it.'))])
}
export {iconButton}
