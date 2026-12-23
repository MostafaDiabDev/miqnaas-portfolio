// Email alerts for new project requests: who gets them, a test, and what happened to the latest ones.
import {env} from '../lib/env.js'
import {S, when} from '../lib/text.js'
import {act, badge, button, empty, fill, h, later, table} from '../lib/ui.js'
import {settingsForm} from './system.js'

const f = (k, t, ar, en, more = {}) => ({k, t, ar, en, ...more})
const reasons = {
  no_key: ['مفتاح Resend غير موجود في Supabase.', 'The Resend key is missing in Supabase.'], key: ['رفض Resend المفتاح. أنشئ مفتاحًا جديدًا.', 'Resend refused the key. Create a new one.'],
  address: ['رفض Resend العنوان. قبل ربط نطاقك لا يصل البريد إلا إلى عنوان حسابك في Resend.', 'Resend refused the address. Until you connect your own domain, email only reaches the address of your Resend account.'],
  limit: ['وصلت إلى حد الإرسال في Resend.', 'You reached the sending limit at Resend.'], no_answer: ['لم يصل رد من خدمة البريد.', 'The email service did not answer.'], other: ['تعذّر الإرسال.', 'It could not be sent.'],
}
const reason = e => S(...reasons[e === 'no_key' || e === 'no_answer' ? e : /api_key|http_401/.test(e) ? 'key' : /validation|from_address|invalid_access|http_403/.test(e) ? 'address' : /quota|rate_limit|http_429/.test(e) ? 'limit' : 'other'])
const state = a => a.state === 'sent' ? badge(S('أُرسل', 'Sent'), 'live') : a.state === 'failed' ? badge(S('لم يُرسل', 'Not sent'), 'changed') : a.state === 'skipped' ? badge(S('أُلغي', 'Cancelled')) : badge(a.error ? S('سيُعاد', 'Will try again') : S('قيد الإرسال', 'Sending'), 'draft')

export function alertsScreen() {
  const list = h('div'), actions = h('div.row.under')
  let ctx, clean, timer
  const load = () => env.ops.get_alerts()
  const same = () => JSON.stringify(ctx?.doc) === clean
  const paint = a => {
    fill(actions, test, a.failed ? again : null)
    fill(list, a.recent.length ? table([[S('التنبيه', 'Alert'), x => x.message_id ? h('a', {href: '#/leads/' + x.message_id}, x.name) : S('رسالة تجريبية', 'Test email'), 'main'], [S('الحالة', 'Status'), x => [state(x), x.error && x.state !== 'sent' ? h('small.block', reason(x.error)) : null]], [S('الوقت', 'Time'), x => h('small', when(x.sent_at || x.created_at))]], a.recent, {label: S('آخر التنبيهات', 'Latest alerts')}) : empty(S('لا توجد تنبيهات بعد', 'No alerts yet')))
  }
  const refresh = async () => { const a = await load(); paint(a); return a }
  /** An email takes a few seconds, so look again a few times, only while this screen is open. */
  const follow = (left = 6) => { clearTimeout(timer); if (left) timer = setTimeout(async () => { if (!list.isConnected) return; const a = await refresh().catch(() => null); if (!a || a.recent.some(x => x.state === 'pending' && !x.error)) follow(left - 1) }, 2500) }
  const test = button(S('إرسال رسالة تجريبية', 'Send a test email'), async () => { await act(test, async () => { await env.ops.test_alert(); await refresh(); follow() }); check() }, {kind: 'ghost', disabled: true})
  const again = button(S('إعادة الإرسال', 'Send again'), () => act(again, async () => { await env.ops.retry_alerts(); await refresh(); follow() }), {kind: 'ghost'})
  const check = () => { test.disabled = !same() || !ctx?.doc.recipients.some(x => x.email) }
  return settingsForm(S('تنبيهات البريد', 'Email alerts'), S('تُحفظ الطلبات هنا دائمًا، حتى لو تعذّر إرسال البريد.', 'Requests are always saved here, even when an email cannot be sent.'), [
    f('enabled', 'bool', 'إرسال بريد مع كل طلب جديد', 'Send an email for each new request'),
    f('recipients', 'list', 'من يستلم التنبيه', 'Who gets the alert', {max: 5, of: [f('email', 'text', 'البريد', 'Email', {max: 200})]}),
    f('details', 'bool', 'إظهار بيانات الطلب في الرسالة (تمر عبر Resend)', 'Show the request in the email (it passes through Resend)'),
    f('sender', 'text', 'المرسل', 'Sender', {max: 200, hint: ['اتركه كما هو حتى تربط نطاقك في Resend.', 'Leave it as it is until you connect your domain in Resend.']}),
  ], {
    load, store: env.ops.save_alerts, done: S('تم حفظ التنبيهات.', 'Alerts saved.'),
    read: a => { clean = JSON.stringify({enabled: a.enabled, recipients: a.recipients.map(email => ({email})), details: a.details, sender: a.sender}); const doc = JSON.parse(clean); if (!doc.recipients.length && env.user?.email) doc.recipients = [{email: env.user.email}]; return doc },
    write: d => ({...d, recipients: d.recipients.map(x => x.email)}),
    leave: () => clearTimeout(timer),
    extra: {
      change: check, saved: () => { clean = JSON.stringify(ctx.doc); check(); refresh().catch(() => {}) },
      node: c => { ctx = c; check(); return h('section.card.after', h('h2', S('آخر التنبيهات', 'Latest alerts')), actions, later(async () => { await refresh(); return list }, 3)) },
    },
  })
}
