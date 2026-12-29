// Settings that apply at once (form, motion, sound), and the system screens.
import {globals, kinds, seoGaps} from '../../studio/schema.js'
import {readForm, readMotion} from '../../studio/config.js'
import {trackUrl} from '../../settings.js'
import {studio} from '../../sound.js'
import {onServer} from '../../config.js'
import {env, items, media, team} from '../lib/env.js'
import {form, put} from '../lib/fields.js'
import {compare} from '../lib/publish.js'
import {S, pick, problem, say, setTheme, theme, when} from '../lib/text.js'
import {fill, act, badge, button, confirmBox, dialogBox, empty, h, heading, icon, later, pager, select, table, toast} from '../lib/ui.js'
import {open} from './content.js'
import {sentence, verbList} from './overview.js'

const f = (k, t, ar, en, more = {}) => ({k, t, ar, en, ...more}), opt = (v, ar, en) => ({v, ar, en})
/** A form over site_settings with one save button. Unsaved work asks before leaving; a newer save by someone else is never overwritten. */
export async function settingsForm(title, text, fields, {read, write, extra, leave, load = env.ops.get_settings, store = env.ops.update_settings, done = S('تم الحفظ. يظهر التغيير للزوار عند فتح الموقع.', 'Saved. Visitors see it when they open the site.')}) {
  let row = await load(), doc = read(row), clean = JSON.stringify(doc)
  const writes = env.can('settings.write'), body = h('div.panel'), note = h('span.save-state', {role: 'status'}), dirty = () => JSON.stringify(doc) !== clean
  const save = button(S('حفظ', 'Save'), () => act(save, async () => {
    try { row.version = await store(write(doc), row.version) } catch (e) { return outdated(e) }
    clean = JSON.stringify(doc); state(); top?.show(doc); toast(done, 'good'); extra?.saved?.()
  }), {kind: 'primary', disabled: !writes})
  const outdated = async e => {
    if (e.code !== 'conflict') throw e
    if (!await confirmBox(S('غيّر شخص آخر الإعدادات', 'Someone else changed the settings'), S('هل تريد تحميل أحدث الإعدادات؟ ستفقد تعديلاتك في هذه الصفحة.', 'Load the latest settings? Your changes on this page will be lost.'), {yes: S('تحميل الأحدث', 'Load latest'), no: S('إبقاء تعديلاتي هنا', 'Keep my changes here')})) return
    body.inert = true      // an edit made while loading would be lost
    try { row = await load(); doc = read(row); clean = JSON.stringify(doc); paint() } finally { body.inert = false }
  }
  /** Saves one change at once. Other edits on the screen stay as they are, unsaved. */
  const apply = async change => {
    const next = change(JSON.parse(clean))
    try { row.version = await store(write(next), row.version) } catch (e) { return outdated(e) }
    clean = JSON.stringify(next); doc = change(structuredClone(doc)); paint(); toast(done, 'good')
  }
  const state = () => { note.textContent = dirty() ? S('تعديلات غير محفوظة', 'Unsaved changes') : S('محفوظ', 'Saved'); note.dataset.state = dirty() ? 'waiting' : 'saved' }
  const paint = () => { fill(body, form(fields, {read: p => p.reduce((v, k) => v?.[k], doc), write: (p, v, name) => { doc = structuredClone(doc); put(doc, p, v); state(); extra?.change?.(doc); if (!name) paint() }, disabled: !writes})); state(); top?.show(JSON.parse(clean)) }
  const top = extra?.top?.({apply, writes})
  paint()
  const warn = e => { if (dirty()) e.preventDefault() }
  addEventListener('beforeunload', warn)
  env.leave = async () => { const ok = !dirty() || await confirmBox(S('لم تُحفظ التعديلات', 'Changes are not saved'), '', {yes: S('المغادرة دون حفظ', 'Leave without saving'), no: S('البقاء', 'Stay'), danger: true}); if (ok) { removeEventListener('beforeunload', warn); env.leave = null; leave?.() } return ok }
  return h('div', heading(title, {text, actions: [note, save]}), top?.node, body, extra?.node?.({get doc() { return doc }, set: (k, v) => { doc = {...doc, [k]: v}; state(); extra.change?.(doc) }, writes}))
}
const pair = (k, ar, en) => f(k, 'list', ar, en, {min: 1, max: 12, of: [f('text', 'text', 'النص', 'Text', {l: true, max: 100})]})
export const formScreen = () => settingsForm(S('نموذج المشروع', 'Project brief form'), S('الاسم والبريد مطلوبان دائمًا. تُحفظ الطلبات في قاعدة بيانات مقناص مباشرة.', 'Name and email are always required. Briefs are saved straight to the Miqnaas database.'), [
  pair('goals', 'الأهداف', 'Goals'), pair('scopes', 'الاحتياجات', 'Scope choices'), pair('timelines', 'مواعيد الإطلاق', 'Timelines'), pair('budgets', 'نطاقات الميزانية', 'Budget ranges'),
  ...[['company', 'حقل الشركة', 'Company field'], ['message', 'حقل التفاصيل', 'Details field']].map(([k, ar, en]) => f(k, 'select', ar, en, {options: [opt('optional', 'اختياري', 'Optional'), opt('required', 'مطلوب', 'Required'), opt('hidden', 'مخفي', 'Hidden')]})),
  f('doneTitle', 'text', 'عنوان رسالة التأكيد', 'Confirmation title', {l: true, max: 120}), f('doneText', 'area', 'نص رسالة التأكيد', 'Confirmation text', {l: true, max: 300}),
], {read: r => { const c = readForm(r.form, r.budgets); return {...c, ...Object.fromEntries(['goals', 'scopes', 'timelines', 'budgets'].map(k => [k, c[k].map(text => ({text}))]))} }, write: d => ({form: {...d, ...Object.fromEntries(['goals', 'scopes', 'timelines', 'budgets'].map(k => [k, d[k].map(x => x.text).filter(x => x.ar.trim())]))}})})

export function motionScreen() {
  let player = null, timer = 0
  const chosen = d => ({theme: d.sound_theme, volume: d.sound_volume, track: trackUrl(d.sound_track)})
  const quiet = () => { clearInterval(timer); player?.stop() }
  return settingsForm(S('الحركة والصوت', 'Motion and sound'), S('إعداد تقليل الحركة على جهاز الزائر له الأولوية دائمًا.', 'A visitor’s own reduced-motion setting always comes first.'), [
    f('motion', 'group', 'الحركة والمشاهد', 'Motion and 3D', {of: globals.motion.fields.filter(x => x.k !== 'opening')}),
    f('sound_enabled', 'bool', 'إظهار زر الصوت (الصوت مغلق حتى يشغّله الزائر)', 'Show the sound button (sound stays off until the visitor turns it on)'),
    f('sound_theme', 'select', 'الطابع الصوتي', 'Sound style', {options: [opt('titanium', 'تيتانيوم: معدني صافٍ', 'Titanium: clear metal'), opt('ember', 'جمر: دافئ ومنخفض', 'Ember: warm and low'), opt('air', 'هواء: خفيف ومفتوح', 'Air: light and open')]}), f('sound_volume', 'number', 'مستوى الصوت (0 إلى 100)', 'Volume (0 to 100)', {min: 0, max: 100}),
  ], {
    read: r => ({motion: readMotion(r.motion), sound_enabled: r.sound_enabled, sound_theme: r.sound_theme, sound_volume: r.sound_volume, sound_track: r.sound_track}),
    write: d => ({motion: readMotion(d.motion), sound_enabled: d.sound_enabled, sound_theme: d.sound_theme, sound_volume: Math.min(100, Math.max(0, Math.round(d.sound_volume) || 0)), sound_track: d.sound_track || null}),
    leave: () => { quiet(); player?.close() },
    extra: {change: d => player?.set(chosen(d)), top: ({apply, writes}) => {
      const text = h('p.note', {role: 'status'}), word = h('span'), toggle = h('button.toggle', {type: 'button', role: 'switch', 'aria-label': S('الافتتاحية المتحركة', 'Opening animation'), disabled: !writes, onclick: () => act(toggle, () => apply(d => { d.motion.opening = !on; return d }))}, h('i'), word)
      let on = true
      return {
        node: h('section.card', h('div.opening-switch', h('div', h('h2', S('الافتتاحية المتحركة', 'Opening animation')), text), h('div.row', h('a.btn.ghost', {href: '../?opening', target: '_blank', rel: 'noopener'}, S('مشاهدة الافتتاحية', 'Watch the opening')), toggle))),
        show: d => {
          on = d.motion.opening; toggle.setAttribute('aria-checked', String(on)); word.textContent = on ? S('مفعّلة', 'On') : S('متوقفة', 'Off')
          text.textContent = !on ? S('متوقفة. يفتح الموقع مباشرة.', 'Off. The site opens straight away.') : d.motion.enabled ? S('تظهر للزائر مرة واحدة في كل زيارة.', 'Visitors see it once per visit.') : S('لا تظهر الآن لأن حركة التمرير متوقفة بالأسفل.', 'Not shown right now, because scroll animation is off below.')
        },
      }
    }, node: ctx => {
      const name = h('p.note'), paint = () => { name.textContent = ctx.doc.sound_track ? S('الموسيقى الحالية: ', 'Current track: ') + ctx.doc.sound_track.replace(/^\d+-/, '') : S('لا توجد موسيقى خاصة، يُستخدم الطابع المختار.', 'No track of your own, so the chosen style plays.'); off.hidden = !ctx.doc.sound_track }
      const types = {mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav'}
      const input = h('input', {type: 'file', hidden: true, accept: '.mp3,.m4a,.ogg,.wav', onchange: async () => {
        const file = input.files[0]; input.value = ''
        if (!file) return
        const extension = file.name.split('.').pop().toLowerCase()
        if (!types[extension] || file.size > 10485760) return toast(S('استخدم MP3 أو M4A أو OGG أو WAV بحد أقصى 10 ميجابايت.', 'Use MP3, M4A, OGG or WAV up to 10 MB.'), 'bad')
        const path = `${Date.now()}-${file.name.slice(0, -extension.length - 1).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'music'}.${extension}`
        const {error} = await env.db.storage.from('site-audio').upload(path, file, {contentType: types[extension], cacheControl: '31536000'})
        if (error) return toast(S('تعذّر رفع الملف.', 'The file could not be uploaded.'), 'bad')
        ctx.set('sound_track', path); paint(); toast(S('تم الرفع. اضغط حفظ لتطبيقه.', 'Uploaded. Save to use it.'), 'good')
      }})
      const off = button(S('إزالة الموسيقى', 'Remove track'), () => { ctx.set('sound_track', null); paint() }, {kind: 'ghost'})
      const play = button(S('استماع للمعاينة', 'Listen'), () => {
        if (play.getAttribute('aria-pressed') === 'true') { quiet(); play.setAttribute('aria-pressed', 'false'); return }
        player ||= studio(chosen(ctx.doc)); player.set(chosen(ctx.doc)); player.start(); play.setAttribute('aria-pressed', 'true')
        const tour = ['feather', 'feather', 'scene', 'step', 'flood', 'finale']; let i = 0
        timer = setInterval(() => player.cue(tour[i++ % tour.length]), 1700)
      }, {'aria-pressed': 'false', kind: 'ghost'})
      paint()
      return h('section.card.after', h('h2', S('موسيقى خاصة بك', 'Your own music')), h('p.note', S('تحل محل الخلفية الصوتية وتبقى مؤثرات المشاهد. ارفع فقط ما تملك حق استخدامه.', 'Replaces the background sound; scene effects stay. Only upload music you have the right to use.')), name, h('div.row', ctx.writes && button(S('اختيار ملف', 'Choose file'), () => input.click(), {kind: 'ghost'}), input, ctx.writes && off, play))
    }},
  })
}

export function seoScreen() {
  let only = ''
  const body = h('div'), names = {'title.ar': S('عنوان عربي', 'Arabic title'), 'title.en': S('عنوان إنجليزي', 'English title'), 'description.ar': S('وصف عربي', 'Arabic description'), 'description.en': S('وصف إنجليزي', 'English description'), image: S('صورة مشاركة', 'Sharing image')}
  const load = () => fill(body, later(async () => {
    const [files, ...lists] = await Promise.all([media(), ...['page', 'project', 'service', 'article'].map(items)]), alt = new Map(files.map(m => [m.id, m])), all = lists.flat()
    const rows = all.map(x => ({id: x.id, x, gaps: seoGaps(x.draft), image: alt.get(x.draft.seo?.image || x.draft.cover || x.draft.image)})).filter(r => !only || (only === 'gaps' ? r.gaps.length : r.x.draft.seo?.noindex))
    return rows.length ? table([[S('العنصر', 'Item'), r => [h('button.link', {type: 'button', onclick: () => env.go(`#/edit/${r.x.id}/seo`)}, pick(r.x.draft.title)), h('small', ' ' + S(...kinds[r.x.kind].one))], 'main'], [S('النشر', 'Status'), r => r.x.published_version ? badge(S('منشور', 'Published'), 'live') : badge(S('مسودة', 'Draft'), 'draft')], [S('ينقص', 'Missing'), r => r.gaps.length ? r.gaps.map(g => badge(names[g], 'draft')) : badge(S('مكتمل', 'Complete'), 'live')], [S('النص البديل للصورة', 'Image alt text'), r => !r.image ? '—' : r.image.alt_ar && r.image.alt_en ? badge(S('مكتمل', 'Complete'), 'live') : badge(S('ناقص', 'Missing'), 'draft')], [S('الفهرسة', 'Indexing'), r => r.x.draft.seo?.noindex ? S('مخفي', 'Hidden') : S('مسموح', 'Allowed')]], rows, {onrow: r => env.go(`#/edit/${r.x.id}/seo`), label: 'SEO'}) : empty(S('لا توجد نتائج', 'No results'))
  }))
  load()
  return h('div', heading(S('الظهور في البحث', 'Search appearance'), {text: S('يبني النظام خريطة الموقع وروابط اللغتين والبيانات المنظمة تلقائيًا عند كل بناء. الفهرسة والترتيب قرار محركات البحث وحدها.', 'The sitemap, language links and structured data are made at every build. Indexing and ranking are decided by search engines alone.')}), h('div.toolbar', select(S('تصفية', 'Filter'), [['', S('الكل', 'All')], ['gaps', S('الناقصة فقط', 'Incomplete only')], ['noindex', S('المخفية من البحث', 'Hidden from search')]], '', v => { only = v; load() })), body)
}

const roles = () => ({owner: [S('مالك', 'Owner'), S('كل شيء، بما فيه المستخدمون.', 'Everything, including users.')], administrator: [S('مدير', 'Administrator'), S('المحتوى والتصميم والطلبات والإعدادات.', 'Content, design, requests and settings.')], publisher: [S('مسؤول نشر', 'Publisher'), S('يراجع وينشر المحتوى والتصميم.', 'Reviews and publishes content and design.')], editor: [S('محرر', 'Content editor'), S('ينشئ ويعدّل المسودات دون نشر.', 'Creates and edits drafts, cannot publish.')], sales: [S('مبيعات', 'Sales'), S('الطلبات فقط.', 'Requests only.')], viewer: [S('مشاهد', 'Viewer'), S('يقرأ المحتوى فقط، دون الطلبات.', 'Reads content only, no requests.')]})
export const roleName = r => roles()[r]?.[0] || r
export function usersScreen() {
  const names = Object.entries(roles()).map(([k, v]) => [k, v[0]])
  const box = later(async () => {
    const list = await env.ops.list_users()
    return table([[S('الحساب', 'Account'), u => [h('b', u.display_name || u.email.split('@')[0]), h('br'), h('small', {dir: 'ltr'}, u.email)], 'main'], [S('الدور', 'Role'), u => u.suspended ? '—' : select(S('دور ', 'Role of ') + u.email, [['', S('بدون صلاحية', 'No access')], ...names], u.role || '', async v => {
      if (await confirmBox(S('تغيير الدور؟', 'Change the role?'), `${u.email}: ${u.role ? roleName(u.role) : S('بدون', 'none')} → ${v ? roleName(v) : S('بدون', 'none')}`)) await act(null, () => env.ops.set_role(u.user_id, v), S('تم تغيير الدور.', 'Role changed.'))
      box.reload()
    })], [S('الحالة', 'Status'), u => u.suspended ? badge(S('موقوف', 'Paused')) : u.invited ? badge(S('دعوة لم تُقبل', 'Invited'), 'draft') : badge(S('نشط', 'Active'), 'live')], [S('خطوة تحقق ثانية', 'Two-step login'), u => u.mfa ? badge(S('مفعّلة', 'On'), 'live') : badge(S('غير مفعّلة', 'Off'), 'draft')], [S('آخر دخول', 'Last login'), u => h('small', when(u.last_sign_in_at) || '—')],
    ['', u => u.user_id === env.user.id ? null : u.suspended ? button(S('إعادة تفعيل', 'Restore'), () => pickRole(S('إعادة تفعيل الحساب', 'Restore this account'), u.email, async role => { await env.ops.restore_user(u.user_id, role); box.reload() }), {kind: 'ghost'}) : button(S('إيقاف', 'Pause'), async () => { if (await confirmBox(S('إيقاف هذا الحساب؟', 'Pause this account?'), S(`يفقد ${u.email} كل صلاحياته فورًا، ومعها اتصالات المساعدات.`, `${u.email} loses all access at once, including connected assistants.`), {yes: S('إيقاف', 'Pause'), danger: true})) { await act(null, () => env.ops.suspend_user(u.user_id), S('تم إيقاف الحساب.', 'The account is paused.')); box.reload() } }, {kind: 'danger'})]], list, {label: S('المستخدمون', 'Users')})
  })
  function pickRole(title, email, work) {
    let role = 'editor'; const known = email !== null, address = h('input', {type: 'email', required: true, dir: 'ltr', maxLength: 200, value: email || '', disabled: known})
    const go = button(known ? S('إعادة تفعيل', 'Restore') : S('إرسال الدعوة', 'Send invitation'), null, {type: 'submit', kind: 'primary'}), form = h('form.form', {onsubmit: async e => { e.preventDefault(); if (await act(go, () => work(role, address.value).then(() => true), S('تم.', 'Done.'))) dialog.close() }}, h('label', S('البريد', 'Email'), address), h('label', S('الدور', 'Role'), select(S('الدور', 'Role'), names, role, v => { role = v })), known ? null : h('p.note', S('تصله رسالة يختار منها كلمة مروره. لا يحصل على أي صلاحية غير هذا الدور.', 'They get an email to choose their own password. They receive this role and nothing else.')), go), dialog = dialogBox(title, form)
  }
  return h('div', heading(S('المستخدمون والأدوار', 'Users and roles'), {actions: [button(S('دعوة شخص', 'Invite someone'), () => pickRole(S('دعوة شخص', 'Invite someone'), null, async (role, email) => { await env.ops.invite_user(email, role, location.origin + location.pathname); box.reload() }), {kind: 'primary', ic: 'plus'})]}), box, h('section.card', h('h2', S('ماذا يستطيع كل دور', 'What each role can do')), h('dl.facts', ...Object.values(roles()).flatMap(([a, b]) => [h('dt', a), h('dd', b)]))))
}
export function logScreen() {
  let action = '', page = 0
  const size = 40, body = h('div'), load = () => fill(body, later(async () => { const [list, people] = await Promise.all([env.ops.list_events({action, page, size}), team()]); return list.length ? [table([[S('الحدث', 'Event'), e => sentence(e, people), 'main'], [S('التفاصيل', 'Details'), e => h('small', {dir: 'auto'}, Object.entries(e.detail || {}).filter(([k]) => !['title', 'revision'].includes(k)).map(([k, v]) => `${k}: ${v}`).join(' · '))], [S('الوقت', 'Time'), e => h('small', when(e.at))]], list, {label: S('السجل', 'Log')}), pager(page, size, list.total, n => { page = n; load() })] : empty(S('لا توجد أحداث', 'No events')) }))
  load()
  return h('div', heading(S('سجل النشاط', 'Activity log'), {text: S('لا يمكن تعديل هذا السجل أو حذفه من اللوحة.', 'This log cannot be edited or deleted from the studio.')}), h('div.toolbar', select(S('الإجراء', 'Action'), [['', S('كل الإجراءات', 'All actions')], ...Object.entries(verbList).map(([k, v]) => [k, S(...v)])], '', v => { action = v; page = 0; load() })), body)
}
export const versionsScreen = () => h('div', heading(S('سجل النسخ', 'Version history'), {text: S('آخر النسخ المحفوظة والمنشورة. للاستعادة افتح العنصر ثم السجل.', 'The latest saved and published versions. To restore one, open the item and its history.')}), later(async () => {
  const [list, people, ...all] = await Promise.all([env.ops.list_revisions(null, 60), team(), ...['page', 'project', 'service', 'article', 'client', 'testimonial', 'member', 'term', 'template', 'section', 'global'].map(items)]), find = new Map(all.flat().map(x => [x.id, x]))
  return list.length ? table([[S('العنصر', 'Item'), r => { const x = find.get(r.item_id); return x ? x.kind === 'global' ? h('a', {href: '#/' + x.key}, pick(x.draft.title)) : h('button.link', {type: 'button', onclick: () => open(x)}, pick(x.draft.title)) : pick(r.data.title) }, 'main'], [S('النسخة', 'Version'), r => `#${r.number}`], [S('النوع', 'Type'), r => r.action === 'published' ? badge(S('نشر', 'Published'), 'live') : r.action === 'seeded' ? badge(S('المحتوى الأصلي', 'Original')) : badge(S('حفظ', 'Saved'), 'draft')], [S('بواسطة', 'By'), r => people.get(r.actor)?.name || S('النظام', 'System')], [S('الوقت', 'Time'), r => h('small', when(r.at))], ['', r => find.get(r.item_id) && button(S('مقارنة', 'Compare'), () => compare(r.data, find.get(r.item_id).draft), {kind: 'ghost'}), 'end']], list, {label: S('النسخ', 'Versions')}) : empty(S('لا توجد نسخ', 'No versions'))
}))

const site = new URL('../', location.href).href, actionsUrl = 'https://github.com/MostafaDiabDev/miqnaas-portfolio/actions/workflows/deploy.yml'
export const siteScreen = () => h('div', heading(S('إعدادات الموقع', 'Website settings')),
  h('div.columns', h('section.card', h('h2', S('أجزاء الموقع', 'Parts of the site')), h('ul.lines', ...[['theme', S('هوية الموقع', 'Theme')], ['header', S('رأس الموقع', 'Header')], ['footer', S('التذييل', 'Footer')], ['motion', S('الحركة والصوت', 'Motion and sound')], ['form', S('نموذج المشروع', 'Project brief form')], ['seo', S('الظهور في البحث', 'Search appearance')]].map(([k, t]) => h('li', h('a', {href: '#/' + k}, t))))),
    h('section.card', h('h2', S('العنوان واللغات', 'Address and languages')), h('dl.facts', h('dt', S('العربية', 'Arabic')), h('dd', {dir: 'ltr'}, h('a', {href: site}, site)), h('dt', S('الإنجليزية', 'English')), h('dd', {dir: 'ltr'}, h('a', {href: site + 'en/'}, site + 'en/'))))),
  h('section.card', h('h2', S('حالة الصفحات الثابتة', 'Static pages')), h('p.note', S('المحتوى المنشور يظهر للزوار فورًا. الصفحة الثابتة، وهي ما تقرأه محركات البحث وتطبيقات المشاركة، تتحدث مع البناء التالي.', 'Published content appears to visitors at once. The static page, which search engines and sharing apps read, is updated by the next build.'), ' ', h('a', {href: actionsUrl, target: '_blank', rel: 'noopener'}, S('تشغيل بناء الآن من GitHub', 'Start a build now on GitHub'))),
    later(async () => {
      const [text, ...lists] = await Promise.all([fetch('../sitemap.xml', {cache: 'no-store'}).then(r => r.ok ? r.text() : ''), ...['page', 'project', 'service', 'article'].map(items)]), map = decodeURI(text), folder = {page: '', project: 'projects/', service: 'services/', article: 'insights/'}
      const rows = lists.flat().filter(x => x.published_version)
      return table([[S('الصفحة', 'Page'), x => pick(x.draft.title), 'main'], [S('العنوان', 'Address'), x => h('small', {dir: 'ltr'}, '/' + (x.key === 'home' ? '' : folder[x.kind] + (x.draft.slug?.ar || x.key) + '/'))], [S('الصفحة الثابتة', 'Static page'), x => { if (['service', 'article'].includes(x.kind) && !pick(x.draft.body)) return h('small', S('بلا نص كامل، فلا تُدرج في البحث', 'No full text yet, so not listed for search')); if (x.draft.seo?.noindex) return S('مخفية بطلبك', 'Hidden by you'); return x.key === 'home' || map.includes(`/${folder[x.kind]}${x.draft.slug?.ar}/<`) ? badge(S('مبنية', 'Built'), 'live') : badge(S('تنتظر البناء', 'Waiting for a build'), 'draft') }]], rows, {label: S('الصفحات', 'Pages')})
    }, 3)))
export const integrationsScreen = () => h('div', heading(S('التكاملات', 'Integrations'), {text: S('الاتصالات الحقيقية فقط.', 'Real connections only.')}), h('div.columns',
  h('section.card', h('h2', 'Supabase'), later(async () => { const t = performance.now(); await env.ops.get_access(); return h('p', badge(S('متصل', 'Connected'), 'live'), ' ', S(`استجابت قاعدة البيانات خلال ${Math.round(performance.now() - t)} مللي ثانية.`, `The database answered in ${Math.round(performance.now() - t)} ms.`)) }, 1), h('p.note', S('المحتوى والطلبات والملفات والحسابات.', 'Content, requests, files and accounts.'))),
  h('section.card', h('h2', S('تنبيهات البريد', 'Email alerts')), env.can('settings.write') && later(async () => { const a = await env.ops.get_alerts(); return h('p', a.failed ? badge(S('تحتاج مراجعة', 'Needs attention'), 'changed') : a.enabled ? badge(S('مفعّلة', 'On'), 'live') : badge(S('متوقفة', 'Off'), 'draft')) }, 1), h('p.note', S('ترسل عبر Resend عند وصول طلب جديد.', 'Sent through Resend when a new request arrives.')), env.can('settings.write') && h('a', {href: '#/alerts'}, S('إعدادات التنبيهات', 'Alert settings'))),
  h('section.card', h('h2', 'GitHub Pages'), h('p', S('يستضيف الصفحات الثابتة ويبنيها من الفرع الرئيسي.', 'Hosts the static pages and builds them from the main branch.')), h('a', {href: actionsUrl, target: '_blank', rel: 'noopener'}, S('عمليات البناء', 'Builds'))),
  ), later(async () => (await import('./connect.js')).connectPanel(), 4))

/** What needs a person's attention, counted from the database when the page opens. */
export const healthScreen = () => h('div', heading(S('حالة النظام', 'System health'), {text: S('أرقام حقيقية من قاعدة البيانات والخادم الآن.', 'Real numbers from the database and the server right now.')}), later(async () => {
  const [d, r] = await Promise.all([env.ops.get_health(), onServer ? fetch('../readyz', {cache: 'no-store'}).then(x => x.json(), () => ({ready: false})) : null])
  const row = (bad, text, value, to) => h('li', bad ? badge(S('راجع', 'Check'), 'changed') : badge(S('سليم', 'Good'), 'live'), ' ', to ? h('a', {href: to}, text) : h('span', text), h('small', String(value)))
  return [h('section.card', h('h2', S('يحتاج انتباهك', 'Needs attention')), h('ul.lines.health', r && row(!r.ready, S('الخادم والمحتوى المنشور', 'Server and published content'), r.ready ? S('يعمل، نسخة ', 'Running, version ') + r.version : S('لا يمكن تأكيد المحتوى، فلا يظهر للزوار', 'Content cannot be confirmed, so visitors do not see it')), row(d.alerts_failed > 0, S('تنبيهات بريد لم تُرسل', 'Email alerts not sent'), d.alerts_failed, '#/alerts'), row(d.alerts_waiting > 0, S('تنبيهات تنتظر إعادة المحاولة', 'Alerts waiting for another try'), d.alerts_waiting, '#/alerts'),
    row(d.publish_failed > 0, S('محاولات نشر فشلت خلال 7 أيام', 'Failed publishing attempts, 7 days'), d.publish_failed, '#/log'), row(d.publish_stuck > 0, S('محاولات نشر لم تكتمل', 'Unfinished publishing attempts'), d.publish_stuck), row(d.media_unchecked > 0, S('ملفات لم يفحصها الخادم', 'Files the server has not checked'), d.media_unchecked, '#/media'), row(false, S('طلبات نشر تنتظر', 'Publishing requests waiting'), d.requests_pending, '#/approvals'))),
    h('section.card', h('h2', S('النشاط', 'Activity')), h('dl.facts', ...[[S('آخر تغيير على الموقع', 'Last change to the site'), when(d.site_changed_at)], [S('طلبات اليوم', 'Requests today'), d.leads_today], [S('مساعدات متصلة', 'Connected assistants'), d.connections], [S('تعديلات المساعدات اليوم', 'Assistant changes today'), d.ai_changes_today]].flatMap(([k, v]) => [h('dt', k), h('dd', String(v))]))),
    env.can('media.delete') && h('section.card', h('h2', S('ملفات عامة بلا استخدام', 'Unused public copies')), h('p.note', S('نسخ عامة لملفات لم يعد أي محتوى منشور يستخدمها. الأصل يبقى في المكتبة.', 'Public copies that no published content uses any more. The original stays in the library.')), button(S('بحث وتنظيف', 'Find and clean'), e => act(e.currentTarget, async () => { const x = await env.ops.tidy_media(); toast(S(`أُزيلت ${x.open} نسخة عامة.`, `${x.open} public copies removed.`), 'good') }), {kind: 'ghost'}))]
}, 5))

export function accountScreen() {
  const name = h('input', {maxLength: 80, autocomplete: 'name'}), pass = h('input', {type: 'password', minLength: 10, autocomplete: 'new-password', dir: 'ltr'}), mfa = h('div')
  team().then(t => { name.value = t.get(env.user.id)?.name || '' }, () => {})
  const loadMfa = () => fill(mfa, later(async () => {
    const {data, error} = await env.db.auth.mfa.listFactors()
    if (error) throw error
    const on = data.totp.find(x => x.status === 'verified')
    return on ? h('div', h('p', badge(S('مفعّلة', 'On'), 'live')), button(S('إيقاف', 'Turn off'), async e => { if (!await confirmBox(S('إيقاف خطوة التحقق الثانية؟', 'Turn off two-step login?'), S('سيكفي البريد وكلمة المرور للدخول.', 'Email and password alone will be enough to log in.'), {danger: true, yes: S('إيقاف', 'Turn off')})) return; const {error: bad} = await env.db.auth.mfa.unenroll({factorId: on.id}); bad ? toast(S('تعذّر الإيقاف.', 'Could not turn it off.'), 'bad') : loadMfa() }, {kind: 'danger'})) : h('div', h('p.note', S('يُطلب رمز من تطبيق المصادقة عند كل دخول. موصى به لكل مالك ومدير.', 'A code from an authenticator app is asked at each login. Recommended for every owner and administrator.')), button(S('تفعيل', 'Turn on'), enroll, {kind: 'primary'}))
  }, 1))
  async function enroll() {
    const {data: old} = await env.db.auth.mfa.listFactors()
    for (const x of old?.all || []) if (x.status !== 'verified') await env.db.auth.mfa.unenroll({factorId: x.id})
    const {data, error} = await env.db.auth.mfa.enroll({factorType: 'totp', friendlyName: 'Miqnaas Studio'})
    if (error) return toast(S('تعذّر البدء. تأكد أن MFA مفعّل في Supabase.', 'Could not start. Check that MFA is on in Supabase.'), 'bad')
    const code = h('input', {inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6, dir: 'ltr', required: true, 'aria-label': S('الرمز', 'Code')})
    const box = dialogBox(S('خطوة التحقق الثانية', 'Two-step login'), h('form.form', {onsubmit: async e => { e.preventDefault(); const {error: bad} = await env.db.auth.mfa.challengeAndVerify({factorId: data.id, code: code.value.trim()}); if (bad) return toast(S('الرمز غير صحيح.', 'The code is not correct.'), 'bad'); box.close(); toast(S('تم التفعيل.', 'Turned on.'), 'good'); loadMfa() }}, h('p', S('امسح الرمز بتطبيق المصادقة ثم اكتب الأرقام الستة.', 'Scan this with an authenticator app, then type the six digits.')), h('img.qr', {src: data.totp.qr_code, alt: S('رمز الإعداد', 'Setup code')}), h('details', h('summary', S('إدخال يدوي', 'Enter by hand')), h('code', data.totp.secret)), h('label', S('الرمز', 'Code'), code), h('div.row.end', button(S('تأكيد', 'Confirm'), null, {type: 'submit', kind: 'primary'}))))
    code.focus()
  }
  loadMfa()
  return h('div', heading(S('حسابي', 'My account'), {text: `${env.user.email} · ${roleName(env.role)}`}), h('div.columns',
    h('form.card.form', {onsubmit: e => { e.preventDefault(); act(e.submitter, () => env.ops.save_profile(env.user.id, name.value.trim()), S('تم الحفظ.', 'Saved.')) }}, h('h2', S('الاسم', 'Name')), h('label', S('يظهر للفريق', 'Shown to the team'), name), button(S('حفظ', 'Save'), null, {type: 'submit', kind: 'primary'})),
    h('form.card.form', {onsubmit: async e => { e.preventDefault(); if (pass.value.length < 10) return toast(S('استخدم 10 أحرف على الأقل.', 'Use at least 10 characters.'), 'bad'); const {error} = await env.db.auth.updateUser({password: pass.value}); error ? toast(S('تعذّر تغيير كلمة المرور. سجّل الدخول مجددًا ثم حاول.', 'Could not change the password. Log in again and retry.'), 'bad') : (pass.value = '', toast(S('تم تغيير كلمة المرور.', 'Password changed.'), 'good')) }}, h('h2', S('كلمة المرور', 'Password')), h('label', S('كلمة مرور جديدة (10 أحرف على الأقل)', 'New password (at least 10 characters)'), pass), button(S('تغيير', 'Change'), null, {type: 'submit', kind: 'primary'})),
    h('section.card', h('h2', S('خطوة تحقق ثانية', 'Two-step login')), mfa),
    h('section.card', h('h2', S('المظهر', 'Appearance')), select(S('المظهر', 'Appearance'), [['light', S('فاتح', 'Light')], ['dark', S('داكن', 'Dark')]], theme(), setTheme)),
    h('section.card', h('h2', S('الجلسات', 'Sessions')), h('p.note', S('ينهي الدخول على كل الأجهزة الأخرى.', 'Signs you out on every other device.')), button(S('إنهاء الجلسات الأخرى', 'Sign out other devices'), async () => { const {error} = await env.db.auth.signOut({scope: 'others'}); toast(error ? problem(error) : S('تم.', 'Done.'), error ? 'bad' : 'good') }, {kind: 'ghost'}))))
}
export {icon, say}
