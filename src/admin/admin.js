// Miqnaas Studio: sign-in, navigation and permissions. Screens load when they are opened.
import {createClient} from '@supabase/supabase-js'
import {supabaseKey, supabaseUrl} from '../config.js'
import {operations} from '../studio/operations.js'
import {env, forget, items} from './lib/env.js'
import {S, setTheme, setUi, theme, ui} from './lib/text.js'
import {fill, button, denied, empty, errorState, h, icon, iconButton, menu, skeleton} from './lib/ui.js'

const app = document.getElementById('app'), root = document.documentElement
root.lang = ui; root.dir = ui === 'ar' ? 'rtl' : 'ltr'; root.dataset.theme = theme()

const content = () => import('./screens/content.js'), system = () => import('./screens/system.js'), design = key => async () => (await import('./screens/design.js')).designScreen(key)
const list = kind => async () => (await content()).listScreen(kind)
// [address, permission, icon, Arabic, English, screen]
const map = [
  [S('عام', 'Overview'), [['', null, 'home', 'لوحة المعلومات', 'Dashboard', async () => (await import('./screens/overview.js')).overviewScreen()], ['approvals', 'content.read', 'check', 'طلبات النشر', 'Publishing requests', async () => (await import('./screens/connect.js')).approvalsScreen()]]],
  [S('المحتوى', 'Content'), [['page', 'content.read', 'page', 'الصفحات', 'Pages', list('page')], ['project', 'content.read', 'project', 'المشاريع', 'Projects', list('project')], ['service', 'content.read', 'service', 'الخدمات', 'Services', list('service')], ['article', 'content.read', 'article', 'المقالات', 'Articles', list('article')], ['client', 'content.read', 'client', 'العملاء', 'Clients', list('client')], ['testimonial', 'content.read', 'quote', 'آراء العملاء', 'Testimonials', list('testimonial')], ['member', 'content.read', 'team', 'الفريق', 'Team', list('member')], ['term', 'content.read', 'tag', 'التصنيفات والوسوم', 'Categories and tags', list('term')]]],
  [S('التصميم', 'Design'), [['builder', 'content.write', 'build', 'محرر الصفحات', 'Page builder', async id => (await import('./screens/builder.js')).builderScreen(id || (await items('page')).find(p => p.key === 'home')?.id)], ['section', 'design.write', 'library', 'مكتبة الأقسام', 'Section library', list('section')], ['template', 'design.write', 'template', 'القوالب', 'Templates', list('template')], ['theme', 'design.write', 'theme', 'هوية الموقع', 'Theme', design('theme')], ['header', 'design.write', 'header', 'رأس الموقع', 'Header', design('header')], ['footer', 'design.write', 'footer', 'التذييل', 'Footer', design('footer')], ['motion', 'settings.write', 'motion', 'الحركة والصوت', 'Motion and sound', async () => (await system()).motionScreen()]]],
  [S('الملفات', 'Assets'), [['media', 'content.read', 'media', 'مكتبة الوسائط', 'Media library', async () => (await import('./screens/media.js')).mediaScreen()]]],
  [S('التسويق', 'Marketing'), [['leads', 'leads.read', 'leads', 'طلبات المشاريع', 'Project requests', async id => (await import('./screens/leads.js')).leadsScreen(id)], ['form', 'settings.write', 'form', 'نموذج المشروع', 'Form settings', async () => (await system()).formScreen()], ['alerts', 'settings.write', 'mail', 'تنبيهات البريد', 'Email alerts', async () => (await import('./screens/alerts.js')).alertsScreen()], ['seo', 'content.read', 'seo', 'الظهور في البحث', 'SEO', async () => (await system()).seoScreen()], ['redirects', 'content.publish', 'link', 'التحويلات', 'Redirects', async () => (await import('./screens/redirects.js')).redirectsScreen()]]],
  [S('النظام', 'System'), [['users', 'users.manage', 'users', 'المستخدمون والأدوار', 'Users and roles', async () => (await system()).usersScreen()], ['log', 'audit.read', 'log', 'سجل النشاط', 'Activity log', async () => (await system()).logScreen()], ['versions', 'content.read', 'history', 'سجل النسخ', 'Version history', async () => (await system()).versionsScreen()], ['settings', 'content.read', 'settings', 'إعدادات الموقع', 'Website settings', async () => (await system()).siteScreen()], ['health', 'audit.read', 'eye', 'حالة النظام', 'System health', async () => (await system()).healthScreen()], ['integrations', 'content.read', 'build', 'التكاملات', 'Integrations', async () => (await system()).integrationsScreen()]]],
]
const routes = new Map([...map.flatMap(([, all]) => all.map(r => [r[0], r])), ['edit', ['edit', 'content.read', 'page', '', '', async (id, tab) => (await content()).editScreen(id, tab)]], ['account', ['account', null, 'users', 'حسابي', 'My account', async () => (await system()).accountScreen()]]])

// ---------------------------------------------------------------- shell
let main, nav, showing = 0, address = null, screen = null
function shell() {
  const links = map.map(([title, all]) => { const open = all.filter(([, need]) => !need || env.can(need)); return open.length && h('div.nav-group', h('p', title), ...open.map(([to, , ic, ar, en]) => h('a', {href: '#/' + to, data: {to}, title: S(ar, en)}, icon(ic), h('span', S(ar, en)), to === 'leads' ? h('b.count', {hidden: true}) : null))) })
  nav = h('nav.sidebar', {'aria-label': S('أقسام الاستوديو', 'Studio sections'), id: 'nav'}, h('a.brand', {href: '#/'}, h('b', 'miqnaas.'), h('span', 'Studio')), h('div.nav-scroll', links))
  main = h('main', {id: 'main', tabIndex: -1})
  const out = async () => { if (!env.leave || await env.leave()) env.db.auth.signOut({scope: 'local'}) }
  const toggle = iconButton(S('القائمة', 'Menu'), 'menu', () => { const on = root.classList.toggle(innerWidth > 1000 ? 'nav-small' : 'nav-open'); toggle.setAttribute('aria-expanded', String(on)) }, {'aria-controls': 'nav', 'aria-expanded': 'false'})
  fill(app, h('a.skip', {href: '#main', onclick: e => { e.preventDefault(); main.focus() }}, S('تخطَّ إلى المحتوى', 'Skip to content')), nav, h('div.scrim', {onclick: () => root.classList.remove('nav-open')}), h('div.frame', h('header.topbar', toggle, h('span.grow'), h('a.btn.ghost.wide-only', {href: '../', target: '_blank', rel: 'noopener'}, S('فتح الموقع', 'View site')), iconButton(S('تبديل المظهر', 'Switch appearance'), 'theme', () => setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark')), button(ui === 'ar' ? 'EN' : 'ع', async () => { if (!env.leave || await env.leave()) setUi(ui === 'ar' ? 'en' : 'ar') }, {kind: 'ghost', 'aria-label': ui === 'ar' ? 'English' : 'العربية'}), h('a.btn.ghost.wide-only', {href: '#/account'}, S('حسابي', 'Account')), button(S('خروج', 'Log out'), out, {kind: 'ghost wide-only'}), h('span.narrow-only', menu(S('الحساب', 'Account'), [[S('حسابي', 'My account'), () => env.go('#/account')], [S('فتح الموقع', 'View site'), () => open('../', '_blank', 'noopener')], [S('تسجيل الخروج', 'Log out of the studio'), out]], 'person'))), main))
  if (env.can('leads.read')) count()
}
const count = () => env.ops.count_leads({status: 'new'}).then(n => { const b = nav?.querySelector('.count'); if (b) { b.textContent = n; b.hidden = !n } }, () => {})
async function route() {
  if (!main) return
  if (address !== null && location.hash === address) return
  if (env.leave && !await env.leave()) { history.replaceState(null, '', address); return }
  if (!main) return                                              // signed out while the question was open
  address = location.hash
  const [name = '', ...rest] = (address.startsWith('#/') ? address.slice(2) : '').split('/'), found = routes.get(name), mine = ++showing
  screen?.leave?.(); screen = null
  root.classList.remove('nav-open'); root.classList.toggle('building', name === 'builder')
  nav.querySelectorAll('a[data-to]').forEach(a => a.dataset.to === name ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))
  document.title = (found && S(found[3], found[4]) ? S(found[3], found[4]) + ' · ' : '') + 'Miqnaas Studio'
  if (!found) return fill(main, empty(S('الصفحة غير موجودة', 'Page not found'), '', button(S('لوحة المعلومات', 'Dashboard'), () => env.go('#/'))))
  if (found[1] && !env.can(found[1])) return fill(main, denied())
  fill(main, skeleton(6))
  try { const node = await found[5](...rest.map(decodeURIComponent)); if (mine !== showing) { node.leave?.(); return } screen = node; fill(main, node); scrollTo(0, 0) } catch (e) { if (!e.code) console.error(e); if (mine === showing) fill(main, errorState(e, () => { address = null; route() })) }
  if (env.can('leads.read')) count()
}
addEventListener('hashchange', route)

// ---------------------------------------------------------------- sign-in
// Raising `showing` also retires a screen that is still loading: it must not draw into a studio that is gone.
const card = (...body) => { showing++; screen?.leave?.(); screen = null; main = nav = null; address = null; fill(app, h('main.login', h('p.brand', h('b', 'miqnaas.'), h('span', 'Studio')), ...body)) }
const field = (text, props) => h('label', text, h('input', {required: true, dir: 'ltr', ...props}))
const say = (node, text) => { node.textContent = text }
function login() {
  const error = h('p.error', {role: 'alert'}), go = button(S('تسجيل الدخول', 'Log in'), null, {type: 'submit', kind: 'primary'})
  card(h('h1', S('تسجيل الدخول', 'Log in')), h('form.form', {onsubmit: async e => {
    e.preventDefault(); go.disabled = true; say(error, '')
    const {error: bad} = await env.db.auth.signInWithPassword({email: e.target.elements.email.value.trim(), password: e.target.elements.password.value})
    go.disabled = false
    if (bad) say(error, bad.status === 400 ? S('البريد الإلكتروني أو كلمة المرور غير صحيحة.', 'The email or password is not correct.') : S('تعذّر تسجيل الدخول. حاول مرة أخرى.', 'Could not log in. Try again.'))
  }}, field(S('البريد الإلكتروني', 'Email'), {type: 'email', name: 'email', autocomplete: 'username'}), field(S('كلمة المرور', 'Password'), {type: 'password', name: 'password', autocomplete: 'current-password'}), error, go), button(S('نسيت كلمة المرور؟', 'Forgot your password?'), forgot, {kind: 'ghost'}))
}
function forgot() {
  const note = h('p', {role: 'status'}), go = button(S('إرسال رابط', 'Send link'), null, {type: 'submit', kind: 'primary'})
  card(h('h1', S('استعادة كلمة المرور', 'Reset your password')), h('form.form', {onsubmit: async e => {
    e.preventDefault(); go.disabled = true
    const {error} = await env.db.auth.resetPasswordForEmail(e.target.elements.email.value.trim(), {redirectTo: location.origin + location.pathname})
    go.disabled = false
    say(note, error ? S('تعذّر الإرسال الآن. حاول بعد دقائق.', 'Could not send now. Try again in a few minutes.') : S('إن كان البريد مسجلًا، فستصلك رسالة فيها رابط.', 'If this email has an account, a link is on its way.'))
  }}, field(S('البريد الإلكتروني', 'Email'), {type: 'email', name: 'email', autocomplete: 'username'}), note, go), button(S('رجوع', 'Back'), login, {kind: 'ghost'}))
}
function newPassword() {
  const error = h('p.error', {role: 'alert'}), go = button(S('حفظ', 'Save'), null, {type: 'submit', kind: 'primary'})
  card(h('h1', invited ? S('أهلًا بك، اختر كلمة مرورك', 'Welcome, choose your password') : S('كلمة مرور جديدة', 'New password')), h('form.form', {onsubmit: async e => {
    e.preventDefault()
    if (go.disabled || !recovering || !env.user) return
    const {password, confirmation} = e.target.elements
    say(error, '')
    if (password.value !== confirmation.value) return say(error, S('كلمتا المرور غير متطابقتين.', 'Passwords do not match.'))
    const mine = turn, user = env.user
    go.disabled = true
    try {
      const {error: bad} = await env.db.auth.updateUser({password: password.value})
      if (mine !== turn || !recovering) return
      if (bad) return say(error, S('تعذّر الحفظ. افتح الرابط من جديد أو اختر كلمة أقوى.', 'Could not save it. Open the link again or choose a stronger password.'))
      recovering = invited = false; history.replaceState(null, '', location.pathname); enter(user, true)
    } catch {
      if (mine === turn && recovering) say(error, S('تعذّر الحفظ. حاول مرة أخرى.', 'Could not save it. Try again.'))
    } finally { go.disabled = false }
  }}, field(S('كلمة المرور (10 أحرف على الأقل)', 'Password (at least 10 characters)'), {type: 'password', name: 'password', minLength: 10, autocomplete: 'new-password'}), field(S('تأكيد كلمة المرور', 'Confirm password'), {type: 'password', name: 'confirmation', minLength: 10, autocomplete: 'new-password'}), error, go), leave())
}
async function secondStep() {
  const mine = turn, error = h('p.error', {role: 'alert'}), {data} = await env.db.auth.mfa.listFactors(), factor = data?.totp?.find(x => x.status === 'verified')
  if (mine !== turn) return
  card(h('h1', S('رمز التحقق', 'Verification code')), h('form.form', {onsubmit: async e => {
    e.preventDefault()
    const {error: bad} = await env.db.auth.mfa.challengeAndVerify({factorId: factor?.id, code: e.target.elements.code.value.trim()})
    if (bad) say(error, S('الرمز غير صحيح.', 'The code is not correct.')); else enter(env.user, true)
  }}, field(S('الأرقام الستة من تطبيق المصادقة', 'Six digits from your authenticator app'), {name: 'code', inputMode: 'numeric', autocomplete: 'one-time-code', maxLength: 6}), error, button(S('متابعة', 'Continue'), null, {type: 'submit', kind: 'primary'})), leave())
  app.querySelector('input').focus()
}
const leave = () => button(S('تسجيل الخروج', 'Log out'), () => env.db.auth.signOut({scope: 'local'}), {kind: 'ghost'})
// Read before Supabase clears it from the address.
let invited = /[#&]type=invite/.test(location.hash), recovering = false, entered = null
/** The role comes from the database every time; nothing in the browser decides it. */
let turn = 0
async function enter(user, again) {
  if (recovering) return
  if (!again && user?.id === entered) return
  const mine = ++turn, over = () => mine !== turn                 // someone signed out or in while an answer was on its way
  entered = user?.id || null; env.user = user; env.leave = null; forget()
  if (!user) { env.role = null; env.permissions = []; return login() }
  card(skeleton(3))
  try {
    const access = await env.ops.get_access(); if (over()) return
    if (access.needs_mfa) return secondStep()
    if (!access.role) return card(denied(), leave())
    env.role = access.role; env.permissions = access.permissions
    const asked = new URLSearchParams(location.search).get('authorization_id')
    if (asked) { const {consentCard} = await import('./screens/connect.js'); if (over()) return; return card(...consentCard(asked, leave())) }
    shell(); route()
  } catch (e) { if (!over()) card(errorState(e, () => enter(user, true)), leave()) }
}

if (top !== self) app.textContent = S('افتح الاستوديو في نافذته الخاصة.', 'Open the studio in its own window.')      // Pages cannot send frame-ancestors
else if (!supabaseUrl || !supabaseKey) card(empty(S('لم يتم ربط قاعدة البيانات بعد.', 'The database is not connected yet.')))
else {
  env.db = createClient(supabaseUrl, supabaseKey); env.ops = operations(env.db)
  env.db.auth.onAuthStateChange((event, session) => {
    // Supabase asks that no other call is awaited inside this callback.
    setTimeout(() => {
      if (event === 'SIGNED_OUT') { recovering = invited = false; return enter(null, true) }
      if (recovering) {
        if (!session || session.user.id !== env.user?.id) { recovering = invited = false; enter(session?.user ?? null, true) }
        return
      }
      if (session && (event === 'PASSWORD_RECOVERY' || invited)) {
        ++turn; recovering = true; entered = null; env.user = session.user; newPassword()
      } else enter(session?.user ?? null)
    })
  })
}
