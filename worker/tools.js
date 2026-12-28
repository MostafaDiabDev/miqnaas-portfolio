// What an assistant can do. Every tool goes through the same operations and the same schema as the
// dashboard, and the database checks person, grant, version and content again. There is no tool for
// requests from clients, users, settings, secrets, code or SQL, and none that deletes.
import {z} from 'zod'
import {diff} from '../src/studio/diff.js'
import {StudioError} from '../src/studio/operations.js'
import {folder} from '../src/studio/page.js'
import {blocks, devices, fieldsOf, globals, kinds, newBlock, seoGaps, slugify, styles, uid, untranslated, validate} from '../src/studio/schema.js'

// ---------------------------------------------------------------- input rules, made from the content schema
const local = max => z.strictObject({ar: z.string().max(max).optional(), en: z.string().max(max).optional()})
const id = z.uuid(), bounded = v => JSON.stringify(v).length <= 200000
function zodOf(f) {
  if (f.t === 'group') return z.strictObject(shape(f.of))
  if (f.t === 'list') return z.array(z.strictObject(shape(f.of))).max(f.max || 60)
  if (f.t === 'bool') return z.boolean()
  if (f.t === 'number') return z.number().min(f.min ?? -1e6).max(f.max ?? 1e6)
  if (f.t === 'color') return z.string().regex(/^#[0-9a-fA-F]{6}$/)
  if (f.t === 'select') return z.enum(f.options.map(o => o.v))
  if (f.t === 'media' || f.t === 'ref') return f.many ? z.array(id).max(60) : id.nullable()
  if (f.l) return local(f.t === 'slug' ? 90 : f.max || 1200)
  return z.string().max(f.max || 500).describe(f.t === 'link' ? 'brief, #section, page:key, https://…, mailto:… or tel:…' : f.en)
}
const shape = fields => Object.fromEntries(fields.map(f => [f.k, zodOf(f).optional()]))
const changesFor = (kind, key) => z.strictObject(shape(fieldsOf(kind, key).filter(f => f.k !== 'seo' && !['legal', 'approved'].includes(f.k)))).refine(bounded, 'Too large').describe('Only the fields to change. Text fields take {ar, en}; a language that is left out stays as it is.')
const responsive = z.strictObject(Object.fromEntries(Object.keys(devices).map(d => [d, z.strictObject(Object.fromEntries(Object.entries(styles).map(([k, s]) => [k, (s.bool ? z.boolean() : z.enum(s.options.map(o => o.v))).optional()]))).optional()])))
const props = z.record(z.string().max(30), z.unknown()).refine(bounded, 'Too large').describe('Fields of this section type, as returned by list_blocks')
const type = z.enum(Object.keys(blocks))
const at = {id: id.describe('Item id'), version: z.number().int().min(1).describe('The version you read. If someone saved since, the call is refused and you read again.')}
const key = {idempotency_key: z.string().min(8).max(100).regex(/^[\w.:-]+$/).describe('A new random value for each change. Repeat the same value only to repeat the same call after a lost answer.')}
const block = z.strictObject({id: z.string().regex(/^[a-z0-9-]{4,40}$/).optional(), type, variant: z.string().max(20).optional(), props: props.optional(), responsive: responsive.optional(), motion: z.strictObject({preset: z.enum(['reveal', 'none'])}).optional(), bindings: z.strictObject({source: z.literal('project').optional(), only: z.enum(['featured', 'all']).optional(), limit: z.number().int().min(1).max(24).optional()}).optional()})
const names = {title: z.strictObject({ar: z.string().min(1).max(200), en: z.string().max(200).optional()}), slug: local(90).optional().describe('Leave out to make it from the title')}

// ---------------------------------------------------------------- helpers
const stop = (code, detail) => { throw new StudioError(code, detail) }
const status = x => x.archived_at ? 'archived' : !x.published_version ? 'draft' : x.published_version === x.version ? 'published' : 'published_with_changes'
const summary = x => ({id: x.id, kind: x.kind, key: x.key, title: x.draft.title, slug: x.draft.slug, status: status(x), version: x.version, published_version: x.published_version, updated_at: x.updated_at})
const full = x => ({...summary(x), content: x.draft})
/** Changes are merged field by field; {ar} alone does not remove the English. */
const localized = f => f.l && f.t !== 'list'
const merge = (doc, changes, fields) => { for (const [k, v] of Object.entries(changes)) { const f = fields.find(x => x.k === k); doc[k] = f?.t === 'group' ? merge({...doc[k]}, v, f.of) : f && localized(f) ? {...doc[k], ...v} : v } return doc }
const strictProps = (b) => { const s = blocks[b.type], r = z.strictObject(shape(s.fields.filter(f => !f.bind && (!f.variants || f.variants.includes(b.variant))))).safeParse(b.props); if (!r.success) stop('invalid', r.error.issues.slice(0, 8).map(i => `${b.type}.${i.path.join('.')}: ${i.message}`).join('; ')) }
// A draft may be unfinished, as in the dashboard. What is missing stops the request to publish, not the saving.
const faults = (kind, doc, name) => validate(kind, doc, name).filter(p => !['required', 'few'].includes(p.code))
const known = doc => { (doc.blocks || []).forEach(strictProps); return doc }
const make = b => { const base = newBlock(b.type); return {...base, ...b, id: b.id || uid(), schemaVersion: 1, variant: b.variant ?? base.variant, props: {...base.props, ...b.props}, responsive: {...base.responsive, ...b.responsive}, motion: b.motion || base.motion, bindings: {...base.bindings, ...b.bindings}} }
const wing = b => b.type === 'hero' && b.variant === 'wing'

async function read(c, itemId, kind) { const x = await c.ops.get_item(itemId); if (kind && ![].concat(kind).includes(x.kind)) stop('wrong_kind', x.kind); return x }
/** Read, change a copy, check it with the dashboard's own rules, save it as a draft. */
async function change(c, tool, args, kind, edit) {
  const x = kind.startsWith?.('global:') ? await c.ops.get_global(kind.slice(7)) : await read(c, args.id, kind)
  if (x.archived_at) stop('archived'); if (x.version !== args.version) stop('conflict', String(x.version))
  const doc = known(edit(structuredClone(x.draft), x) || x.draft), problems = faults(x.kind, doc, x.key)
  if (problems.length) stop('invalid', problems.slice(0, 12).map(p => `${p.path}: ${p.code}`).join('; '))
  if (x.kind === 'page' && x.draft.blocks?.some(wing) && !doc.blocks.some(wing)) stop('wing_protected')
  const out = await c.write(args.idempotency_key, tool, {action: 'save', item: x.id, version: x.version, doc})
  return {id: x.id, key: x.key, version: out.version, repeated: Boolean(out.repeated), changed: diff(x.draft, doc).slice(0, 60).map(([path]) => path), next: 'Saved as a draft. Visitors see nothing yet. Use validate_draft, get_preview, then request_publish.'}
}
const section = (doc, sectionId) => { const i = (doc.blocks || []).findIndex(b => b.id === sectionId); if (i < 0) stop('section_not_found', sectionId); return i }
async function create(c, tool, kind, args, more) {
  const slug = {ar: args.slug?.ar || slugify(args.title.ar), en: args.slug?.en || (args.title.en ? slugify(args.title.en) : '')}, name = slugify(args.title.en || '').replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '').slice(0, 60) || kind + '-' + crypto.randomUUID().slice(0, 8)
  const doc = known(merge({title: {ar: args.title.ar, en: args.title.en || ''}, slug, seo: {}, ...more}, args.content || {}, fieldsOf(kind))), problems = faults(kind, doc)
  if (problems.length) stop('invalid', problems.slice(0, 12).map(p => `${p.path}: ${p.code}`).join('; '))
  const out = await c.write(args.idempotency_key, tool, {action: 'create', kind, key: name, doc})
  return {id: out.id, version: out.version, key: name, repeated: Boolean(out.repeated), next: 'Created as a private draft.'}
}
const live = async (c, itemId) => (await c.rows('published_content', q => q.select('data,published_at').eq('item_id', itemId)))[0]
const publicPart = v => Array.isArray(v) ? v.map(publicPart) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'evidence').map(([k, x]) => [k, publicPart(x)])) : v
const moves = (x, data) => ['page', 'project', 'service', 'article'].includes(x.kind) && data ? ['ar', 'en'].map(l => ({from: '/' + folder(x.kind, {...data, key: x.key}, l) + '/', to: '/' + folder(x.kind, {...x.draft, key: x.key}, l) + '/'})).filter(m => m.from !== m.to) : []
const list = kind => async c => ({items: (await c.ops.list_items(kind)).map(summary)})
const check = x => { const problems = validate(x.kind, x.draft, x.key), gaps = kinds[x.kind].public ? seoGaps(x.draft) : []; return {id: x.id, version: x.version, valid: !problems.length, problems, english_missing: untranslated(x.kind, x.draft, x.key), search_details_missing: gaps} }

// ---------------------------------------------------------------- the tools: [name, scope(s), title, description, input, run]
const R = {readOnlyHint: true, openWorldHint: false}, W = {readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false}, P = {readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true}
const t = (name, scope, title, description, input, run, annotations) => ({name, scope: [].concat(scope), title, description, input: z.strictObject(input), run, annotations})
export const tools = [
  t('get_site_overview', 'content:read', 'Site overview', 'Counts of pages, projects, services and articles by status, and the public addresses. Start here.', {}, async c => {
    const all = await c.ops.list_items(), out = {}; for (const x of all) { const k = out[x.kind] ||= {total: 0}; k.total++; k[status(x)] = (k[status(x)] || 0) + 1 }
    return {site: c.site, languages: ['ar', 'en'], counts: out, your_access: {role: c.connection.role, scopes: c.connection.scopes}}
  }, R),
  t('list_pages', 'content:read', 'List pages', 'All pages with status and version.', {}, list('page'), R),
  t('get_page', 'content:read', 'Get a page', 'One page with every section, as it is in the draft.', {id}, async (c, a) => full(await read(c, a.id, 'page')), R),
  t('list_projects', 'content:read', 'List projects', 'All projects with status and version.', {}, list('project'), R),
  t('get_project', 'content:read', 'Get a project', 'One project with all of its content, as it is in the draft.', {id}, async (c, a) => full(await read(c, a.id, 'project')), R),
  t('list_services', 'content:read', 'List services', 'All services with their content.', {}, async c => ({items: (await c.ops.list_items('service')).map(full)}), R),
  t('list_articles', 'content:read', 'List articles', 'All articles with status and version.', {}, list('article'), R),
  t('get_article', 'content:read', 'Get an article', 'One article or service with all of its content.', {id}, async (c, a) => full(await read(c, a.id, ['article', 'service'])), R),
  t('list_media', 'media:read', 'List media', 'Files in the media library: id, kind, size and alternative text. Use an id wherever a field takes a file.', {}, async c => ({items: (await c.ops.list_media()).map(m => ({id: m.id, kind: m.kind, title: m.title, alt: {ar: m.alt_ar, en: m.alt_en}, width: m.width, height: m.height}))}), R),
  t('list_blocks', ['content:read', 'design:read'], 'List section types', 'The section types a page can use, with their fields and variants.', {type: type.optional()}, async (c, a) => ({sections: Object.entries(blocks).filter(([k]) => !a.type || k === a.type).map(([k, b]) => ({type: k, name: b.en, group: b.group, variants: b.variants?.map(v => v.v), once_per_page: Boolean(b.once), fields: a.type ? z.toJSONSchema(z.strictObject(shape(b.fields.filter(f => !f.bind))), {io: 'input'}) : b.fields.map(f => f.k)})), responsive: Object.fromEntries(Object.entries(styles).map(([k, s]) => [k, s.bool ? [true, false] : s.options.map(o => o.v)]))}), R),
  t('get_theme', 'design:read', 'Get the theme', 'Colours, type and spacing.', {}, async c => full(await c.ops.get_global('theme')), R),
  t('get_navigation', 'design:read', 'Get the header', 'Menu links and the header button.', {}, async c => full(await c.ops.get_global('header')), R),
  t('get_footer', 'design:read', 'Get the footer', 'Footer text, links and columns.', {}, async c => full(await c.ops.get_global('footer')), R),
  t('get_motion_settings', 'design:read', 'Get motion settings', 'Scroll animation, 3D and quality choices.', {}, async c => full(await c.ops.get_global('motion')), R),
  t('get_seo', 'seo:read', 'Get search details', 'Title, description, sharing data and what is missing, for one item or for all.', {id: id.optional()}, async (c, a) => ({items: (a.id ? [await read(c, a.id)] : (await c.ops.list_items()).filter(x => kinds[x.kind].public)).map(x => ({...summary(x), seo: x.draft.seo || {}, missing: seoGaps(x.draft)}))}), R),
  t('get_revision_history', ['content:read', 'design:read'], 'Version history', 'Saved and published versions of one item.', {id}, async (c, a) => ({revisions: (await c.ops.list_revisions(a.id, 50)).map(r => ({id: r.id, number: r.number, action: r.action, note: r.note, at: r.at}))}), R),

  t('create_page_draft', 'content:draft', 'Create a page', 'A new private page, optionally with sections.', {...names, sections: z.array(block).max(40).optional(), ...key}, (c, a) => create(c, 'create_page_draft', 'page', a, {blocks: (a.sections || []).map(make)}), W),
  t('create_project_draft', 'content:draft', 'Create a project', 'A new private project. It is marked as a concept; only a person may mark it as client work.', {...names, content: changesFor('project').optional(), ...key}, (c, a) => a.content?.concept === false ? stop('person_only', 'concept') : create(c, 'create_project_draft', 'project', a, {concept: true, results: [], gallery: []}), W),
  t('create_service_draft', 'content:draft', 'Create a service', 'A new private service.', {...names, content: changesFor('service').optional(), ...key}, (c, a) => create(c, 'create_service_draft', 'service', a, {points: []}), W),
  t('create_article_draft', 'content:draft', 'Create an article', 'A new private article.', {...names, content: changesFor('article').optional(), ...key}, (c, a) => create(c, 'create_article_draft', 'article', a, {tags: []}), W),

  t('update_page_blocks', 'content:draft', 'Replace all sections', 'Replaces the whole list of sections on a page. Prefer the smaller tools for small changes.', {...at, sections: z.array(block).max(60), ...key}, (c, a) => change(c, 'update_page_blocks', a, 'page', d => { d.blocks = a.sections.map(make); return d }), W),
  t('add_section', 'content:draft', 'Add a section', 'Adds one section at a position (0 = first), or at the end.', {...at, section: block, position: z.number().int().min(0).max(60).optional(), ...key}, (c, a) => change(c, 'add_section', a, 'page', d => { d.blocks ||= []; d.blocks.splice(a.position ?? d.blocks.length, 0, make({...a.section, id: undefined})); return d }), W),
  t('duplicate_section', 'content:draft', 'Duplicate a section', 'Copies a section right below itself.', {...at, section_id: z.string().max(40), ...key}, (c, a) => change(c, 'duplicate_section', a, 'page', d => { const i = section(d, a.section_id), b = d.blocks[i]; if (wing(b) || blocks[b.type].once) stop('once_per_page', b.type); d.blocks.splice(i + 1, 0, {...structuredClone(b), id: uid()}); return d }), W),
  t('remove_section', 'content:draft', 'Remove a section', 'Takes one section out of the draft. The version history keeps it.', {...at, section_id: z.string().max(40), ...key}, (c, a) => change(c, 'remove_section', a, 'page', d => { d.blocks.splice(section(d, a.section_id), 1); return d }), W),
  t('reorder_sections', 'content:draft', 'Reorder sections', 'The ids of all sections in their new order.', {...at, section_ids: z.array(z.string().max(40)).min(1).max(60), ...key}, (c, a) => change(c, 'reorder_sections', a, 'page', d => { const now = d.blocks.map(b => b.id); if (new Set(a.section_ids).size !== now.length || !now.every(x => a.section_ids.includes(x))) stop('invalid', 'section_ids must name every section exactly once'); d.blocks = a.section_ids.map(x => d.blocks.find(b => b.id === x)); return d }), W),
  t('update_section_props', 'content:draft', 'Edit a section', 'Changes some fields of one section. See list_blocks for its fields.', {...at, section_id: z.string().max(40), props, variant: z.string().max(20).optional(), ...key}, (c, a) => change(c, 'update_section_props', a, 'page', d => { const b = d.blocks[section(d, a.section_id)]; if (a.variant !== undefined && a.variant !== b.variant) { if (wing(b) || a.variant === 'wing') stop('wing_protected'); b.variant = a.variant } b.props = merge(b.props, a.props, blocks[b.type].fields); return d }), W),
  t('update_responsive_settings', ['content:draft'], 'Edit a section’s layout', 'Background, alignment, spacing, width and visibility per device. Scroll scenes can only be hidden.', {...at, section_id: z.string().max(40), responsive, ...key}, (c, a) => change(c, 'update_responsive_settings', a, 'page', d => { const b = d.blocks[section(d, a.section_id)]; for (const [k, v] of Object.entries(a.responsive)) b.responsive[k] = {...b.responsive[k], ...v}; return d }), W),
  t('update_page', 'content:draft', 'Edit page details', 'Title and address of a page. Legal approval can only be given by a person.', {...at, changes: changesFor('page'), ...key}, (c, a) => change(c, 'update_page', a, 'page', d => merge(d, a.changes, fieldsOf('page'))), W),
  t('update_project', 'content:draft', 'Edit a project', 'Changes some fields of a project. Results need real evidence, and only a person may mark a project as client work.', {...at, changes: changesFor('project'), ...key}, (c, a) => change(c, 'update_project', a, 'project', d => { if (a.changes.concept === false && d.concept !== false) stop('person_only', 'concept'); return merge(d, a.changes, fieldsOf('project')) }), W),
  t('update_service', 'content:draft', 'Edit a service', 'Changes some fields of a service.', {...at, changes: changesFor('service'), ...key}, (c, a) => change(c, 'update_service', a, 'service', d => merge(d, a.changes, fieldsOf('service'))), W),
  t('update_article', 'content:draft', 'Edit an article', 'Changes some fields of an article.', {...at, changes: changesFor('article'), ...key}, (c, a) => change(c, 'update_article', a, 'article', d => merge(d, a.changes, fieldsOf('article'))), W),

  ...[['theme', 'Edit the theme', 'Colours, type and spacing for the whole site.'], ['header', 'Edit the header', 'Menu links and the header button.'], ['footer', 'Edit the footer', 'Footer text, links and columns.'], ['motion', 'Edit motion settings', 'Scroll animation, 3D and quality choices.']].map(([k, title, text]) =>
    t(k === 'motion' ? 'update_motion_settings' : 'update_' + k, 'design:draft', title, text + ' Saved as a draft; the whole site changes only after a person approves it.', {version: at.version, changes: changesFor('global', k), ...key}, (c, a) => change(c, k === 'motion' ? 'update_motion_settings' : 'update_' + k, a, 'global:' + k, d => merge(d, a.changes, globals[k].fields)), W)),

  t('update_seo', ['seo:draft', 'content:draft'], 'Edit search details', 'Page title, description, sharing data and visibility in search for one item.', {...at, changes: z.strictObject(shape(kinds.page.fields.find(f => f.k === 'seo').of)), ...key}, (c, a) => change(c, 'update_seo', a, ['page', 'project', 'service', 'article'], d => { d.seo = merge({...d.seo}, a.changes, kinds.page.fields.find(f => f.k === 'seo').of); return d }), W),
  t('validate_seo', 'seo:read', 'Check search details', 'What search results and shared links would still miss. No ranking or indexing is promised.', {id}, async (c, a) => { const x = await read(c, a.id); return {...summary(x), missing: seoGaps(x.draft), hidden_from_search: Boolean(x.draft.seo?.noindex)} }, R),
  t('suggest_redirect', 'seo:read', 'Address changes', 'Compares the draft’s address with the live one. When it is published, the old address forwards to the new one with a permanent redirect.', {id}, async (c, a) => { const x = await read(c, a.id), m = moves(x, (await live(c, a.id))?.data); return {redirects: m.map(r => ({...r, status: 301})), automatic_on_publish: m.length > 0} }, R),

  t('validate_draft', ['content:read', 'design:read'], 'Check a draft', 'Problems that stop publishing, missing English and missing search details.', {id}, async (c, a) => check(await read(c, a.id)), R),
  t('get_preview', ['content:read', 'design:read'], 'Private preview link', 'A link to exactly this version, for the person you are helping. It works for the given time and anyone who has it can open it, so do not post it publicly.', {...at, minutes: z.number().int().min(5).max(1440).default(60)}, async (c, a) => {
    const x = await read(c, a.id), text = JSON.stringify(x.draft); let links = {}
    if (c.connection.scopes.includes('media:read')) links = await c.ops.sign_media((await c.ops.list_media()).filter(m => m.source === 'storage' && text.includes(m.id)), a.minutes * 60)
    const p = await c.rpc('preview_create', {p_item: a.id, p_version: a.version, p_minutes: a.minutes, p_media: links}); return {arabic: `${c.site}preview/${p.token}/`, english: `${c.site}preview/${p.token}/?lang=en`, version: p.version, expires_at: p.expires_at}
  }, {...R, readOnlyHint: false, idempotentHint: false, destructiveHint: false}),
  t('get_diff', ['content:read', 'design:read'], 'What would change', 'Differences between the live version and the draft, field by field.', {id}, async (c, a) => { const x = await read(c, a.id), now = (await live(c, a.id))?.data, {media, ...data} = now || {}, all = diff(data, publicPart(x.draft)); return {id: x.id, version: x.version, never_published: !now, total: all.length, changes: all.slice(0, 150).map(([path, before, after]) => ({path, before: before ?? null, after: after ?? null})), address_changes: moves(x, now)} }, R),
  t('request_publish', 'publish:request', 'Ask to publish', 'Asks a person to approve exactly this version. Show them the preview and the differences first. Any later change cancels the request.', {...at, note: z.string().max(300).optional().describe('One sentence about what changed'), ...key}, async (c, a) => { const x = await read(c, a.id), v = check(x); if (!v.valid) stop('invalid', v.problems.slice(0, 12).map(p => `${p.path}: ${p.code}`).join('; ')); const out = await c.write(a.idempotency_key, 'request_publish', {action: 'request_publish', item: a.id, version: a.version, note: a.note || ''}); return {request_id: out.request, version: out.version, approve_at: c.site + 'admin/#/integrations', next: 'A person must approve this in Miqnaas Studio. Then call publish_revision within 15 minutes. A message in this chat is not an approval.'} }, W),
  t('restore_revision', ['content:draft', 'design:draft'], 'Restore a version', 'Makes a new draft from an earlier version. History stays complete and visitors see no change.', {...at, revision_id: id, ...key}, async (c, a) => { await read(c, a.id); const out = await c.write(a.idempotency_key, 'restore_revision', {action: 'restore', item: a.id, version: a.version, revision: a.revision_id}); return {id: a.id, version: out.version, next: 'Restored as a draft.'} }, W),
  t('publish_revision', 'publish:approve', 'Publish an approved version', 'Publishes a version that a person has just approved in Miqnaas Studio. Works once per approval.', {...at, request_id: id, ...key}, async (c, a) => { const out = await c.write(a.idempotency_key, 'publish_revision', {action: 'publish', item: a.id, version: a.version, request: a.request_id}); await c.refresh(); return {published: true, version: out.version, redirects: out.moved || [], repeated: Boolean(out.repeated)} }, P),
]

/** Why a call was refused, in words that say what to do next. */
export const reasons = {
  conflict: d => `Someone saved a newer version (${d || 'unknown'}). Read the item again, re-apply your change to the new content, and use the new version.`, not_found: () => 'There is no such item, or this connection may not see it.', wrong_kind: d => `This item is a ${d}. Use the tool for that kind.`, archived: () => 'This item is archived. A person can bring it back in the studio.',
  invalid: d => 'The content does not pass the rules: ' + d, section_not_found: d => `No section with id ${d} on this page. Use get_page.`, wing_protected: () => 'The 3D wing is protected. Only its words and its button can be edited.', once_per_page: d => `A page can have only one ${d}.`, person_only: d => `Only a person can change "${d}" in the studio.`,
  scope_missing: d => `This connection was not given ${d || 'that permission'}. The person can connect again in Miqnaas Studio and allow it.`, not_allowed: () => 'The person behind this connection may not do this.', key_reused: () => 'This idempotency_key was already used for a different call. Use a new one.', wait: () => 'Too many changes in a short time. Wait a minute.', slug_taken: () => 'This address or name is already used. Choose another slug or title.', unsafe_link: () => 'A link is not allowed. Use https, mailto, tel, #section, page:key or brief.',
  approval_missing: () => 'There is no valid approval for this version. Call request_publish, then a person approves it in Miqnaas Studio.', approval_expired: () => 'The approval has expired. Call request_publish again.', legal_not_approved: () => 'A legal page needs its text approved by a person in the studio.', result_without_evidence: () => 'Every figure needs evidence before publishing. Do not invent any; ask the person.', client_not_authorized: () => 'A person must confirm in the studio that the client agreed to be named.', testimonial_not_verified: () => 'A person must confirm in the studio that this quote is real.',
  media_not_public: () => 'A file in this draft must be published by a person from the studio.', media_not_checked: () => 'A file in this draft has not passed the server’s check yet.', title_missing: () => 'The Arabic title is missing.', slug_missing: () => 'The Arabic address is missing.', not_connected: () => 'This connection has ended. The person can connect again.', network: () => 'The database did not answer. Nothing was changed for certain; repeat the call with the same idempotency_key.', timeout: () => 'This took too long. Repeat the call with the same idempotency_key.',
}
