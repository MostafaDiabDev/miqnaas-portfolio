// The guided brief: five short steps in one form, sent to the dashboard.
import {supabaseKey, supabaseUrl} from './config.js'
import {lang, t} from './i18n.js'

const make = (tag, props = {}, ...children) => { const n = Object.assign(document.createElement(tag), props); n.append(...children); return n }

function send(data) {
  const body = {sender_name: data.name, sender_email: data.email, project_goal: data.goal, body: data.message, trap: data.trap,
    answers: {request_id: data.request, scope: data.scope, timeline: data.timeline, budget: data.budget, company: data.company, language: lang}}
  return fetch(supabaseUrl.replace(/\/$/, '') + '/rest/v1/rpc/send_enquiry', {method: 'POST',
    headers: {'Content-Type': 'application/json', apikey: supabaseKey}, body: JSON.stringify(body), signal: AbortSignal.timeout(15000)})
}

/** Fills `host` with the brief. `form` comes from readForm(); `chosen` is the goal picked on the page. */
export function brief(host, {form: config, chosen, close, cue, preview = false}) {
  const own = list => list.map(x => x[lang] || x.ar), request = crypto.randomUUID()     // one id per brief: a retry is stored once
  const choices = (name, type, list, picked = -1) => make('div', {className: 'picks'}, ...list.map((text, i) =>
    make('label', {}, make('input', {type, name, value: text, checked: i === picked}), make('span', {textContent: text}))))
  const field = (text, props, tag = 'input') => make('label', {className: 'field'}, text, make(tag, props))
  const step = (title, hint, ...rest) => make('fieldset', {}, make('legend', {}, make('span', {tabIndex: -1, textContent: title})), ...(hint ? [make('p', {className: 'hint', textContent: hint})] : []), ...rest)

  const steps = [
    step(t('ما هدفك الأول؟'), '', choices('goal', 'radio', own(config.goals), chosen < config.goals.length ? chosen : -1)),
    step(t('ماذا تحتاج؟'), t('اختر كل ما ينطبق.'), choices('scope', 'checkbox', own(config.scopes))),
    step(t('متى تريد الإطلاق؟'), '', choices('timeline', 'radio', own(config.timelines))),
    step(t('ما الميزانية المتوقعة؟'), t('تساعدنا على اقتراح ما يناسبك.'), choices('budget', 'radio', own(config.budgets))),
    step(t('كيف نتواصل معك؟'), '', make('div', {className: 'fields'},
      field(t('الاسم'), {name: 'name', required: true, autocomplete: 'name', maxLength: 120}),
      field(t('البريد الإلكتروني'), {name: 'email', type: 'email', required: true, autocomplete: 'email', maxLength: 200, dir: 'ltr'}),
      ...(config.company === 'hidden' ? [] : [field(t(config.company === 'required' ? 'الشركة أو العلامة' : 'الشركة أو العلامة (اختياري)'), {name: 'company', required: config.company === 'required', autocomplete: 'organization', maxLength: 120})]),
      ...(config.message === 'hidden' ? [] : [field(t(config.message === 'required' ? 'احكي لنا أكثر' : 'احكي لنا أكثر (اختياري)'), {name: 'message', required: config.message === 'required', rows: 3, maxLength: 1500}, 'textarea')]))),
  ]

  const back = make('button', {type: 'button', className: 'quiet', textContent: t('السابق')}), next = make('button', {className: 'pill big'})
  const count = make('p', {className: 'count'}), status = make('p', {className: 'status', hidden: true}), summary = make('ul', {className: 'chips'})
  status.setAttribute('role', 'alert')
  const trap = make('input', {className: 'trap', name: 'trap', tabIndex: -1, autocomplete: 'off'})
  trap.setAttribute('aria-hidden', 'true')
  const form = make('form', {className: 'brief', noValidate: true}, make('div', {className: 'top'}, make('h2', {id: 'dialog-title', textContent: t('موجز المشروع')}), count), make('div', {className: 'bar'}), ...steps, trap, status, make('div', {className: 'moves'}, next, back, summary))
  host.replaceChildren(form)

  let at = 0
  const picked = name => [...form.querySelectorAll(`[name=${name}]:checked`)].map(x => x.value)
  function go(to, focus = true) {
    at = to
    steps.forEach((s, i) => { s.hidden = i !== at; s.classList.toggle('current', i === at) })
    form.style.setProperty('--at', (at + 1) / steps.length)
    count.textContent = `${at + 1} / ${steps.length}`
    back.hidden = at === 0; status.hidden = true
    next.textContent = t(at === steps.length - 1 ? 'إرسال الطلب' : 'التالي')
    summary.replaceChildren(...['goal', 'scope', 'timeline', 'budget'].slice(0, at).flatMap(picked).map(textContent => make('li', {textContent})))
    const page = host.closest('dialog'); if (page) page.scrollTop = 0
    if (focus) { steps[at].querySelector('legend span').focus({preventScroll: true}); cue('touch') }
  }
  const say = text => { status.textContent = text; status.hidden = false }
  back.onclick = () => go(at - 1)
  form.addEventListener('change', () => { status.hidden = true })
  form.onsubmit = async e => {
    e.preventDefault()
    const name = ['goal', 'scope', 'timeline', 'budget'][at]
    if (name) return picked(name).length ? go(at + 1) : say(t('اختر إجابة للمتابعة.'))
    if (!form.reportValidity()) return
    const data = Object.fromEntries(new FormData(form))
    data.request = request
    data.scope = picked('scope').join(lang === 'en' ? ', ' : '، ')
    if (preview) return say(t('المعاينة لا ترسل الطلبات.'))
    next.disabled = true; status.hidden = true
    try {
      const response = await send(data)
      if (response.status === 422) { say(t('تحقّق من البريد الإلكتروني وحاول مرة أخرى.')); form.elements.email.focus(); return }
      if (!response.ok) throw Error(response.status)
      if (!form.isConnected) return
      const done = make('button', {type: 'button', className: 'pill big', textContent: t('العودة للموقع'), onclick: close})
      host.replaceChildren(make('div', {className: 'brief done'}, make('h2', {id: 'dialog-title', textContent: config.doneTitle[lang]}), make('p', {textContent: config.doneText[lang]}), done))
      done.focus(); cue('finale')
    } catch { say(t('تعذّر إرسال الطلب. تحقّق من الاتصال وحاول مرة أخرى.')) }      // answers stay in place
    finally { next.disabled = false }
  }
  go(0, false)
}
