// Email alerts: the database part on real Postgres, and the same function file that is deployed.
import assert from 'node:assert/strict'
import {before, beforeEach, test} from 'node:test'
import {compose, handler} from '../supabase/functions/lead-alert/alert.js'
import {database} from './helpers/database.mjs'

const code = expected => e => { assert.equal(e.code, expected, `${e.code} ${e.message}`); return true }
let s, token
const q = async (sql, args) => (await s.db.query(sql, args)).rows
const settings = async more => { const {version} = await s.call('owner', 'alerts_get'); return s.call('owner', 'alerts_save', {p_version: version, p_enabled: true, p_recipients: ['Me@x.co '], p_details: true, p_sender: 'Miqnaas <onboarding@resend.dev>', ...more}) }
const brief = (name = 'سارة', email = 'sara@x.co', more = {}) => s.call('visitor', 'send_enquiry', {sender_name: name, sender_email: email, project_goal: 'بناء متجر', body: 'نص الطلب', answers: {budget: '10', ...more}})
const due = () => q(`update private.lead_alerts set next_at = now() - interval '1 second' where state = 'pending'`)
/** Runs the function against this database, with a stand-in for Resend. */
const run = async (resend, {mail = 're_test', header = token} = {}) => {
  const sent = [], fetch = async (url, o) => {
    if (url.startsWith('https://api.resend.com')) { sent.push({...o, body: JSON.parse(o.body)}); return resend ? resend() : Response.json({id: '1'}) }
    try { const out = await s.call('visitor', url.split('/').pop(), JSON.parse(o.body)); return out === null || out === '' ? new Response(null, {status: 204}) : Response.json(out) } catch (e) { return Response.json({}, {status: Number(e.code.slice(2)) || 500}) }
  }
  const r = await handler({url: 'https://db', key: 'public', mail, studio: 'https://studio.test/admin/', fetch, pause: 0})(new Request('https://f', {method: 'POST', headers: {'x-alert-token': header}}))
  return {status: r.status, ...await r.json(), mails: sent}
}
before(async () => { s = await database({seed: false}); await s.db.exec(await s.sql('6-alerts.sql')); [{decrypted_secret: token}] = await q('select * from vault.decrypted_secrets') })
beforeEach(() => s.db.exec(`delete from public.messages; delete from private.lead_alerts; delete from net.calls`))

test('off by default; a request is stored with no alert', async () => {
  await brief(); assert.equal((await q('select * from private.lead_alerts')).length, 0); assert.equal((await q('select * from messages')).length, 1)
})
test('one email per request, with the answers and the client as the reply address', async () => {
  await settings(); await brief(); assert.equal((await q('select * from net.calls')).length, 1)
  const r = await run(), [m] = r.mails; assert.deepEqual([r.status, r.sent, r.failed], [200, 1, 0])
  assert.deepEqual(m.body.to, ['me@x.co']); assert.equal(m.body.reply_to, 'sara@x.co'); assert.match(m.body.html, /href="https:\/\/studio\.test\/admin\/#\/leads\/[0-9a-f-]{36}"/); assert.ok(m.body.html.includes('نص الطلب') && m.body.text.includes('الميزانية: 10')); assert.ok(m.headers['idempotency-key'])
  assert.equal((await run()).mails.length, 0, 'never twice'); assert.equal((await q('select state from private.lead_alerts'))[0].state, 'sent')
})
test('a broken alert system never refuses a request', async () => {
  await settings(); await s.db.exec('alter table net.calls rename to calls_off'); await brief(); assert.equal((await q('select * from messages')).length, 1); await s.db.exec('alter table net.calls_off rename to calls')
  await s.db.exec('alter table private.lead_alerts rename to off'); await brief('عمر', 'omar@x.co'); await s.db.exec('alter table private.off rename to lead_alerts'); assert.equal((await q('select * from messages')).length, 2)
})
test('failures wait, try again with the same key, then show as failed and can be sent again', async () => {
  await settings(); await brief(); const bad = () => Response.json({name: 'invalid_api_key', message: 'secret detail'}, {status: 401}), keys = new Set()
  assert.equal((await run(bad)).failed, 1); assert.equal((await run()).mails.length, 0, 'waits before the next try')
  for (let i = 0; i < 6; i++) { await due(); const r = await run(bad); keys.add(r.mails[0].headers['idempotency-key']) }
  assert.equal(keys.size, 1); const [a] = await q('select * from private.lead_alerts'); assert.deepEqual([a.state, a.error, a.attempts], ['failed', 'invalid_api_key', 7])
  assert.equal((await s.call('owner', 'alerts_get')).failed, 1); assert.equal(await s.call('owner', 'alerts_retry'), 1); assert.equal((await run()).sent, 1)
})
test('missing key, no answer and a crash are all recovered', async () => {
  await settings(); await brief(); assert.equal((await run(null, {mail: ''})).mails.length, 0); assert.equal((await q('select error from private.lead_alerts'))[0].error, 'no_key')
  await due(); await run(() => { throw Error('timeout') }); assert.equal((await q('select error from private.lead_alerts'))[0].error, 'no_answer')
  await due(); await s.call('visitor', 'alerts_claim', {p_token: token}); await due(); assert.equal((await run()).sent, 1, 'collected but never reported')
})
test('floods are held back: 5 at a time, 30 an hour', async () => {
  await settings(); for (let i = 0; i < 34; i++) await brief('ز' + i, `v${i}@x.co`)
  let total = 0; for (let i = 0; i < 9; i++) { const n = (await run()).sent; assert.ok(n <= 5); total += n } assert.equal(total, 30)
  assert.equal((await q(`select count(*)::int n from private.lead_alerts where state = 'pending'`))[0].n, 4)
})
test('only the function and allowed roles get in; addresses stay private', async () => {
  await settings(); assert.equal((await run(null, {header: 'x'})).status, 401); assert.equal((await run(null, {header: 'a'.repeat(64)})).status, 401)
  for (const p_token of [null, '', 'a'.repeat(64)]) await assert.rejects(s.call('visitor', 'alerts_claim', {p_token}), code('PT401'))
  for (const f of ['alerts_get', 'alerts_test', 'alerts_retry']) { await assert.rejects(s.call('visitor', f), code('42501')); for (const who of ['publisher', 'editor', 'sales', 'viewer', 'stranger']) await assert.rejects(s.call(who, f), code('PT403')) }
  await assert.rejects(s.as('owner', 'select * from private.alert_settings'), code('42501')); await assert.rejects(s.as('visitor', 'select private.alert_token()'), code('42501'))
  assert.ok(!('recipients' in (await s.as('visitor', 'select * from site_settings'))[0]))
})
test('settings are checked and protected from an older screen', async () => {
  for (const p_recipients of [['x'], ['a@b.co\nBcc: c@d.co'], ['a@b.co, c@d.co'], Array.from({length: 6}, (_, i) => `a${i}@b.co`)]) await assert.rejects(settings({p_recipients}), code('PT400'))
  await assert.rejects(settings({p_recipients: []}), code('PT400')); for (const p_sender of ['x', 'A <b>', 'A\n<a@b.co>']) await assert.rejects(settings({p_sender}), code('PT400'))
  await assert.rejects(settings({p_version: 0}), code('PT409')); await settings({p_sender: 'مقناص <hello@miqnaas.com>'}); await settings({p_sender: 'hello@miqnaas.com'})
})
test('turning alerts off cancels what is waiting; a test email still works', async () => {
  await settings(); await brief(); await settings({p_enabled: false}); await s.call('administrator', 'alerts_test')
  const r = await run(); assert.equal(r.mails.length, 1); assert.ok(r.mails[0].body.subject.includes('تجريبية')); assert.equal((await q(`select state from private.lead_alerts where message_id is not null`))[0].state, 'skipped')
  for (let i = 0; i < 9; i++) await s.call('owner', 'alerts_test'); await assert.rejects(s.call('owner', 'alerts_test'), code('PT429'))
})
test('hostile text stays text, and details can be left out', () => {
  const lead = {id: '1', name: 'A\r\nBcc: x@y.co <b>', email: 'a,b<c>@x.co', goal: '', message: '<script>x</script>', more: {}}, m = compose({to: ['a@b.co'], from: 'x', details: true, lead})
  assert.ok(!/[\r\n]/.test(m.subject)); assert.ok(!m.html.includes('<script') && !m.html.includes('<b>')); assert.ok(!('reply_to' in m))
  const quiet = JSON.stringify(compose({to: ['a@b.co'], from: 'x', details: false, lead: {...lead, name: 'سارة', email: 's@x.co'}})); assert.ok(!quiet.includes('سارة') && !quiet.includes('s@x.co') && !quiet.includes('script'))
})
