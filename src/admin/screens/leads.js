// Project requests: the brief's answers, a sales stage, an owner and private notes.
import {env, team} from '../lib/env.js'
import {S, when} from '../lib/text.js'
import {fill, act, badge, button, confirmBox, drawer, empty, h, heading, later, pager, search, select, table, tabs, toast} from '../lib/ui.js'

export const stages = () => [['new', S('جديد', 'New')], ['in_progress', S('قيد المتابعة', 'In progress')], ['qualified', S('مؤهل', 'Qualified')], ['proposal_sent', S('أُرسل العرض', 'Proposal sent')], ['won', S('تم الاتفاق', 'Won')], ['lost', S('لم يتم', 'Lost')]]
const stageName = v => stages().find(([k]) => k === v)?.[1] || v, tone = {won: 'live', lost: '', new: 'changed'}
/** Excel and Sheets run cells that start with = + - @, so those are stored as plain text. */
export const cell = v => { const s = String(v ?? ''); return '"' + (/^[=+\-@\t\r]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"' }

export function leadsScreen(openId) {
  let filter = {stage: '', status: '', assigned: '', source: '', search: ''}, page = 0
  const size = 25, body = h('div'), writes = env.can('leads.write')
  const load = () => fill(body, later(async () => {
    const [list, people] = await Promise.all([env.ops.list_leads({...filter, page, size}), team()])
    if (!list.length) return empty(Object.values(filter).some(Boolean) ? S('لا توجد نتائج', 'No results') : S('لا توجد طلبات بعد', 'No requests yet'), S('تظهر هنا الطلبات المرسلة من نموذج الموقع.', 'Briefs sent from the website appear here.'))
    return [table([
      [S('الاسم', 'Name'), m => h('button.link', {type: 'button', onclick: () => details(m, load)}, m.status === 'new' ? h('b', m.name) : m.name), 'main'],
      [S('الهدف', 'Goal'), m => m.goal || '—'], [S('الميزانية', 'Budget'), m => m.details?.budget || '—'],
      [S('المرحلة', 'Stage'), m => badge(stageName(m.stage), tone[m.stage] || 'draft')], [S('المسؤول', 'Owner'), m => people.get(m.assigned_to)?.name || '—'],
      [S('التاريخ', 'Date'), m => h('small', when(m.created_at))],
    ], list, {onrow: m => details(m, load), label: S('الطلبات', 'Requests')}), pager(page, size, list.total, n => { page = n; load() })]
  }))
  const set = (k, v) => { filter = {...filter, [k]: v}; page = 0; load() }
  load()
  const people = h('span'); team().then(t => fill(people, select(S('المسؤول', 'Owner'), [['', S('كل المسؤولين', 'All owners')], ...[...t.values()].filter(x => x.sales).map(x => [x.user_id, x.name])], '', v => set('assigned', v))), () => {})
  if (openId) env.db.from('messages').select('*').eq('id', openId).then(({data}) => { if (data?.[0]) details(data[0], load) })
  return h('div', heading(S('طلبات المشاريع', 'Project requests'), {actions: [env.can('leads.export') && button(S('تصدير CSV', 'Export CSV'), e => act(e.currentTarget, exportCsv, S('تم تصدير الملف.', 'File exported.')), {kind: 'ghost'})]}),
    h('div.toolbar', tabs([['', S('الحالية', 'Current')], ['new', S('غير مقروءة', 'Unread')], ['archived', S('المؤرشفة', 'Archived')]], '', v => set('status', v), S('القراءة', 'Reading')), select(S('المرحلة', 'Stage'), [['', S('كل المراحل', 'All stages')], ...stages()], '', v => set('stage', v)), people, select(S('اللغة', 'Language'), [['', S('كل اللغات', 'All languages')], ['ar', S('العربية', 'Arabic')], ['en', S('الإنجليزية', 'English')]], '', v => set('source', v)), search(S('بحث بالاسم أو البريد أو النص', 'Search name, email or text'), v => set('search', v))), body)

  function details(m, done) {
    if (m.status === 'new' && writes) env.ops.mark_lead(m.id, 'read').then(() => { m.status = 'read'; done() }, () => {})
    const more = m.details || {}, english = more.language === 'en', notes = h('div')
    const reply = `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent((english ? 'Miqnaas: ' : 'مقناص: ') + (m.goal || (english ? 'your project' : 'طلبك')))}&body=${encodeURIComponent(english ? `Hello ${m.name},\n\n` : `مرحبًا ${m.name}،\n\n`)}`
    const answers = [[S('البريد', 'Email'), m.email], [S('الشركة', 'Company'), more.company], [S('الهدف', 'Goal'), m.goal], [S('الاحتياج', 'Scope'), more.scope], [S('موعد الإطلاق', 'Timeline'), more.timeline], [S('الميزانية', 'Budget'), more.budget], [S('المصدر', 'Source'), S('نموذج الموقع', 'Website brief') + (more.language ? ` (${more.language === 'en' ? S('الإنجليزية', 'English') : S('العربية', 'Arabic')})` : '')], [S('التاريخ', 'Date'), when(m.created_at)]]
    const loadNotes = () => fill(notes, later(async () => { const [list, people] = await Promise.all([env.ops.list_notes(m.id), team()]); return list.length ? h('ul.notes', ...list.map(n => h('li', h('p', {dir: 'auto'}, n.body), h('small', `${people.get(n.author)?.name || '—'} · ${when(n.created_at)}`)))) : h('p.note', S('لا توجد ملاحظات.', 'No notes yet.')) }, 2))
    const note = h('textarea', {rows: 2, maxLength: 2000, 'aria-label': S('ملاحظة جديدة', 'New note'), placeholder: S('ملاحظة داخلية لا يراها العميل', 'Internal note, never shown to the client')})
    const owner = h('span'); team().then(t => fill(owner, select(S('المسؤول', 'Owner'), [['', S('بدون', 'Nobody')], ...[...t.values()].filter(x => x.sales).map(x => [x.user_id, x.name])], m.assigned_to || '', v => act(null, () => env.ops.update_lead(m.id, {assigned_to: v}).then(() => { m.assigned_to = v || null; done() }), S('تم التعيين.', 'Assigned.')))), () => {})
    const box = drawer(m.name, [
      h('div.row', h('a.btn.primary', {href: reply}, S('الرد بالبريد', 'Reply by email')), writes && button(m.status === 'archived' ? S('إعادة من الأرشيف', 'Bring back') : S('أرشفة', 'Archive'), e => act(e.currentTarget, () => env.ops.mark_lead(m.id, m.status === 'archived' ? 'read' : 'archived').then(() => { box.close(); done() }), S('تم.', 'Done.')), {kind: 'ghost'}), writes && m.status !== 'archived' && button(S('تعيين كغير مقروءة', 'Mark unread'), e => act(e.currentTarget, () => env.ops.mark_lead(m.id, 'new').then(() => { box.close(); done() })), {kind: 'ghost'}),
        ['owner', 'administrator'].includes(env.role) && button(S('حذف نهائي', 'Delete for good'), async () => { if (await confirmBox(S('حذف الطلب نهائيًا؟', 'Delete this request for good?'), S('لا يمكن التراجع. الأرشفة تخفيه مع الاحتفاظ به.', 'This cannot be undone. Archiving hides it and keeps it.'), {yes: S('حذف', 'Delete'), danger: true})) act(null, () => env.ops.delete_lead(m.id).then(() => { box.close(); done() }), S('تم الحذف.', 'Deleted.')) }, {kind: 'danger'})),
      h('dl.facts', ...answers.filter(([, v]) => v).flatMap(([k, v]) => [h('dt', k), h('dd', {dir: 'auto'}, v)])), m.message && h('p.message', {dir: 'auto'}, m.message),
      writes && h('div.pair.two', h('label', S('المرحلة', 'Stage'), select(S('المرحلة', 'Stage'), stages(), m.stage, v => act(null, () => env.ops.update_lead(m.id, {stage: v}).then(() => { m.stage = v; done() }), S('تم تحديث المرحلة.', 'Stage updated.')))), h('label', S('المسؤول', 'Owner'), owner)),
      h('h3', S('ملاحظات داخلية', 'Internal notes')), notes, writes && h('div.form', note, button(S('إضافة ملاحظة', 'Add note'), e => note.value.trim() ? act(e.currentTarget, () => env.ops.add_note(m.id, note.value).then(() => { note.value = ''; loadNotes() })) : note.focus(), {kind: 'ghost'}))])
    loadNotes()
  }
}
async function exportCsv() {
  const list = await env.ops.export_leads(), people = await team()
  const head = ['date', 'name', 'email', 'company', 'goal', 'scope', 'timeline', 'budget', 'message', 'language', 'reading', 'stage', 'owner']
  const text = '\ufeff' + [head, ...list.map(m => [m.created_at, m.name, m.email, m.details?.company, m.goal, m.details?.scope, m.details?.timeline, m.details?.budget, m.message, m.details?.language, m.status, m.stage, people.get(m.assigned_to)?.name])].map(r => r.map(cell).join(',')).join('\r\n')
  const url = URL.createObjectURL(new Blob([text], {type: 'text/csv;charset=utf-8'})), a = h('a', {href: url, download: `miqnaas-requests-${new Date().toISOString().slice(0, 10)}.csv`})
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export {toast}
