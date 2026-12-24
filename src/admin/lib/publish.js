// Publish, unpublish, history: the same steps from every editor.
import {validate} from '../../studio/schema.js'
import {diff} from '../../studio/diff.js'
import {areaOf} from '../../studio/operations.js'
import {onServer} from '../../config.js'
import {env, forget, team} from './env.js'
import {S, check, pick, when} from './text.js'
import {act, badge, button, confirmBox, dialogBox, drawer, empty, failed, h, later, menu, toast} from './ui.js'

export const mayWrite = item => env.can(areaOf(item.kind) + '.write') && !item.archived_at
export const mayPublish = item => env.can(areaOf(item.kind) + '.publish')
export const status = item => item.archived_at ? badge(S('مؤرشف', 'Archived')) : !item.published_version ? badge(S('مسودة', 'Draft'), 'draft') : item.published_version === item.version ? badge(S('منشور', 'Published'), 'live') : badge(S('منشور، وله تعديلات', 'Published, with changes'), 'changed')

export async function publish(draft) {
  const {item} = draft
  const problems = validate(item.kind, draft.doc, item.key)
  if (problems.length) { dialogBox(S('أصلح هذه الملاحظات قبل النشر', 'Fix these before publishing'), h('ul.problems', ...problems.slice(0, 20).map(p => h('li', h('code', p.path), ' ', check(p))))); return false }
  if (!await draft.flush()) return toast(S('لم تُحفظ التعديلات بعد، فلم يتم النشر.', 'The changes are not saved yet, so nothing was published.'), 'bad')
  const note = h('input', {maxLength: 300, placeholder: S('ملاحظة عن هذه النسخة (اختياري)', 'Note about this version (optional)'), 'aria-label': S('ملاحظة', 'Note')})
  if (!mayPublish(item)) {
    if (!await confirmBox(S('طلب نشر', 'Ask to publish'), S('ينشر الموقع مسؤول النشر. سيظهر طلبك له في لوحة المعلومات.', 'A publisher puts changes on the site. Your request appears on their dashboard.'), {yes: S('إرسال الطلب', 'Send request')})) return false
    return act(null, () => env.ops.request_publish(item.id, item.version).then(() => { item.review_version = item.version; return true }), S('تم إرسال الطلب.', 'Request sent.'))
  }
  // Checked on the server first, so the question already says what will happen.
  const plan = await act(null, () => env.ops.begin_publish({...item, draft: draft.doc}))
  if (!plan) return false
  const info = [plan.moves?.length > 0 && h('p.note', S('العنوان القديم سيحوّل الزوار إلى الجديد: ', 'The old address will forward visitors to the new one: '), h('bdi', plan.moves.map(m => `${m.from} → ${m.to}`).join('، '))), plan.unpublished_links?.length > 0 && h('p.note.warn', S('مرتبط بعناصر غير منشورة لن تظهر: ', 'It links to items that are not published and will not appear: ') + plan.unpublished_links.join('، '))]
  if (!await confirmBox(S('نشر هذه النسخة؟', 'Publish this version?'), S(`تظهر النسخة ${item.version} من «${pick(draft.doc.title)}» للزوار فورًا.`, `Version ${item.version} of “${pick(draft.doc.title)}” appears to visitors right away.`), {yes: S('نشر', 'Publish'), body: h('div', info, note)})) { env.ops.cancel_publish(plan).catch(() => {}); return false }
  return act(null, async () => {
    await env.ops.finish_publish({...plan, note: note.value}); await refreshSite()
    item.published_version = item.version; item.review_version = null; forget('items:' + item.kind, 'media'); draft.onpublish?.()
    return true
  }, S('تم النشر.', 'Published.'))
}
/** Tells the server to read the new version now. The site is right without this too; it only takes the wait away. */
export async function refreshSite() {
  if (!onServer) return
  const {data: {session}} = await env.db.auth.getSession(), r = await fetch('../api/refresh', {method: 'POST', headers: {authorization: 'Bearer ' + session?.access_token}}).catch(() => null)
  if (!r?.ok) toast(S('تم النشر. قد يتأخر ظهوره للزوار بضع ثوانٍ.', 'Published. Visitors may see it a few seconds later.'))
}
export async function unpublish(item, done) {
  if (!await confirmBox(S('إزالة من الموقع؟', 'Take it off the site?'), S('تبقى المسودة هنا ويمكنك نشرها مجددًا.', 'The draft stays here and can be published again.'), {yes: S('إلغاء النشر', 'Unpublish'), danger: true})) return
  await act(null, () => env.ops.unpublish(item.id).then(refreshSite), S('لم يعد العنصر ظاهرًا للزوار.', 'Visitors no longer see it.')); forget('items:' + item.kind); done()
}
export async function archive(item, on, done) {
  if (on && !await confirmBox(S('أرشفة العنصر؟', 'Archive this item?'), S('يختفي من الموقع ومن القوائم، ويمكنك إعادته من الأرشيف.', 'It leaves the site and the lists. You can bring it back from the archive.'), {yes: S('أرشفة', 'Archive'), danger: true})) return
  await act(null, () => env.ops.archive(item.id, on).then(refreshSite), on ? S('تمت الأرشفة.', 'Archived.') : S('تمت الاستعادة.', 'Restored.')); forget('items:' + item.kind); done()
}

export {diff}
export const actions = {saved: () => S('نسخة محفوظة', 'Saved version'), published: () => S('نشر', 'Published'), seeded: () => S('المحتوى الأصلي', 'Original content')}
export function history(draft) {
  const {item} = draft
  const box = drawer(S('سجل النسخ', 'Version history'), [mayWrite(item) && button(S('حفظ نسخة الآن', 'Save a version now'), async e => { if (await draft.flush() && await act(e.currentTarget, () => env.ops.save_version(item.id, item.version, '').then(() => true), S('تم حفظ النسخة.', 'Version saved.'))) list.reload() }, {kind: 'ghost', ic: 'plus'}), h('div')])
  const list = later(async () => {
    const [all, people] = await Promise.all([env.ops.list_revisions(item.id), team()])
    return all.length ? h('ol.history', ...all.map(r => h('li', h('b', actions[r.action]?.() || r.action), h('span', `#${r.number} · ${when(r.at)} · ${people.get(r.actor)?.name || S('النظام', 'System')}`), r.note && h('p', r.note), h('div.row', button(S('مقارنة بالحالية', 'Compare with current'), () => compare(r.data, draft.doc), {kind: 'ghost'}), mayWrite(item) && button(S('استعادة كمسودة', 'Restore as draft'), async e => {
      if (!await confirmBox(S('استعادة هذه النسخة؟', 'Restore this version?'), S('تصبح المسودة الحالية بهذا المحتوى. الموقع لا يتغير حتى تنشر.', 'The draft takes this content. The site does not change until you publish.'), {yes: S('استعادة', 'Restore')})) return
      if (!await draft.flush()) return
      const out = await act(e.target, async () => { await env.ops.save_version(item.id, item.version, S('قبل الاستعادة', 'Before restoring')); return env.ops.restore_revision(item.id, r.id, item.version) }, S('تمت الاستعادة كمسودة.', 'Restored as a draft.'))
      if (out) { draft.replace(out.doc, out.version); box.close() }
    }, {kind: 'ghost'}))))) : empty(S('لا توجد نسخ بعد', 'No versions yet'))
  })
  box.querySelector('.dialog-body>div:last-child').replaceWith(list)
}
export function compare(before, after) {
  const changes = diff(before, after)
  dialogBox(S('الفروق', 'Differences'), changes.length ? h('dl.diff', ...changes.slice(0, 200).flatMap(([path, a, b]) => [h('dt', h('code', path)), h('dd', h('del', {dir: 'auto'}, String(a ?? '—')), h('ins', {dir: 'auto'}, String(b ?? '—')))])) : empty(S('لا توجد فروق', 'No differences')), {wide: true})
}
/** A private link for someone without an account. */
export async function sharePreview(item) {
  const minutes = h('select', {'aria-label': S('المدة', 'Duration')}, ...[[60, S('ساعة', '1 hour')], [480, S('8 ساعات', '8 hours')], [1440, S('يوم', '1 day')]].map(([v, t]) => h('option', {value: v}, t)))
  if (!await confirmBox(S('رابط معاينة خاص', 'Private preview link'), S('يعرض هذه النسخة فقط. يفتحه كل من يملك الرابط حتى تنتهي مدته.', 'Shows this version only. Anyone who has the link can open it until it ends.'), {yes: S('إنشاء رابط', 'Create link'), body: minutes})) return
  const p = await act(null, () => env.ops.share_preview(item, Number(minutes.value))); if (!p) return
  const link = new URL(`../preview/${p.token}/`, location.href).href, box = h('input', {readOnly: true, value: link, dir: 'ltr', 'aria-label': S('الرابط', 'Link'), onfocus: e => e.target.select()})
  dialogBox(S('رابط معاينة خاص', 'Private preview link'), [box, h('p.note', S('ينتهي ', 'Ends ') + when(p.expires_at)), h('div.row', button(S('نسخ', 'Copy'), async () => { await navigator.clipboard.writeText(link); toast(S('تم النسخ.', 'Copied.'), 'good') }, {kind: 'primary'}), h('a.btn.ghost', {href: link, target: '_blank', rel: 'noopener'}, S('فتح', 'Open')), button(S('إيقاف كل روابط هذا العنصر', 'End all links for this item'), e => act(e.currentTarget, () => env.ops.end_previews(item.id), S('توقفت الروابط.', 'The links have ended.')), {kind: 'danger'}))])
}
export const itemMenu = (item, done, extra = []) => menu(S('إجراءات', 'Actions'), [
  ...extra,
  onServer && !item.archived_at && [S('رابط معاينة خاص', 'Private preview link'), () => sharePreview(item)],
  item.published_version && mayPublish(item) && item.kind !== 'global' && item.key !== 'home' && [S('إلغاء النشر', 'Unpublish'), () => unpublish(item, done)],
  !item.archived_at && mayWrite(item) && item.kind !== 'global' && item.key !== 'home' && (!item.published_version || mayPublish(item)) && [S('أرشفة', 'Archive'), () => archive(item, true, done), 'danger'],
])
export {failed}
