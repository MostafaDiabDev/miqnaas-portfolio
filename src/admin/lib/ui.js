// Interface kit: every screen is made from these.
import {S, say, problem} from './text.js'

/** h('div.card', {onclick, title}, ...children). Text is always text, never markup. */
export function h(tag, props, ...children) {
  if (props === null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { children.unshift(props); props = {} }
  const [name, ...classes] = tag.split('.'), node = document.createElement(name || 'div')
  if (classes.length) node.className = classes.join(' ')
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue
    if (k === 'class') node.className += ' ' + v
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v)
    else if (k === 'data') Object.assign(node.dataset, v)
    else if (k in node && !['list', 'form', 'type', 'width', 'height'].includes(k)) node[k] = v
    else node.setAttribute(k, v === true ? '' : v)
  }
  node.append(...children.flat(9).filter(x => x !== null && x !== undefined && x !== false))
  return node
}
/** Replaces what is inside a node. Empty values are skipped, as in h(). */
export const fill = (node, ...children) => node.replaceChildren(...children.flat(9).filter(x => x !== null && x !== undefined && x !== false))
const paths = {
  back: 'M9 6l6 6-6 6', person: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  home: 'M3 11l9-8 9 8v10h-6v-6H9v6H3z', page: 'M6 2h9l4 4v16H6zM14 2v5h5', project: 'M3 5h18v14H3zM3 15l5-5 4 4 3-3 6 6', service: 'M4 6h16M4 12h16M4 18h10', article: 'M5 3h14v18H5zM8 8h8M8 12h8M8 16h5', client: 'M4 21V7l8-4 8 4v14M9 21v-6h6v6', quote: 'M4 5h16v11H9l-5 4z', team: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M22 20c0-3-2-5-5-5',
  tag: 'M3 3h8l10 10-8 8L3 11zM7.5 7.5h.01', build: 'M3 3h18v6H3zM3 13h8v8H3zM15 13h6v8h-6z', library: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', template: 'M3 3h18v18H3zM3 9h18M9 9v12', theme: 'M12 3a9 9 0 100 18c2 0 2-2 1-3s0-3 2-3h3a3 3 0 003-3c0-5-4-9-9-9zM7.5 11h.01M10 7h.01M15 7h.01', mail: 'M4 6h16v12H4zM4 7l8 6 8-6', header: 'M3 4h18v16H3zM3 9h18', footer: 'M3 4h18v16H3zM3 15h18', motion: 'M4 12c3-8 5 8 8 0s5 8 8 0', media: 'M3 5h18v14H3zM8.5 11a1.5 1.5 0 100-3 1.5 1.5 0 000 3zM21 16l-5-5-9 8',
  leads: 'M3 5h18v14H3zM3 6l9 7 9-7', form: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', seo: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5', users: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6', log: 'M12 7v5l4 2M12 21a9 9 0 100-18 9 9 0 000 18z', history: 'M3 12a9 9 0 109-9c-3 0-5 1-7 3M4 3v4h4M12 8v5l3 2', settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM4 12h2M18 12h2M12 4v2M12 18v2M6.3 6.3l1.5 1.5M16.2 16.2l1.5 1.5M17.7 6.3l-1.5 1.5M7.8 16.2l-1.5 1.5', link: 'M9 15l6-6M10 6l1-1a4 4 0 016 6l-1 1M14 18l-1 1a4 4 0 01-6-6l1-1',
  plus: 'M12 5v14M5 12h14', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', copy: 'M8 8h12v12H8zM16 8V4H4v12h4', trash: 'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14', eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7zM12 15a3 3 0 100-6 3 3 0 000 6z', hide: 'M3 3l18 18M10 5c6-1 12 7 12 7l-3 4M6 7c-3 2-4 5-4 5s4 7 10 7l4-1', undo: 'M8 5L3 10l5 5M3 10h11a6 6 0 010 12h-3', redo: 'M16 5l5 5-5 5M21 10H10a6 6 0 000 12h3', close: 'M5 5l14 14M19 5L5 19', menu: 'M4 7h16M4 12h16M4 17h16', more: 'M5 12h.01M12 12h.01M19 12h.01', star: 'M12 3l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L3 10l6-1z', desktop: 'M3 4h18v12H3zM8 20h8M12 16v4', tablet: 'M6 3h12v18H6zM11 18h2', mobile: 'M8 3h8v18H8zM11 18h2', check: 'M4 12l5 5L20 6', out: 'M14 4h6v6M20 4l-9 9M10 5H4v15h15v-6', drag: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01', chevron: 'M9 6l6 6-6 6', lock: 'M6 11h12v10H6zM8 11V8a4 4 0 018 0v3',
}
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true'); svg.classList.add('icon'); path.setAttribute('d', paths[name] || paths.more); svg.append(path)
  return svg
}
export const button = (label, onclick, {kind = '', ic, ...props} = {}) => h('button.btn', {type: 'button', class: kind, onclick, ...props}, ic && icon(ic), h('span', label))
export const iconButton = (label, ic, onclick, props = {}) => h('button.icon-btn', {type: 'button', title: label, 'aria-label': label, onclick, ...props}, icon(ic))
export const badge = (text, tone = '') => h('span.badge', {class: tone}, text)
export const spaced = (...nodes) => h('div.row', ...nodes)

// ---- states
export const skeleton = (n = 5) => h('div.skeleton', {'aria-busy': 'true', 'aria-label': S('جارٍ التحميل', 'Loading')}, ...Array.from({length: n}, () => h('i')))
export const empty = (title, text, ...actions) => h('div.state', h('p.state-title', title), text && h('p', text), actions.length ? spaced(...actions) : null)
export const errorState = (e, retry) => h('div.state.bad', {role: 'alert'}, h('p.state-title', problem(e)), retry && button(S('إعادة المحاولة', 'Try again'), retry))
export const denied = () => h('div.state', {role: 'alert'}, icon('lock'), h('p.state-title', S('لا تملك صلاحية لهذه الصفحة', 'You do not have access to this page')), h('p', S('اطلب من مالك الموقع تعديل دورك.', 'Ask the site owner to change your role.')))
/** Shows a skeleton, then what `load` builds; errors get a retry. */
export function later(load, n) {
  const box = h('div.later')
  const run = async () => { fill(box, skeleton(n)); try { fill(box, ...[await load()].flat()) } catch (e) { if (!e.code) console.error(e); fill(box, errorState(e, run)) } }
  run(); box.reload = run
  return box
}

// ---- messages
let tray
export function toast(text, tone = '') {
  tray ||= document.body.appendChild(h('div.tray', {role: 'status', 'aria-live': 'polite'}))
  const one = h('div.toast', {class: tone}, text, iconButton(S('إغلاق', 'Close'), 'close', () => one.remove()))
  tray.append(one); setTimeout(() => one.remove(), tone === 'bad' ? 9000 : 4500)
}
export const failed = e => { if (!e?.code) console.error(e); toast(problem(e), 'bad') }
/** Runs an action with its button locked, and reports the result. */
export async function act(node, work, done) {
  if (node) node.disabled = true
  try { const out = await work(); if (done) toast(done, 'good'); return out } catch (e) { failed(e) } finally { if (node) node.disabled = false }
}

// ---- dialogs: native <dialog> keeps focus inside and closes with Escape
export function dialogBox(title, body, {side = false, wide = false, onclose} = {}) {
  const id = 'd' + Math.random().toString(36).slice(2), box = h('dialog', {class: side ? 'drawer' : wide ? 'wide' : '', 'aria-labelledby': id}, h('header', h('h2', {id}, title), iconButton(S('إغلاق', 'Close'), 'close', () => box.close())), h('div.dialog-body', body))
  box.addEventListener('close', () => { box.remove(); onclose?.() }); box.addEventListener('click', e => { if (e.target === box) box.close() })
  document.body.append(box); box.showModal()
  return box
}
export const drawer = (title, body, more) => dialogBox(title, body, {side: true, ...more})
export const confirmBox = (title, text, {yes = S('تأكيد', 'Confirm'), no = S('إلغاء', 'Cancel'), danger = false, body} = {}) => new Promise(answer => {
  let value = false
  const box = dialogBox(title, [text && h('p', text), body, h('div.row.end', button(no, () => box.close(), {kind: 'ghost'}), button(yes, () => { value = true; box.close() }, {kind: danger ? 'danger' : 'primary'}))], {onclose: () => answer(value)})
})
export function menu(label, items, ic = 'more') {
  const list = h('div.menu', {role: 'menu', hidden: true}, ...items.filter(Boolean).map(([text, go, tone]) => h('button', {type: 'button', role: 'menuitem', class: tone || '', onclick: () => { close(); go() }}, text)))
  const opener = iconButton(label, ic, e => { e.stopPropagation(); list.hidden ? open() : close() }, {'aria-haspopup': 'menu', 'aria-expanded': 'false'})
  const outside = e => { if (!wrap.contains(e.target)) close() }
  const open = () => { list.hidden = false; opener.setAttribute('aria-expanded', 'true'); document.addEventListener('click', outside); list.firstChild?.focus() }
  const close = () => { list.hidden = true; opener.setAttribute('aria-expanded', 'false'); document.removeEventListener('click', outside) }
  const wrap = h('div.menu-wrap', {onkeydown: e => {
    if (list.hidden) return
    const all = [...list.children], i = all.indexOf(document.activeElement)
    if (e.key === 'Escape') { e.stopPropagation(); close(); opener.focus() }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus() }
  }}, opener, list)
  return wrap
}

// ---- structure
export const heading = (title, {crumbs = [], text, actions = []} = {}) => h('div.heading', h('div', crumbs.length ? h('nav.crumbs', {'aria-label': S('مسار الصفحة', 'Breadcrumb')}, ...crumbs.map(([t, to]) => h('a', {href: to}, t))) : null, h('h1', title), text && h('p', text)), h('div.row', ...actions))
export function tabs(list, current, go, label) {
  const bar = h('div.tabs', {role: 'group', 'aria-label': label || ''}, ...list.map(([key, text, n]) => h('button', {type: 'button', data: {key}, 'aria-pressed': String(key === current), onclick: () => { bar.set(key); go(key) }}, text, n ? h('b', String(n)) : null)))
  bar.set = key => bar.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.key === key)))
  return bar
}
/** columns: [title, row => cell, class] */
export const table = (columns, rows, {onrow, label} = {}) => h('div.table-wrap', h('table', {'aria-label': label}, h('thead', h('tr', ...columns.map(([t, , c]) => h('th', {scope: 'col', class: c}, t || h('span.sr', S('إجراءات', 'Actions')))))), h('tbody', ...rows.map(r => h('tr', {data: {id: r.id || r.user_id || ''}, class: onrow ? 'can-open' : '', onclick: onrow && (e => { if (!e.target.closest('button,a,input,select,.menu-wrap')) onrow(r) })}, ...columns.map(([t, cell, c]) => h('td', {class: c, data: {label: typeof t === 'string' ? t : ''}}, cell(r))))))))
export const pager = (page, size, total, go) => total <= size ? null : h('nav.pager', {'aria-label': S('الصفحات', 'Pages')}, button(S('السابق', 'Previous'), () => go(page - 1), {kind: 'ghost', disabled: page === 0}), h('span', `${page * size + 1}–${Math.min(total, (page + 1) * size)} / ${total}`), button(S('التالي', 'Next'), () => go(page + 1), {kind: 'ghost', disabled: (page + 1) * size >= total}))
export function search(placeholder, go, value = '') {
  let timer
  return h('input.search', {type: 'search', placeholder, 'aria-label': placeholder, value, oninput: e => { clearTimeout(timer); timer = setTimeout(() => go(e.target.value), 220) }})
}
export const select = (label, options, value, go) => h('select', {'aria-label': label, onchange: e => go(e.target.value)}, ...options.map(([v, t]) => h('option', {value: v, selected: v === value}, t)))
/** Reorder with the mouse or with the up and down buttons. */
export function sortable(list, onmove) {
  let from = null
  list.addEventListener('dragstart', e => { const li = e.target.closest('[draggable]'); if (!li || li.parentElement !== list) return; from = [...list.children].indexOf(li); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(from)); li.classList.add('dragging') })
  list.addEventListener('dragend', e => { e.target.classList?.remove('dragging'); list.querySelectorAll('.over').forEach(x => x.classList.remove('over')); from = null })
  list.addEventListener('dragover', e => { const li = e.target.closest('[draggable]'); if (from === null || !li || li.parentElement !== list) return; e.preventDefault(); list.querySelectorAll('.over').forEach(x => x.classList.remove('over')); li.classList.add('over') })
  list.addEventListener('drop', e => { const li = e.target.closest('[draggable]'); if (from === null || !li || li.parentElement !== list) return; e.preventDefault(); const to = [...list.children].indexOf(li); if (to !== from) onmove(from, to) })
  return list
}
export const moved = (list, from, to) => { const copy = [...list]; copy.splice(to, 0, ...copy.splice(from, 1)); return copy }
export const label = x => say(x)
