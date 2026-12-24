// Old addresses that forward to new ones. The server sends a real 301 or 302.
import {onServer} from '../../config.js'
import {env} from '../lib/env.js'
import {S, when} from '../lib/text.js'
import {act, badge, button, confirmBox, dialogBox, empty, fill, h, heading, later, search, select, table} from '../lib/ui.js'

export function redirectsScreen() {
  let words = ''
  const writes = env.can('content.publish'), body = h('div'), load = () => fill(body, later(async () => {
    const list = (await env.ops.list_redirects()).filter(r => (r.source + r.target).includes(words))
    return list.length ? table([[S('القديم', 'Old address'), r => h('bdi', r.source), 'main'], [S('الجديد', 'New address'), r => h('bdi', r.target)], [S('النوع', 'Type'), r => r.status === 301 ? S('301 دائم', '301 permanent') : S('302 مؤقت', '302 temporary')], [S('الحالة', 'Status'), r => [r.active ? badge(S('يعمل', 'On'), 'live') : badge(S('متوقف', 'Off'), 'draft'), r.automatic ? h('small.block', S('أُضيف تلقائيًا', 'Added automatically')) : null]], [S('أُضيف', 'Added'), r => h('small', when(r.created_at))],
      ['', r => writes && h('div.row', button(S('تعديل', 'Edit'), () => edit(r), {kind: 'ghost'}), button(S('حذف', 'Delete'), async () => { if (await confirmBox(S('حذف التحويل؟', 'Delete this redirect?'), S('سيرى زوار العنوان القديم صفحة غير موجودة.', 'Visitors to the old address will see “not found”.'), {yes: S('حذف', 'Delete'), danger: true})) { await act(null, () => env.ops.delete_redirect(r.id), S('تم الحذف.', 'Deleted.')); load() } }, {kind: 'danger'}))]], list, {label: S('التحويلات', 'Redirects')}) : empty(words ? S('لا توجد نتائج', 'No results') : S('لا توجد تحويلات', 'No redirects'), S('عند تغيير رابط منشور يُضاف التحويل تلقائيًا.', 'When a published address changes, a redirect is added by itself.'))
  }))
  function edit(r = {status: 301, active: true}) {
    const f = {source: h('input', {value: r.source || '', dir: 'ltr', placeholder: '/old-page/', maxLength: 300, required: true}), target: h('input', {value: r.target || '', dir: 'ltr', placeholder: '/new-page/', maxLength: 300, required: true})}; let status = String(r.status), active = r.active
    const box = dialogBox(r.id ? S('تعديل التحويل', 'Edit redirect') : S('تحويل جديد', 'New redirect'), h('form.form', {onsubmit: async e => { e.preventDefault(); if (await act(go, () => env.ops.save_redirect({id: r.id, source: f.source.value, target: f.target.value, status, active}), S('تم حفظ التحويل.', 'Redirect saved.'))) { box.close(); load() } }},
      h('label', S('العنوان القديم', 'Old address'), f.source), h('label', S('العنوان الجديد', 'New address'), f.target), h('label', S('النوع', 'Type'), select(S('النوع', 'Type'), [['301', S('301 دائم', '301 permanent')], ['302', S('302 مؤقت', '302 temporary')]], status, v => { status = v })), h('label.switch', h('input', {type: 'checkbox', checked: active, onchange: e => { active = e.target.checked }}), h('span', S('يعمل', 'On')))))
    const go = button(S('حفظ', 'Save'), null, {type: 'submit', kind: 'primary'}); box.querySelector('form').append(go)
  }
  load()
  return h('div', heading(S('التحويلات', 'Redirects'), {text: S('عناوين قديمة تنقل الزائر ومحركات البحث إلى العنوان الجديد.', 'Old addresses that take visitors and search engines to the new one.'), actions: [writes && button(S('إضافة تحويل', 'Add redirect'), () => edit(), {kind: 'primary', ic: 'plus'})]}), !onServer && h('p.note.warn', S('تُحفظ هنا الآن، وتعمل بعد الانتقال إلى الخادم الجديد. GitHub Pages لا يرسل تحويلات.', 'Saved here now, and active after the move to the new server. GitHub Pages cannot send redirects.')), h('div.toolbar', search(S('بحث', 'Search'), v => { words = v; load() })), body)
}
