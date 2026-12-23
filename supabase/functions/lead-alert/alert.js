// Sends the email alert for new project requests. No imports, so the tests run this same file.
const studio = 'https://mostafadiabdev.github.io/miqnaas-portfolio/admin/'
const safe = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const line = v => String(v ?? '').replace(/[\s\p{Cc}\p{Bidi_C}]+/gu, ' ').trim()
const mailbox = /^[a-z0-9._%+-]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)+$/i

/** The same alert always gives the same email, so a repeated send is recognised as one. */
export function compose({to, from, details, lead}) {
  const more = lead?.more || {}, english = more.language === 'en'
  const link = studio + (lead ? '#/leads/' + lead.id : '#/alerts')
  const subject = !lead ? 'مقناص: رسالة تجريبية' : details ? `طلب جديد من ${line(lead.name).slice(0, 80)}${line(lead.goal) ? ': ' + line(lead.goal).slice(0, 80) : ''}` : 'مقناص: طلب مشروع جديد'
  const intro = !lead ? 'تنبيهات البريد تعمل. ستصلك رسالة مثل هذه مع كل طلب جديد.' : details ? 'وصل طلب مشروع جديد من الموقع.' : 'وصل طلب مشروع جديد. افتح اللوحة لقراءته.'
  const facts = lead && details ? [['الاسم', lead.name], ['البريد', lead.email], ['الشركة', more.company], ['الهدف', lead.goal], ['الاحتياج', more.scope], ['موعد الإطلاق', more.timeline], ['الميزانية', more.budget], ['لغة العميل', english ? 'الإنجليزية' : 'العربية']].filter(([, v]) => line(v)) : []
  const note = lead && details ? lead.message : ''
  const reply = lead && details && mailbox.test(lead.email)
  const button = lead ? 'فتح الطلب في اللوحة' : 'فتح اللوحة', hint = reply ? 'الرد على هذه الرسالة يصل إلى العميل مباشرة.' : ''
  const html = `<!doctype html><html lang="ar" dir="rtl"><body style="margin:0;padding:24px;background:#f8f6f1;color:#181817;font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.8"><div style="max-width:560px;margin:auto;background:#fff;border-radius:12px;padding:28px"><p dir="ltr" style="margin:0 0 16px;font-weight:bold;font-size:20px;text-align:right">miqnaas.</p><p style="margin:0 0 20px">${safe(intro)}</p>${facts.length ? `<table role="presentation" style="width:100%;border-collapse:collapse">${facts.map(([k, v]) => `<tr><td style="padding:8px 0;border-top:1px solid #e9e6df;color:#6b675f;width:110px;vertical-align:top">${safe(k)}</td><td dir="auto" style="padding:8px 0;border-top:1px solid #e9e6df;text-align:right">${safe(v)}</td></tr>`).join('')}</table>` : ''}${line(note) ? `<p dir="auto" style="white-space:pre-wrap;background:#f8f6f1;border-radius:8px;padding:14px;margin:18px 0">${safe(note)}</p>` : ''}<p style="margin:24px 0 0"><a href="${safe(link)}" style="display:inline-block;background:#923516;color:#fff;text-decoration:none;padding:10px 22px;border-radius:40px">${button}</a></p>${hint ? `<p style="margin:16px 0 0;color:#6b675f;font-size:14px">${hint}</p>` : ''}</div></body></html>`
  const text = [intro, facts.map(([k, v]) => `${k}: ${line(v)}`).join('\n'), line(note) ? note : '', `${button}: ${link}`, hint].filter(Boolean).join('\n\n')
  return {from, to, subject, html, text, ...(reply ? {reply_to: lead.email} : {})}
}

const answer = (status, body) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json'}})
const hash = async text => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')

/** url, key: the project and its public key. mail: the Resend key. pause: between emails, for Resend's rate limit. */
export const handler = ({url, key, mail, fetch = globalThis.fetch, pause = 600}) => async request => {
  if (request.method !== 'POST') return answer(405, {error: 'method'})
  const token = request.headers.get('x-alert-token') || ''
  if (!/^[0-9a-f]{64}$/.test(token)) return answer(401, {error: 'not_allowed'})
  const db = async (name, args) => {
    const r = await fetch(`${url}/rest/v1/rpc/${name}`, {method: 'POST', headers: {apikey: key, 'content-type': 'application/json'}, body: JSON.stringify({p_token: token, ...args}), signal: AbortSignal.timeout(8000)})
    if (!r.ok) throw Object.assign(Error('database'), {status: r.status})
    return r.status === 204 ? null : r.json()
  }
  const send = async alert => {
    if (!mail) return 'no_key'
    const body = JSON.stringify(compose(alert))
    try {
      const r = await fetch('https://api.resend.com/emails', {method: 'POST', headers: {authorization: 'Bearer ' + mail, 'content-type': 'application/json', 'idempotency-key': `lead-alert/${alert.id}/${await hash(body)}`}, body, signal: AbortSignal.timeout(10000)})
      if (r.ok) return null
      const name = (await r.json().catch(() => ({}))).name
      return /^[a-z_]{1,60}$/.test(name || '') ? name : 'http_' + r.status
    } catch { return 'no_answer' }
  }
  let sent = 0, failed = 0
  try {
    for (const alert of await db('alerts_claim')) {
      if (sent + failed) await new Promise(r => setTimeout(r, pause))
      const error = await send(alert)
      await db('alerts_done', {p_id: alert.id, p_error: error})
      error ? failed++ : sent++
      if (error) console.error('alert not sent:', error)      // the reason only, never the person's details
    }
  } catch (e) { return e.status === 401 ? answer(401, {error: 'not_allowed'}) : answer(502, {error: 'database', sent, failed}) }
  return answer(200, {sent, failed})
}
