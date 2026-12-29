// The gate for the CMS: content rendered from data must equal the page that was written by hand.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {describe, test} from 'node:test'
import {items, rows} from './fixtures/demo.mjs'
import {en} from './fixtures/demo-en.js'
import {context, meta, renderBlock, renderBlocks, renderCase, renderFooter, renderHeader, renderMain, rich, siteFrom, themeCss} from '../src/studio/render.js'
import {blocks, newBlock, safeLink, slugify, validate} from '../src/studio/schema.js'

const site = siteFrom(rows), home = site.items.page[0]
const ORIGINAL = 'acd74c9'                                   // last hand-written homepage
const old = execFileSync('git', ['show', ORIGINAL + ':src/index.html'], {encoding: 'utf8'})
const part = (tag, page) => page.slice(page.indexOf('>', page.indexOf('<' + tag)) + 1, page.indexOf(`</${tag}>`))
// Compared without layout whitespace and without the attributes that replaced position by name.
const plain = s => String(s).replace(/&emsp;/g, '\u2003').replace(/&ensp;/g, '\u2002').replace(/ data-(key|project|peek)(="[^"]*")?/g, '').replace(/>\s+/g, '>').replace(/\s+</g, '<').trim()
const english = s => { for (const k of Object.keys(en).sort((a, b) => b.length - a.length)) s = s.replaceAll(k, en[k]); return s.replaceAll('←', '→').replace(/((?:src|data-image)=")(?!https?:|\.\/)([^"]+)"/g, '$1../$2"').replace(/srcset="([^"]+)"/g, (_, x) => `srcset="${x.split(', ').map(y => '../' + y).join(', ')}"`) }

describe('homepage from content equals the original', () => {
  const ar = context(site, {home: true}), eng = context(site, {home: true, locale: 'en', root: '../'})
  test('Arabic body', () => assert.equal(plain(renderBlocks(home.blocks, ar)), plain(part('main', old))))
  test('English body', () => assert.equal(plain(renderBlocks(home.blocks, eng)), plain(english(part('main', old)))))
  test('header', () => assert.equal(plain(renderHeader(site.header, site.theme, ar, {href: 'en/'})), plain(part('header', old))))
  test('footer', () => assert.equal(plain(renderFooter(site.footer, site.theme, ar)), plain(part('footer', old))))
  test('approved theme adds no CSS', () => assert.equal(themeCss(site.theme), ''))
})

describe('safety', () => {
  const evil = '"><img src=x onerror=alert(1)><script>alert(1)</script>'
  const bad = {ar: evil, en: evil}
  const poison = v => Array.isArray(v) ? v.map(poison) : v && typeof v === 'object' ? 'ar' in v ? bad : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, poison(x)])) : typeof v === 'string' && !/^[0-9a-f-]{36}$/.test(v) ? evil : v
  test('no text becomes markup, in any block', () => {
    const dirty = siteFrom(rows.map(r => ({...r, data: {...poison(r.data), media: r.data.media}}))), c = context(dirty)
    for (const type of Object.keys(blocks)) {
      const b = newBlock(type); b.props = poison({...b.props, items: b.props.items?.length === 0 && blocks[type].fields.find(f => f.k === 'items')?.t === 'list' ? [Object.fromEntries(blocks[type].fields.find(f => f.k === 'items').of.map(f => [f.k, bad]))] : b.props.items}); b.props.link = 'javascript:alert(1)'
      for (const variant of blocks[type].variants?.map(v => v.v) || ['']) {
        const out = String(renderBlock({...b, variant}, c))
        assert.ok(!/<script|<img src=x|onerror=alert\(1\)>/.test(out) && !/javascript:/.test(out), type + ' ' + out.slice(0, 300))
      }
    }
    const p = dirty.items.project[0]
    for (const out of [renderCase(p, c, p), renderHeader(dirty.header, dirty.theme, c), renderFooter(dirty.footer, dirty.theme, c), renderMain('article', dirty.items.article[0], c), rich(evil, c)].map(String)) assert.ok(!/<script|<img src=x/.test(out))
    assert.equal(themeCss({ember: 'red;}body{display:none', scale: '1;}'}), '')
  })
  test('links', () => {
    for (const v of ['#work', 'brief', 'page:about', 'https://x.co/a?b=1', 'mailto:a@b.co', 'tel:+966 5', '']) assert.ok(safeLink(v), v)
    for (const v of ['javascript:alert(1)', 'http://x.co', '//x.co', 'data:text/html,x', 'https://x.co/"onx=', ' https://x.co', '/x', 5]) assert.ok(!safeLink(v), String(v))
    assert.equal(String(rich('[ok](https://x.co) [bad](javascript:x) **b**', context(site))[0]), '<p><a href="https://x.co">ok</a> bad <strong>b</strong></p>')
  })
})

describe('schema', () => {
  test('every seeded document and every new block is valid', () => {
    for (const x of items) assert.deepEqual(validate(x.kind, x.data, x.key), [], x.kind + ' ' + x.key)
    for (const type of Object.keys(blocks)) assert.deepEqual(validate('page', {title: {ar: 'x'}, blocks: [newBlock(type)]}), [], type)
  })
  test('finds problems', () => {
    const two = [newBlock('hero'), newBlock('hero')].map(b => ({...b, variant: 'wing'}))
    assert.ok(validate('page', {title: {ar: 'x'}, blocks: two}).some(p => p.code === 'once'))
    assert.ok(validate('page', {title: {ar: ''}}).some(p => p.path === 'title' && p.code === 'required'))
    assert.ok(validate('page', {title: {ar: 'x'}, slug: {ar: 'Bad Slug'}}).some(p => p.code === 'format'))
    assert.ok(validate('page', {title: {ar: 'x'}, blocks: [{...newBlock('cta'), responsive: {base: {background: 'url(x)'}}}]}).some(p => p.code === 'format'))
  })
  test('addresses', () => { assert.equal(slugify('رائحة تُحكى بالصورة'), 'رائحة-تحكى-بالصورة'); assert.equal(slugify('  Hello, World! '), 'hello-world') })
})

describe('pages', () => {
  test('links between pages depend on language and depth', () => {
    const c = context(site, {locale: 'en', root: '../../'}), p = site.items.project[0]
    assert.equal(c.url('project', p), '../../en/projects/a-scent-told-in-light/'); assert.equal(c.href('#work'), '../../en/#work')
    assert.equal(meta('project', p, c).title, 'A scent told in light')
  })
  test('missing depth map, missing cover and unknown block do not break a page', () => {
    const c = context(site)
    assert.ok(String(renderCase({key: 'x', title: {ar: 'س'}, slug: {}}, c)).includes('<h2>س</h2>'))
    assert.equal(String(renderBlock({id: 'zzzz', type: 'future', props: {}}, c)), '')
  })
})
