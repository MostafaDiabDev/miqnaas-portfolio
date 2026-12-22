import {createClient} from '@supabase/supabase-js'
import {supabaseKey, supabaseUrl} from '../config.js'
import {settingsPage} from './settings.js'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const PAGE = 50, REFRESH = 30000
const views = ['login', 'notice', 'inbox']
const show = id => views.forEach(v => { $('#' + v).hidden = v !== id })
const dates = new Intl.DateTimeFormat('ar', {dateStyle: 'medium', timeStyle: 'short', numberingSystem: 'latn'})

// Everything a visitor typed is written as text, never as HTML.
function make(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...children)
  return node
}
function notice(text, canLogout = false) {
  $('#notice .text').textContent = text
  $('#notice [data-logout]').hidden = !canLogout
  show('notice')
}

if (!supabaseUrl || !supabaseKey) notice('لم يتم ربط لوحة الرسائل بقاعدة البيانات بعد.')
else start(createClient(supabaseUrl, supabaseKey))

function start(db) {
  let rows = [], status = '', term = '', open = null, limit = PAGE, request = 0, timer = 0, user = null

  const panel = settingsPage(db, $('#settings'))
  const views = $$('[data-view]')
  function view(name) {
    views.forEach(b => b.setAttribute('aria-pressed', b.dataset.view === name))
    $('#messages').hidden = name !== 'messages'; $('#settings').hidden = name !== 'settings'
    if (name === 'settings') panel.open(); else panel.quiet()
  }
  views.forEach(b => { b.onclick = () => view(b.dataset.view) })

  // --- session ---
  const form = $('#login form'), loginError = form.querySelector('.error')
  form.onsubmit = async e => {
    e.preventDefault()
    const button = form.querySelector('button')
    button.disabled = true; loginError.textContent = ''
    const {error} = await db.auth.signInWithPassword({email: form.elements.email.value.trim(), password: form.elements.password.value})
    button.disabled = false
    if (error) loginError.textContent = error.status === 400 ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : 'تعذّر تسجيل الدخول. حاول مرة أخرى.'
    else form.reset()
  }
  $$('[data-logout]').forEach(b => { b.onclick = () => db.auth.signOut({scope: 'local'}) })
  db.auth.onAuthStateChange((event, session) => {
    // Supabase asks that no other call is awaited inside this callback.
    setTimeout(() => enter(session?.user ?? null), 0)
  })
  async function enter(next) {
    if (next?.id === user?.id && (next || !$('#login').hidden)) return
    user = next
    clearInterval(timer)
    view('messages')
    if (!user) {
      rows = []; open = null; request++
      $('#list').replaceChildren(); detail()
      document.title = 'رسائل مقناص'
      return show('login')
    }
    show('inbox')
    await load()
    timer = setInterval(() => { if (!document.hidden) load() }, REFRESH)
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && user) load() })

  // --- data ---
  const problem = text => { $('#problem').textContent = text }
  async function load() {
    const mine = ++request
    let query = db.from('messages').select('*', {count: 'exact'}).order('created_at', {ascending: false}).range(0, limit - 1)
    if (status) query = query.eq('status', status)
    const words = term.replace(/[,()%*\\"]/g, ' ').trim()
    if (words) query = query.or(['name', 'email', 'goal', 'message'].map(c => `${c}.ilike."%${words}%"`).join())
    const [result, fresh] = await Promise.all([query, db.from('messages').select('id', {count: 'exact', head: true}).eq('status', 'new')])
    if (mine !== request || !user) return
    if (result.error) return problem('تعذّر تحميل الرسائل. تحقّق من الاتصال وحاول مرة أخرى.')
    problem('')
    rows = result.data
    $('#more').hidden = result.count <= rows.length
    if (!fresh.error) counter(fresh.count)
    // An account that is not on the admin list sees an empty table: say so.
    $('#empty').hidden = rows.length > 0
    $('#empty').textContent = status || words ? 'لا توجد رسائل مطابقة.' : 'لا توجد رسائل بعد. إن كنت تتوقع رسائل، فتأكد من إضافة حسابك إلى قائمة المشرفين.'
    list()
  }
  function counter(n) {
    $('#count').hidden = !n; $('#count').textContent = n
    document.title = (n ? `(${n}) ` : '') + 'رسائل مقناص'
  }
  async function change(row, next) {
    const {data, error} = await db.from('messages').update({status: next}).eq('id', row.id).select('id')
    if (error || !data.length) { problem('تعذّر حفظ التغيير. حاول مرة أخرى.'); return false }
    row.status = next
    load()
    return true
  }

  // --- list and message ---
  function list() {
    const focused = document.activeElement?.dataset?.id
    $('#list').replaceChildren(...rows.map(row => {
      const button = make('button', {type: 'button', className: row.status, onclick: () => select(row)},
        make('strong', {textContent: row.name}), make('time', {dateTime: row.created_at, textContent: dates.format(new Date(row.created_at))}),
        make('span', {textContent: [row.goal, row.message].filter(Boolean).join(' · ')}))
      button.dataset.id = row.id
      if (row.status === 'new') button.setAttribute('aria-label', `رسالة جديدة من ${row.name}`)
      button.setAttribute('aria-current', row.id === open?.id)
      return make('li', {}, button)
    }))
    if (focused) $(`#list [data-id="${CSS.escape(focused)}"]`)?.focus()
  }
  function select(row) {
    open = {...row}
    document.body.classList.add('reading')
    if (open.status === 'new') { open.status = 'read'; change(row, 'read') }
    list(); detail()
  }
  function close() {
    const id = open?.id
    open = null
    document.body.classList.remove('reading')
    list(); detail()
    if (id) $(`#list [data-id="${CSS.escape(id)}"]`)?.focus()
  }
  function detail() {
    const pane = $('#detail')
    if (!open) { document.body.classList.remove('reading'); return pane.replaceChildren(make('p', {className: 'hint', textContent: 'اختر رسالة لقراءتها.'})) }
    const row = open, more = row.details || {}, archived = row.status === 'archived'
    const english = more.language === 'en'
    const reply = `mailto:${encodeURIComponent(row.email)}?subject=${encodeURIComponent((english ? 'Miqnaas: ' : 'مقناص: ') + (row.goal || (english ? 'your project' : 'طلبك')))}&body=${encodeURIComponent(english ? `Hello ${row.name},\n\n` : `مرحبًا ${row.name}،\n\n`)}`
    const act = (text, className, fn) => make('button', {type: 'button', textContent: text, className, onclick: async e => { e.target.disabled = true; await fn(); e.target.disabled = false }})
    pane.replaceChildren(
      make('button', {type: 'button', className: 'quiet back', textContent: 'رجوع إلى القائمة', onclick: close}),
      make('h2', {textContent: row.name}),
      make('p', {className: 'meta'}, make('bdi', {textContent: row.email}), ' · ', dates.format(new Date(row.created_at))),
      ...(row.goal ? [make('p', {className: 'goal', textContent: row.goal})] : []),
      make('dl', {className: 'answers'}, ...[['scope', 'الاحتياج'], ['timeline', 'موعد الإطلاق'], ['budget', 'الميزانية'], ['company', 'الشركة']].filter(([k]) => more[k])
        .flatMap(([k, name]) => [make('dt', {textContent: name}), make('dd', {dir: 'auto', textContent: more[k]})])),
      make('p', {className: 'body', dir: 'auto', textContent: row.message || 'لم يكتب المرسل تفاصيل.'}),
      make('div', {className: 'actions'},
        make('a', {className: 'primary', href: reply, textContent: 'الرد بالبريد'}),
        act(archived ? 'إعادة إلى المقروءة' : 'أرشفة', 'quiet', async () => { if (await change(row, archived ? 'read' : 'archived')) detail() }),
        ...(archived ? [] : [act('تعيين كجديدة', 'quiet', async () => { if (await change(row, 'new')) close() })]),
        act('حذف', 'quiet danger', async () => {
          if (!confirm(`حذف رسالة ${row.name} نهائيًا؟`)) return
          const {data, error} = await db.from('messages').delete().eq('id', row.id).select('id')
          if (error || !data.length) return problem('تعذّر حذف الرسالة. حاول مرة أخرى.')
          close(); load()
        })))
  }

  // --- tools ---
  const tabs = $$('.tabs button')
  tabs.forEach(b => { b.onclick = () => { status = b.dataset.status; limit = PAGE; tabs.forEach(x => x.setAttribute('aria-pressed', x === b)); load() } })
  let typing = 0
  $('#search').oninput = e => { clearTimeout(typing); typing = setTimeout(() => { term = e.target.value; limit = PAGE; load() }, 250) }
  $('#more').onclick = () => { limit += PAGE; load() }
}
