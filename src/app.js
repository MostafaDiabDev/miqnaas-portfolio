import {supabaseKey, supabaseUrl} from './config.js'

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)]
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches

const projects = $$('#gallery .project').map(b => ({title: b.querySelector('.title').textContent, text: b.dataset.text, image: b.querySelector('img').getAttribute('src')}))
const goals = $$('.options button').map(b => ({name: b.textContent, plan: b.dataset.plan, image: b.dataset.image}))

// --- menu ---
const toggle = $('#toggle'), nav = $('#menu')
function menu(open) { nav.classList.toggle('open', open); toggle.setAttribute('aria-expanded', open) }
toggle.onclick = () => menu(!nav.classList.contains('open'))
nav.onclick = e => { if (e.target.closest('a')) menu(false) }
addEventListener('keydown', e => { if (e.key === 'Escape' && nav.classList.contains('open')) { menu(false); toggle.focus() } })
addEventListener('pointerdown', e => { if (!e.target.closest('header')) menu(false) }, {passive: true})

// --- dialog ---
const modal = $('dialog'), article = modal.querySelector('article')
function show(html) {
  article.innerHTML = html
  article.querySelector('h2').id = 'dialog-title'
  if (!modal.open) modal.showModal()
  modal.scrollTop = 0
}
modal.querySelector('.close').onclick = () => modal.close()
modal.onclick = e => { if (e.target === modal) modal.close() }

function openProject(i) {
  const p = projects[i]
  show(`<h2>${p.title}</h2><img src="${p.image}" alt="" width="1536" height="1024"><p>${p.text}</p><button type="button" class="pill">ابدأ مشروعًا مشابهًا</button>`)
  article.querySelector('.pill').onclick = () => {
    modal.close(); choose(i === 1 ? 1 : 0)
    $('#finder').scrollIntoView({behavior: reduced ? 'auto' : 'smooth'})
  }
}
$$('#gallery .project').forEach((b, i) => { b.onclick = () => openProject(i) })

// --- filters ---
const filters = $$('.filters button'), cards = $$('#gallery .project')
filters.forEach((b, i) => {
  b.onclick = () => {
    filters.forEach(x => x.setAttribute('aria-pressed', x === b))
    cards.forEach((c, j) => { c.hidden = i > 0 && j !== i - 1; c.classList.add('in') })
    if (!reduced) cards.filter(c => !c.hidden).forEach((c, j) => c.animate([{opacity: 0, transform: 'translateY(24px)'}, {opacity: 1, transform: 'none'}], {duration: 700, delay: j * 80, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards'}))
  }
})

// --- project finder ---
let selected = 0
const options = $$('.options button'), match = $('#match')
function choose(i) {
  selected = i
  options.forEach((x, j) => x.setAttribute('aria-pressed', i === j))
  match.querySelector('img').src = goals[i].image
  match.querySelector('.plan').textContent = goals[i].plan
  if (!reduced) match.animate([{opacity: .2, transform: 'translateY(12px)'}, {opacity: 1, transform: 'none'}], {duration: 500, easing: 'cubic-bezier(.2,.7,.2,1)'})
}
options.forEach((b, i) => { b.onclick = () => choose(i) })

const setting = name => $(`meta[name="enquiry-${name}"]`)?.content.trim() || ''
const endpoint = setting('endpoint'), email = setting('email')
const database = Boolean(supabaseUrl && supabaseKey)

// The dashboard's database comes first; the form service is only used until it is connected.
function deliver(data) {
  const post = (url, headers, body) => fetch(url, {method: 'POST', headers: {'Content-Type': 'application/json', Accept: 'application/json', ...headers}, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)})
  if (!database) return post(endpoint, {}, data)
  return post(supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/send_message', {apikey: supabaseKey},
    {sender_name: data.name, sender_email: data.email, project_goal: data.goal, body: data.message, trap: data._gotcha})
}

function finished(title, text) {
  show(`<h2>${title}</h2><p>${text}</p><button type="button" class="pill">العودة للموقع</button>`)
  const back = article.querySelector('.pill')
  back.onclick = () => modal.close()
  back.focus()
}
function mailto(data) {
  const body = `الاسم: ${data.name}\nالبريد الإلكتروني: ${data.email}\nالهدف: ${data.goal}\n\n${data.message}`
  return `mailto:${email}?subject=${encodeURIComponent('طلب مشروع: ' + data.goal)}&body=${encodeURIComponent(body)}`
}
function brief() {
  const demo = !database && !endpoint && !email
  show(`<h2>${goals[selected].plan}</h2><form>${demo ? '<p>تجربة فقط، لن يتم إرسال أو حفظ البيانات.</p>' : ''}
<label>الاسم<input required name="name" autocomplete="name" maxlength="120"></label>
<label>البريد الإلكتروني<input required type="email" name="email" autocomplete="email" dir="ltr" maxlength="200"></label>
<label>تفاصيل المشروع<textarea name="message" rows="3" maxlength="1500"></textarea></label>
<input class="trap" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">
<p class="status" role="alert" hidden></p>
<button class="pill">${demo ? 'تأكيد الطلب التجريبي' : 'إرسال الطلب'}</button></form>`)
  const form = article.querySelector('form'), button = form.querySelector('.pill'), status = form.querySelector('.status')
  form.onsubmit = async e => {
    e.preventDefault()
    const data = {...Object.fromEntries(new FormData(form)), goal: goals[selected].name}
    data._subject = `طلب مشروع: ${data.goal}`
    if (demo) return finished('اكتملت تجربة الطلب', `${data.goal} — لم تُرسل أي بيانات.`)
    if (!database && !endpoint) {
      location.href = mailto(data)
      return finished('أكمل الإرسال من بريدك', 'جهّزنا لك رسالة في تطبيق البريد. اضغط إرسال هناك ليصلنا طلبك.')
    }
    button.disabled = true; status.hidden = true
    try {
      const response = await deliver(data)
      const reply = await response.json().catch(() => ({}))
      const invalid = reply.message === 'invalid_email' || reply.errors?.some(x => x.field === 'email')
      if (invalid) {
        status.textContent = 'تحقّق من البريد الإلكتروني وحاول مرة أخرى.'
        status.hidden = false; button.disabled = false
        return form.querySelector('[name=email]').focus()
      }
      if (!response.ok || String(reply.success ?? true) === 'false') throw Error(response.status)
      if (form.isConnected) finished('وصلنا طلبك', 'شكرًا لك، سنتواصل معك عبر البريد الإلكتروني.')
    } catch {
      // Keep what was typed, so nobody has to write it twice.
      status.textContent = 'تعذّر إرسال الطلب. تحقّق من الاتصال وحاول مرة أخرى.'
      status.hidden = false; button.disabled = false
    }
  }
}
$$('[data-brief]').forEach(b => { b.onclick = brief })

// --- reveals: one easing, one distance, a short stagger between siblings ---
if (!reduced) {
  const seen = new IntersectionObserver(entries => {
    entries.filter(e => e.isIntersecting).forEach((e, i) => {
      e.target.style.setProperty('--d', i * 70 + 'ms'); e.target.classList.add('in'); seen.unobserve(e.target)
    })
  }, {rootMargin: '0px 0px -8% 0px'})
  $$('.reveal').forEach(n => seen.observe(n))
  import('./cinema.js').then(m => m.cinema({projects, openProject})).catch(e => {
    document.documentElement.classList.add('static')   // plain hero, no scroll track
    console.warn('Miqnaas: static hero', e)
  })
}
