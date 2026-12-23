// The one service layer for content, design, media, leads and users.
// The dashboard uses it now; a future MCP server can use the same functions with its own
// signed-in client. Every rule is checked again by the database, so a caller cannot skip one.
import {siteFrom} from './render.js'
import {validate} from './schema.js'

export const permissions = {
  owner: ['content.read', 'content.write', 'content.publish', 'design.write', 'design.publish', 'media.write', 'media.delete', 'leads.read', 'leads.write', 'leads.export', 'settings.write', 'audit.read', 'users.manage'],
  administrator: ['content.read', 'content.write', 'content.publish', 'design.write', 'design.publish', 'media.write', 'media.delete', 'leads.read', 'leads.write', 'leads.export', 'settings.write', 'audit.read'],
  publisher: ['content.read', 'content.write', 'content.publish', 'design.write', 'design.publish', 'media.write', 'audit.read'],
  editor: ['content.read', 'content.write', 'media.write'],
  sales: ['leads.read', 'leads.write', 'leads.export'],
  viewer: ['content.read'],
}
export const areaOf = kind => ['global', 'template', 'section'].includes(kind) ? 'design' : 'content'

/** code: conflict, slug_taken, not_allowed, not_found, network, not_ready, or the database's own word. */
export class StudioError extends Error {
  constructor(code, detail = '') { super(code); this.code = code; this.detail = detail }
}
function fail(error, status) {
  if (!status || /fetch|network|timeout/i.test(error.message || '')) return new StudioError('network')
  if (error.code === 'PGRST202' || error.code === 'PGRST205' || error.code === '42P01') return new StudioError('not_ready')
  if (error.code === '42501' || status === 401) return new StudioError('not_allowed')
  return new StudioError(/^[a-z_]+$/.test(error.message || '') ? error.message : 'unknown', error.details || '')
}

const files = {jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', gif: 'image/gif', mp4: 'video/mp4', webm: 'video/webm', mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav', glb: 'model/gltf-binary'}
export const accepted = Object.keys(files).map(x => '.' + x).join()
export const MAX_FILE = 50 * 1024 * 1024
/** The first bytes must match the extension: a renamed file is refused before upload. */
export async function checkFile(file) {
  const extension = file.name.split('.').pop().toLowerCase(), type = files[extension]
  if (!type) throw new StudioError('file_type')
  if (file.size > MAX_FILE) throw new StudioError('file_size')
  const b = new Uint8Array(await file.slice(0, 16).arrayBuffer()), text = String.fromCharCode(...b)
  const real = {jpg: b[0] === 255 && b[1] === 216, png: text.startsWith('\x89PNG'), gif: text.startsWith('GIF8'), webp: text.startsWith('RIFF') && text.slice(8, 12) === 'WEBP', avif: text.slice(4, 8) === 'ftyp', mp4: text.slice(4, 8) === 'ftyp', m4a: text.slice(4, 8) === 'ftyp',
    webm: b[0] === 0x1a && b[1] === 0x45, ogg: text.startsWith('OggS'), wav: text.startsWith('RIFF') && text.slice(8, 12) === 'WAVE', glb: text.startsWith('glTF'), mp3: text.startsWith('ID3') || b[0] === 255 && (b[1] & 224) === 224}
  if (!real[extension === 'jpeg' ? 'jpg' : extension]) throw new StudioError('file_type')
  return {extension, type}
}

export function operations(db) {
  const rpc = async (name, args) => { const {data, error, status} = await db.rpc(name, args); if (error) throw fail(error, status); return data }
  const rows = async query => { const {data, error, status, count} = await query; if (error) throw fail(error, status); return count === null || count === undefined ? data : Object.assign(data || [], {total: count}) }
  const items = 'id,kind,key,draft,version,sort,featured_rank,review_version,published_version,published_at,archived_at,created_by,updated_by,created_at,updated_at'
  const ops = {
    rpc, rows,
    get_access: () => rpc('my_access'),
    // ---- content
    list_items: (kind, {archived = false} = {}) => { let q = db.from('content_items').select(items).order('sort').order('created_at'); if (kind) q = q.eq('kind', kind); q = archived ? q.not('archived_at', 'is', null) : q.is('archived_at', null); return rows(q) },
    get_item: async id => (await rows(db.from('content_items').select(items).eq('id', id)))[0] || (() => { throw new StudioError('not_found') })(),
    get_global: async key => (await rows(db.from('content_items').select(items).eq('kind', 'global').eq('key', key)))[0] || (() => { throw new StudioError('not_found') })(),
    list_pages: () => ops.list_items('page'), list_projects: () => ops.list_items('project'), get_theme: () => ops.get_global('theme'),
    create_draft: (kind, key, doc) => rpc('content_create', {p_kind: kind, p_key: key, p_doc: doc}),
    save_draft: (id, version, doc) => rpc('content_save', {p_item: id, p_version: version, p_doc: doc}),
    save_version: (id, version, note) => rpc('content_snapshot', {p_item: id, p_version: version, p_note: note}),
    validate_draft: item => validate(item.kind, item.draft, item.key),
    request_publish: (id, version) => rpc('content_request_publish', {p_item: id, p_version: version}),
    /** Copies files used by the draft to the public bucket, then publishes exactly this version. */
    publish_revision: async (item, note = '') => {
      const text = JSON.stringify(item.draft)
      for (const m of await ops.list_media()) if (m.source === 'storage' && !m.public_path && text.includes(m.id)) {
        const {error} = await db.storage.from('media-private').copy(m.path, m.path, {destinationBucket: 'media-public'})
        if (error && !/exists|duplicate/i.test(error.message)) throw new StudioError('media_not_public', m.id)
        await rpc('media_mark_public', {p_id: m.id})
      }
      return rpc('content_publish', {p_item: item.id, p_version: item.version, p_note: note})
    },
    unpublish: id => rpc('content_unpublish', {p_item: id}),
    archive: (id, on) => rpc('content_archive', {p_item: id, p_archived: on}),
    reorder: (kind, ids) => rpc('content_order', {p_kind: kind, p_items: ids}),
    feature_projects: ids => rpc('content_feature', {p_items: ids}),
    list_revisions: (id, limit = 50) => { let q = db.from('content_revisions').select('id,item_id,number,action,note,actor,at,data').order('at', {ascending: false}).limit(limit); if (id) q = q.eq('item_id', id); return rows(q) },
    restore_revision: (id, revision, version) => rpc('content_restore', {p_item: id, p_revision: revision, p_version: version}),
    /** The published site with this one draft in its place: exactly what publishing would show. */
    get_preview: async item => {
      const [live, media] = await Promise.all([rows(db.from('published_content').select('item_id,kind,key,sort,featured_rank,data').order('sort')), ops.list_media()])
      const all = live.filter(x => x.item_id !== item?.id).map(x => ({...x, published_at: '', data: {...x.data, media: {}}}))
      if (item && !['template', 'section'].includes(item.kind)) all.push({item_id: item.id, kind: item.kind, key: item.key, sort: item.sort, featured_rank: item.featured_rank, published_at: '', data: {...item.draft, media: {}}})
      const table = Object.fromEntries(media.map(m => [m.id, {source: m.source, path: m.public_path || m.path, small: m.small_path, kind: m.kind, w: m.width, h: m.height, alt: {ar: m.alt_ar, en: m.alt_en}}]))
      const site = siteFrom(all)
      site.media = table
      return {site, blobs: await ops.sign_media(media.filter(m => m.source === 'storage' && !m.public_path))}
    },
    // ---- media
    list_media: () => rows(db.from('media_assets').select('*').is('archived_at', null).order('created_at', {ascending: false})),
    list_media_archive: () => rows(db.from('media_assets').select('*').not('archived_at', 'is', null)),
    media_usage: () => rows(db.from('media_references').select('media_id,item_id,published')),
    sign_media: async (list, seconds = 3600) => {
      if (!list.length) return {}
      const {data} = await db.storage.from('media-private').createSignedUrls(list.map(m => m.path), seconds)
      return Object.fromEntries((data || []).map((x, i) => [list[i].id, x.signedUrl]).filter(([, url]) => url))
    },
    add_media: async (file, size = {}) => {
      const {extension, type} = await checkFile(file), path = `${crypto.randomUUID()}.${extension}`
      const {error} = await db.storage.from('media-private').upload(path, file, {contentType: type, cacheControl: '31536000'})
      if (error) throw new StudioError(/security|unauth/i.test(error.message) ? 'not_allowed' : 'upload_failed')
      return rpc('media_add', {p_path: path, p_title: file.name.replace(/\.[^.]+$/, ''), p_width: size.width || null, p_height: size.height || null})
    },
    update_media: m => rpc('media_update', {p_id: m.id, p_title: m.title, p_alt_ar: m.alt_ar, p_alt_en: m.alt_en}),
    archive_media: async (m, on) => { await rpc('media_archive', {p_id: m.id, p_archived: on}); if (on && m.public_path) await db.storage.from('media-public').remove([m.public_path]) },
    media_url: m => m.source === 'static' ? '../' + (m.small_path || m.path) : m.public_path ? db.storage.from('media-public').getPublicUrl(m.public_path).data.publicUrl : '',
    // ---- leads
    list_leads: ({stage, status, assigned, search, source, page = 0, size = 25} = {}) => {
      let q = db.from('messages').select('*', {count: 'exact'}).order('created_at', {ascending: false}).range(page * size, page * size + size - 1)
      if (stage) q = q.eq('stage', stage)
      q = status ? q.eq('status', status) : q.neq('status', 'archived')
      if (assigned) q = q.eq('assigned_to', assigned)
      if (source) q = q.eq('details->>language', source)
      const words = String(search || '').replace(/[,()%*\\"]/g, ' ').trim()
      if (words) q = q.or(['name', 'email', 'goal', 'message'].map(c => `${c}.ilike."%${words}%"`).join())
      return rows(q)
    },
    count_leads: async filter => { const {count, error, status} = await Object.entries(filter).reduce((q, [k, v]) => q.eq(k, v), db.from('messages').select('id', {count: 'exact', head: true})); if (error) throw fail(error, status); return count },
    mark_lead: (id, status) => rows(db.from('messages').update({status}).eq('id', id).select('id')).then(x => { if (!x.length) throw new StudioError('not_allowed') }),
    update_lead: (id, {stage, assigned_to}) => rpc('lead_update', {p_id: id, p_stage: stage ?? null, p_assigned_to: assigned_to || null, p_unassign: assigned_to === ''}),
    delete_lead: id => rows(db.from('messages').delete().eq('id', id).select('id')).then(x => { if (!x.length) throw new StudioError('not_allowed') }),
    list_notes: id => rows(db.from('lead_notes').select('*').eq('message_id', id).order('created_at')),
    add_note: (id, body) => rpc('lead_note', {p_id: id, p_body: body}),
    export_leads: () => rpc('leads_export'),
    // ---- system
    get_settings: async () => (await rows(db.from('site_settings').select('*')))[0],
    /** version: the one that was read. A newer save by someone else is reported, not overwritten. */
    update_settings: async (patch, version) => {
      const [done] = await rows(db.from('site_settings').update(patch).eq('id', true).eq('version', version).select('version'))
      if (done) return done.version
      throw new StudioError((await ops.get_settings())?.version === version ? 'not_allowed' : 'conflict')
    },
    // Alert addresses are private, so they have their own table and calls.
    get_alerts: () => rpc('alerts_get'), test_alert: () => rpc('alerts_test'), retry_alerts: () => rpc('alerts_retry'),
    save_alerts: (a, version) => rpc('alerts_save', {p_version: version, p_enabled: a.enabled, p_recipients: a.recipients, p_details: a.details, p_sender: a.sender}),
    list_events: ({action, page = 0, size = 40} = {}) => { let q = db.from('audit_events').select('*', {count: 'exact'}).order('at', {ascending: false}).range(page * size, page * size + size - 1); if (action) q = q.eq('action', action); return rows(q) },
    list_users: () => rpc('users_list'), list_team: () => rpc('team_list'),
    set_role: (user, role) => rpc('user_set_role', {p_user: user, p_role: role || null}),
    save_profile: (user, name) => rows(db.from('profiles').upsert({user_id: user, display_name: name}).select('user_id')),
  }
  return ops
}
