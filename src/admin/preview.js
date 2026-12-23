// The page canvas. ?edit=1: drawn by the builder through messages, sections can be picked and
// typed in. ?id=…: one saved draft as visitors would see it, for signed-in people only.
import {createClient} from '@supabase/supabase-js'
import {supabaseKey, supabaseUrl} from '../config.js'
import {operations} from '../studio/operations.js'
import {context, renderBlock, renderFooter, renderHeader, renderMain, themeCss} from '../studio/render.js'

const $ = s => document.querySelector(s), root = document.documentElement, query = new URLSearchParams(location.search), storage = supabaseUrl.replace(/\/$/, '')
const dress = (site, c, lang) => { root.lang = lang; root.dir = lang === 'ar' ? 'rtl' : 'ltr'; $('#theme').textContent = themeCss(site.theme, site.header); $('header').innerHTML = renderHeader(site.header, site.theme, c, {href: '#'}); $('footer').innerHTML = renderFooter(site.footer, site.theme, c) }

if (query.has('edit')) canvas()
else single().catch(e => { $('main').textContent = root.lang === 'en' ? 'This preview could not be opened. Sign in to the studio first.' : 'تعذّر فتح المعاينة. سجّل الدخول إلى الاستوديو أولًا.'; console.warn(e.code || e) })

async function single() {
  root.lang = query.get('lang') === 'en' ? 'en' : 'ar'
  const ops = operations(createClient(supabaseUrl, supabaseKey)), item = await ops.get_item(query.get('id')), {site, blobs} = await ops.get_preview(item)
  const doc = site.items[item.kind].find(x => x.id === item.id), home = item.kind === 'page' && item.key === 'home'
  const c = context(site, {locale: root.lang, root: '../', home, storage, blobs})
  root.dataset.kind = item.kind; root.dataset.key = item.key
  dress(site, c, root.lang)
  $('main').innerHTML = renderMain(item.kind, doc, c)
  $('.close').append(' ' + c.ui('إغلاق')); $('.disc').textContent = c.ui('شاهد')
  $('#site-data').textContent = JSON.stringify({...site, blobs})
  document.title = c.t(doc.title)
  root.classList.add('js'); if (!matchMedia('(prefers-reduced-motion:reduce)').matches) root.classList.add('motion')
  await import(new URL('../app.js', location.href).href)               // the real site script, with this content
}

function canvas() {
  if (parent === window) return
  root.classList.add('editing', 'static')
  const post = m => parent.postMessage({studio: 1, ...m}, location.origin), drawn = new Map(), main = $('main')
  let state = null, typing = null
  const mark = id => main.querySelectorAll('[data-block]').forEach(n => n.classList.toggle('picked', n.dataset.block === id))
  addEventListener('message', e => {
    if (e.source !== parent || e.origin !== location.origin || !e.data?.studio) return
    const m = e.data
    if (m.type === 'render') { state = m; draw() }
    if (m.type === 'pick') { if (state) state.picked = m.id; mark(m.id); if (m.scroll) reveal(m.id) }
  })
  let waiting = null                                                     // picked before it was drawn
  function reveal(id) {
    const n = id ? main.querySelector(`[data-block="${CSS.escape(id)}"]`) : null, at = n?.classList.contains('block') ? n.firstElementChild : n
    waiting = at ? null : id
    // scrollTo, not scrollIntoView: the latter also scrolls the studio around this frame.
    if (at) scrollTo({top: at.getBoundingClientRect().top + scrollY - 20, behavior: 'instant'})
  }
  function draw() {
    const {site, blobs, blocks, lang, home, writes} = state, c = context(site, {locale: lang, root: '../', home, edit: true, storage, blobs})
    const look = JSON.stringify([lang, site.theme, site.header, site.footer])
    if (look !== draw.look) { draw.look = look; drawn.clear(); dress(site, c, lang) }
    // Only sections that changed are redrawn, and never the one being typed in.
    const old = new Map([...main.children].map(n => [n.dataset.block, n])), keep = []
    for (const b of blocks) {
      const code = String(renderBlock(b, c))
      let node = old.get(b.id)
      if (!node || drawn.get(b.id) !== code && typing !== b.id) {
        const box = document.createElement('template'); box.innerHTML = code.trim()
        node = box.content.firstElementChild; drawn.set(b.id, code)
        if (writes) node.querySelectorAll('[data-edit]').forEach(x => { x.contentEditable = 'plaintext-only'; if (x.contentEditable !== 'plaintext-only') x.contentEditable = 'true'; x.spellcheck = false })
      }
      keep.push(node)
    }
    if (keep.length !== main.children.length || keep.some((n, i) => main.children[i] !== n)) main.replaceChildren(...keep)
    mark(state.picked)
    if (!draw.done) { draw.done = true; waiting ||= state.picked }          // the section may have been chosen while this frame was loading
    if (waiting) reveal(waiting)
  }
  document.addEventListener('click', e => {
    e.preventDefault()
    const block = e.target.closest('[data-block]')
    post({type: 'pick', id: block?.dataset.block || null})
  }, true)
  document.addEventListener('focusin', e => { typing = e.target.closest?.('[data-edit]')?.closest('[data-block]')?.dataset.block || null })
  document.addEventListener('focusout', () => { typing = null; setTimeout(() => state && draw()) })
  document.addEventListener('input', e => { const x = e.target.closest?.('[data-edit]'); if (x) post({type: 'text', id: x.closest('[data-block]').dataset.block, field: x.dataset.edit, value: x.textContent.replace(/\s+/g, ' ')}) })
  document.addEventListener('paste', e => { if (!e.target.closest?.('[data-edit]')) return; e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' ')) })
  document.addEventListener('keydown', e => {
    const editing = e.target.closest?.('[data-edit]')
    if (editing && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); editing.blur() }
    if ((e.ctrlKey || e.metaKey) && ['z', 'y', 's'].includes(e.key.toLowerCase()) && (!editing || e.key.toLowerCase() === 's')) { e.preventDefault(); post({type: 'key', key: e.key, ctrlKey: true, shiftKey: e.shiftKey}) }
  })
  post({type: 'ready'})
}
