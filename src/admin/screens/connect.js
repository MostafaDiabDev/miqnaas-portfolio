// People approving what others ask to publish, and Miqnaas AI Connect: who is connected, with what, and how to end it.
import {onServer} from '../../config.js'
import {env, team} from '../lib/env.js'
import {compare, refreshSite} from '../lib/publish.js'
import {S, pick, problem, when} from '../lib/text.js'
import {act, badge, button, confirmBox, dialogBox, drawer, empty, fill, h, heading, later, table, tabs, toast} from '../lib/ui.js'
import {areaOf} from '../../studio/operations.js'
import {open} from './content.js'
import {sentence} from './overview.js'

const stateOf = r => ({pending: badge(S('ينتظر قرارك', 'Waiting for you'), 'changed'), approved: badge(S('معتمد حتى ', 'Approved until ') + when(r.expires_at), 'live'), published: badge(S('نُشر', 'Published'), 'live'), rejected: badge(S('مرفوض', 'Rejected')), revoked: badge(S('أُلغي الاعتماد', 'Approval withdrawn')), expired: badge(S('انتهت المدة', 'Expired')), superseded: badge(S('تغيّرت المسودة بعده', 'Draft changed since'))})[r.state]
const verdicts = {approve: S('تم الاعتماد لمدة 15 دقيقة ولمرة واحدة.', 'Approved for 15 minutes, once.'), reject: S('تم الرفض.', 'Rejected.'), revoke: S('أُلغي الاعتماد.', 'Approval withdrawn.')}
export function approvalsScreen() {
  const body = h('div'), load = () => fill(body, later(async () => {
    const [list, people] = await Promise.all([env.ops.list_requests(), team()])
    if (!list.length) return empty(S('لا توجد طلبات نشر', 'No publishing requests'), S('تظهر هنا طلبات المحررين والمساعدات المتصلة.', 'Requests from editors and connected assistants appear here.'))
    return h('ul.requests', ...list.map(r => h('li.card', {data: {state: r.state}}, h('div.row', h('b', pick(r.title)), h('span.note', S(`نسخة ${r.version}`, `version ${r.version}`)), stateOf(r)),
      h('p.note', [r.client ? S(`طلبه ${r.client} نيابة عن `, `Asked by ${r.client} for `) : S('طلبه ', 'Asked by '), people.get(r.requested_by)?.name || '—', ' · ', when(r.created_at)]), r.note && h('p', {dir: 'auto'}, r.note), h('div.row', ...actions(r)))))
  }))
  const decide = (r, d) => act(null, () => env.ops.decide_request(r.id, d), verdicts[d]).then(load)
  function actions(r) {
    if (!['pending', 'approved'].includes(r.state)) return [button(S('فتح العنصر', 'Open item'), async () => open(await env.ops.get_item(r.item_id)), {kind: 'ghost'})]
    const may = env.can(areaOf(r.kind) + '.publish')
    return [button(S('عرض التغييرات', 'See changes'), async e => { const x = await act(e.currentTarget, () => env.ops.get_item(r.item_id)); if (!x) return; if (x.version !== r.version) { toast(S('تغيّرت المسودة بعد الطلب.', 'The draft changed after this request.'), 'bad'); return load() } const {data} = await env.db.from('published_content').select('data').eq('item_id', r.item_id), {media, ...live} = data?.[0]?.data || {}; compare(live, x.draft) }, {kind: 'ghost'}),
      onServer ? button(S('معاينة', 'Preview'), async e => { const page = window.open('', '_blank'); const p = await act(e.currentTarget, async () => env.ops.share_preview(await env.ops.get_item(r.item_id), 15)); if (p && page) page.location = new URL(`../preview/${p.token}/`, location.href).href; else page?.close() }, {kind: 'ghost'}) : null,
      may && r.state === 'pending' && r.client && button(S('اعتماد هذه النسخة', 'Approve this version'), async () => { if (await confirmBox(S('اعتماد هذه النسخة؟', 'Approve this version?'), S(`يستطيع ${r.client} نشر النسخة ${r.version} مرة واحدة خلال 15 دقيقة. أي تعديل يلغي الاعتماد.`, `${r.client} may publish version ${r.version} once within 15 minutes. Any change cancels it.`), {yes: S('اعتماد', 'Approve')})) decide(r, 'approve') }, {kind: 'primary'}),
      may && button(S('نشر الآن', 'Publish now'), async () => { if (!await confirmBox(S('نشر هذه النسخة؟', 'Publish this version?'), S('تظهر للزوار فورًا.', 'Visitors see it right away.'), {yes: S('نشر', 'Publish')})) return; await act(null, async () => { const x = await env.ops.get_item(r.item_id); await env.ops.publish_revision({...x, version: r.version}); await refreshSite() }, S('تم النشر.', 'Published.')); load() }, {kind: r.client ? 'ghost' : 'primary'}),
      may && r.state === 'pending' && button(S('رفض', 'Reject'), () => decide(r, 'reject'), {kind: 'ghost'}), may && r.state === 'approved' && button(S('إلغاء الاعتماد', 'Withdraw approval'), () => decide(r, 'revoke'), {kind: 'danger'})].filter(Boolean)
  }
  load()
  return h('div', heading(S('طلبات النشر', 'Publishing requests'), {text: S('الاعتماد يخص نسخة واحدة بعينها ولمرة واحدة.', 'An approval is for one exact version, and works once.')}), body)
}

// ---------------------------------------------------------------- AI Connect
export const scopes = () => ({
  'content:read': [S('قراءة الصفحات والمشاريع والمقالات', 'Read pages, projects and articles'), 'content.read'], 'design:read': [S('قراءة الهوية والرأس والتذييل', 'Read theme, header and footer'), 'content.read'], 'media:read': [S('رؤية مكتبة الوسائط', 'See the media library'), 'content.read'], 'seo:read': [S('قراءة بيانات البحث', 'Read search details'), 'content.read'],
  'content:draft': [S('إنشاء المسودات وتعديلها', 'Create and edit drafts'), 'content.write'], 'seo:draft': [S('تعديل بيانات البحث في المسودات', 'Edit search details in drafts'), 'content.write'], 'design:draft': [S('تعديل مسودة الهوية والرأس والتذييل والحركة', 'Edit drafts of theme, header, footer and motion'), 'design.write'],
  'publish:request': [S('طلب النشر منك', 'Ask you to publish'), 'content.write'], 'publish:approve': [S('نشر نسخة اعتمدتها أنت أولًا', 'Publish a version you approved first'), 'content.publish'],
})
const copyBox = text => h('div.row', h('code', {dir: 'ltr'}, text), button(S('نسخ', 'Copy'), async () => { await navigator.clipboard.writeText(text); toast(S('تم النسخ.', 'Copied.'), 'good') }, {kind: 'ghost'}))
const steps = {
  claude: () => [S('في Claude افتح الإعدادات ثم الموصلات (Settings، Connectors).', 'In Claude, open Settings, then Connectors.'), S('اختر إضافة موصل مخصص والصق العنوان أعلاه.', 'Choose to add a custom connector and paste the address above.'), S('سجّل الدخول هنا واختر الأذونات ثم اضغط سماح.', 'Log in here, choose the permissions and allow.')],
  chatgpt: () => [S('في ChatGPT افتح الإعدادات ثم الموصلات وفعّل وضع المطور. قد تحتاج خطة مدفوعة أو موافقة مسؤول مساحة العمل.', 'In ChatGPT, open Settings, then Connectors, and turn on developer mode. A paid plan or your workspace admin may be needed.'), S('أنشئ موصلًا جديدًا والصق العنوان أعلاه واختر OAuth.', 'Create a new connector, paste the address above and choose OAuth.'), S('سجّل الدخول هنا واختر الأذونات ثم اضغط سماح.', 'Log in here, choose the permissions and allow.')],
}
export function connectPanel() {
  const body = h('div'), load = () => fill(body, later(async () => {
    const [s, people] = await Promise.all([env.ops.ai_status(), team()]), live = s.connections.filter(c => !c.revoked_at && new Date(c.expires_at) > new Date()), used = live.some(c => c.last_used_at)
    if (!s.endpoint) return h('p', badge(S('غير مفعّل', 'Not switched on')), ' ', S('يعمل بعد تشغيل الخادم الجديد وتفعيل تسجيل الدخول للتطبيقات في Supabase.', 'Works once the new server is running and sign-in for applications is turned on in Supabase.'))
    const how = h('ol.steps'), show = k => fill(how, ...steps[k]().map(x => h('li', x)))
    show('claude')
    return [h('p', used ? badge(S('متصل', 'Connected'), 'live') : live.length ? badge(S('تمت الموافقة، ولم يُستخدم بعد', 'Approved, not used yet'), 'draft') : badge(S('جاهز، لا يوجد اتصال', 'Ready, nothing connected'), 'draft')), copyBox(s.endpoint),
      h('h3', S('ربط مساعد', 'Connect an assistant')), tabs([['claude', 'Claude'], ['chatgpt', 'ChatGPT']], 'claude', show, S('التطبيق', 'Application')), how,
      h('h3', S('الاتصالات', 'Connections')), s.connections.length ? table([[S('التطبيق', 'Application'), c => [h('b', c.client || '—'), h('small.block', {dir: 'ltr'}, c.host)], 'main'], ...(s.all ? [[S('الحساب', 'Account'), c => people.get(c.user_id)?.name || '—']] : []), [S('الأذونات', 'Permissions'), c => button(String(c.scopes.length), () => dialogBox(S('الأذونات', 'Permissions'), h('ul.lines', ...c.scopes.map(x => h('li', scopes()[x]?.[0] || x)))), {kind: 'ghost', 'aria-label': S('عرض الأذونات', 'View permissions')})],
        [S('أُنشئ', 'Created'), c => h('small', when(c.created_at))], [S('آخر استخدام', 'Last used'), c => h('small', when(c.last_used_at) || S('لم يُستخدم', 'Never'))], [S('الحالة', 'Status'), c => c.revoked_at ? badge(S('أُلغي', 'Revoked')) : new Date(c.expires_at) <= new Date() ? badge(S('انتهى', 'Expired')) : h('small', S('حتى ', 'Until ') + when(c.expires_at))],
        ['', c => h('div.row', button(S('السجل', 'History'), () => history(c, people), {kind: 'ghost'}), !c.revoked_at && button(S('إلغاء', 'Revoke'), async () => { if (await confirmBox(S('إلغاء هذا الاتصال؟', 'Revoke this connection?'), S('يتوقف فورًا. للعودة يجب ربطه من جديد.', 'It stops at once. To return it must be connected again.'), {yes: S('إلغاء الاتصال', 'Revoke'), danger: true})) { await act(null, () => end(c), S('توقف الاتصال.', 'The connection has ended.')); load() } }, {kind: 'danger'}))]], s.connections, {label: S('الاتصالات', 'Connections')}) : empty(S('لا توجد اتصالات', 'No connections')),
      live.some(c => c.mine) && button(S('إلغاء كل اتصالاتي', 'Revoke all my connections'), async () => { if (await confirmBox(S('إلغاء كل اتصالاتك؟', 'Revoke all your connections?'), '', {yes: S('إلغاء الكل', 'Revoke all'), danger: true})) { await act(null, async () => { await env.ops.ai_revoke(); await Promise.all(live.filter(c => c.mine).map(c => env.db.auth.oauth.revokeGrant({clientId: c.client_id}).catch(() => {}))) }, S('توقفت كل اتصالاتك.', 'All your connections have ended.')); load() } }, {kind: 'danger'})]
  }))
  // Ours first: it works even if Supabase does not answer. Theirs then deletes the tokens too.
  const end = async c => { await env.ops.ai_revoke(c.id); if (c.mine) await env.db.auth.oauth.revokeGrant({clientId: c.client_id}).catch(() => {}) }
  const history = (c, people) => drawer(S('سجل ', 'History of ') + (c.client || ''), later(async () => { const list = await env.ops.ai_history(c.id); return list.length ? h('ul.lines', ...list.map(e => h('li', h('span', sentence({...e, actor: c.user_id, client: c.client}, people)), h('small', when(e.at))))) : empty(S('لا توجد عمليات بعد', 'Nothing yet')) }))
  load()
  return h('section.card', h('h2', 'Miqnaas AI Connect'), h('p.note', S('يعمل ChatGPT أو Claude من تطبيقه على مسودات موقعك، بصلاحياتك أو أقل. لا يرى طلبات العملاء، ولا ينشر شيئًا قبل اعتمادك.', 'ChatGPT or Claude works on your site’s drafts from its own app, with your permissions or fewer. It cannot see client requests and publishes nothing you have not approved.')), body)
}
/** Shown when an application sends someone here to give it access. */
export function consentCard(id, leave) {
  const body = h('div'), names = scopes(), local = host => ['localhost', '127.0.0.1'].includes(host)
  fill(body, later(async () => {
    const [{data: d, error}, status] = await Promise.all([env.db.auth.oauth.getAuthorizationDetails(id), env.ops.ai_status()])
    if (error) return empty(S('انتهى هذا الطلب', 'This request has ended'), S('ابدأ الربط من جديد من التطبيق.', 'Start again from the application.'))
    if (!d.client) { location.assign(d.redirect_url); return null }                                          // agreed before; our own list still decides what it may do
    const host = new URL(d.redirect_uri).hostname, name = d.client.name || S('تطبيق', 'Application')
    if (!status.endpoint || !status.hosts.includes(host)) return [empty(S('هذا التطبيق غير مسموح', 'This application is not allowed'), `${name} · ${host}`), button(S('رفض', 'Deny'), () => env.db.auth.oauth.denyAuthorization(id), {kind: 'primary'})]
    const offered = Object.entries(names).filter(([, [, need]]) => env.can(need)), picks = offered.map(([k, [text]]) => h('label.switch', h('input', {type: 'checkbox', value: k, checked: k !== 'publish:approve'}), h('span', text))), days = h('select', {'aria-label': S('المدة', 'Duration')}, ...[30, 90, 180].map(n => h('option', {value: n, selected: n === 90}, S(`${n} يومًا`, `${n} days`))))
    return [h('p', h('b', name), ' ', S('يطلب العمل على موقع مقناص باسمك.', 'wants to work on the Miqnaas site as you.')), h('dl.facts', h('dt', S('سيعود بك إلى', 'It returns you to')), h('dd', {dir: 'ltr'}, host), h('dt', S('حسابك', 'Your account')), h('dd', {dir: 'ltr'}, env.user.email)), local(host) && h('p.note.warn', S('هذا تطبيق على جهاز. وافق فقط إن كنت أنت من بدأ الربط الآن.', 'This is an app on a computer. Allow it only if you started this yourself just now.')),
      h('fieldset', h('legend', S('ما يستطيع فعله', 'What it may do')), ...picks), h('label', S('ينتهي بعد', 'Ends after'), days), h('p.note', S('لا يصل إلى طلبات العملاء أو المستخدمين أو الإعدادات. ويمكنك إلغاؤه في أي وقت من التكاملات.', 'It never reaches client requests, users or settings. You can revoke it at any time under Integrations.')),
      h('div.row', button(S('سماح', 'Allow'), e => act(e.currentTarget, async () => {
        const chosen = picks.map(p => p.querySelector('input')).filter(i => i.checked).map(i => i.value), made = await env.ops.ai_connect({client: d.client.id, name, host, scopes: chosen, days: Number(days.value)}), {error: bad} = await env.db.auth.oauth.approveAuthorization(id)
        if (bad) { await env.ops.ai_revoke(made); throw bad }
      }), {kind: 'primary'}), button(S('رفض', 'Deny'), e => act(e.currentTarget, () => env.db.auth.oauth.denyAuthorization(id)), {kind: 'ghost'}))]
  }, 4))
  return [h('h1', S('ربط مساعد', 'Connect an assistant')), body, leave]
}
export {problem}
