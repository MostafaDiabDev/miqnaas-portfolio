// Dashboard: every number is counted from the database when the page opens.
import {seoGaps, untranslated} from '../../studio/schema.js'
import {env, items, team} from '../lib/env.js'
import {S, pick, when} from '../lib/text.js'
import {badge, button, empty, h, heading, icon, later} from '../lib/ui.js'
import {createItem, open} from './content.js'

const verbs = {preview: ['أنشأ رابط معاينة لـ', 'made a preview link for'], preview_revoke: ['أوقف روابط معاينة', 'ended preview links of'], publish_failed: ['لم يكتمل نشر', 'could not publish'], request_approve: ['اعتمد نشر', 'approved'], request_reject: ['رفض نشر', 'rejected'], request_revoke: ['ألغى اعتماد', 'withdrew approval of'], connect: ['ربط مساعدًا', 'connected an assistant'], disconnect: ['ألغى اتصال مساعد', 'revoked an assistant'], delete: ['حذف', 'deleted'], create: ['أنشأ', 'created'], save_version: ['حفظ نسخة من', 'saved a version of'], publish: ['نشر', 'published'], unpublish: ['ألغى نشر', 'unpublished'], archive: ['أرشف', 'archived'], unarchive: ['استعاد من الأرشيف', 'brought back'], restore: ['استعاد نسخة من', 'restored a version of'], request_publish: ['طلب نشر', 'asked to publish'], reorder: ['غيّر ترتيب', 'reordered'], feature: ['غيّر المشاريع المميزة', 'changed the featured projects'], upload: ['رفع', 'uploaded'], update: ['عدّل', 'updated'], export: ['صدّر', 'exported'], set_role: ['غيّر دور', 'changed the role of']}
const nouns = {page: ['صفحة', 'page'], project: ['مشروع', 'project'], service: ['خدمة', 'service'], article: ['مقال', 'article'], client: ['عميل', 'client'], testimonial: ['رأي', 'testimonial'], member: ['عضو فريق', 'team member'], term: ['وسم', 'tag'], template: ['قالب', 'template'], section: ['قسم', 'section'], global: ['جزء من الموقع', 'site part'], media: ['ملف', 'file'], lead: ['الطلبات', 'requests'], settings: ['إعدادات الموقع', 'site settings'], alerts: ['تنبيهات البريد', 'email alerts'], redirect: ['تحويل', 'redirect'], connection: ['', ''], user: ['مستخدم', 'user']}
export const verbList = verbs
const verb = e => verbs[e.action] || (e.action.startsWith('ai_create') ? ['أنشأ', 'created'] : e.action.startsWith('ai_') ? ['عدّل', 'changed'] : [e.action, e.action])
export const sentence = (e, people) => `${people.get(e.actor)?.name || S('النظام', 'System')}${e.client ? S(` عبر ${e.client}`, ` through ${e.client}`) : ''} ${S(...verb(e))} ${e.action === 'feature' ? '' : e.detail?.title ? `${S(...(nouns[e.kind] || ['', '']))} «${e.detail.title}»` : S(...(nouns[e.kind] || ['', '']))}`.trim()

export function overviewScreen() {
  const content = env.can('content.read'), leads = env.can('leads.read')
  const stat = (n, text, to, tone) => h('a.stat', {href: to, class: tone || ''}, h('b', String(n)), h('span', text))
  return h('div', heading(S('لوحة المعلومات', 'Dashboard')),
    h('div.quick', ...[
      env.can('content.write') && button(S('إضافة مشروع', 'Add project'), () => createItem('project'), {ic: 'plus'}), env.can('content.write') && button(S('إنشاء صفحة', 'Create page'), () => createItem('page'), {ic: 'plus'}),
      env.can('content.write') && button(S('تعديل الصفحة الرئيسية', 'Edit homepage'), () => env.go('#/builder'), {ic: 'build'}), env.can('media.write') && button(S('رفع وسائط', 'Upload media'), () => env.go('#/media'), {ic: 'media'}),
      leads && button(S('الطلبات الجديدة', 'New requests'), () => env.go('#/leads'), {ic: 'leads'}), env.can('settings.write') && button(S('إعدادات الموقع', 'Website settings'), () => env.go('#/settings'), {ic: 'settings'})]),
    content && later(async () => {
      const [pages, projects, services, articles] = await Promise.all(['page', 'project', 'service', 'article'].map(items)), all = [...pages, ...projects, ...services, ...articles]
      const waiting = all.filter(x => x.review_version === x.version), english = all.filter(x => x.published_version && untranslated(x.kind, x.draft, x.key)), seo = all.filter(x => x.published_version && seoGaps(x.draft).length), changed = all.filter(x => x.published_version && x.published_version !== x.version)
      const list = (title, some, note) => some.length ? h('section.card', h('h2', title, ' ', badge(String(some.length))), note && h('p.note', note), h('ul.lines', ...some.slice(0, 6).map(x => h('li', h('button.link', {type: 'button', onclick: () => open(x)}, pick(x.draft.title)), h('small', when(x.updated_at)))))) : null
      return [h('div.stats', stat(projects.length, S('مشروع', 'Projects'), '#/project'), stat(projects.filter(x => x.published_version).length, S('مشروع منشور', 'Published projects'), '#/project'), stat(pages.filter(x => x.published_version).length, S('صفحة منشورة', 'Published pages'), '#/page'), stat(pages.filter(x => !x.published_version).length, S('صفحة مسودة', 'Draft pages'), '#/page')),
        h('div.columns', list(S('ينتظر النشر', 'Waiting to be published'), waiting), list(S('تعديلات لم تُنشر', 'Changes not published yet'), changed), list(S('تنقصه الإنجليزية', 'English is missing'), english), list(S('يحتاج بيانات بحث', 'Search details missing'), seo, S('عنوان أو وصف أو صورة مشاركة ناقصة.', 'A title, description or sharing image is missing.')))]
    }),
    // A silent alert failure would look like "no requests", so it is shown here first.
    env.can('settings.write') && later(async () => { const {failed} = await env.ops.get_alerts().catch(() => ({})); return failed ? h('section.card', {role: 'alert'}, h('h2', S('تنبيهات بريد لم تصل', 'Email alerts not delivered'), ' ', badge(String(failed), 'changed')), h('p', S('الطلبات محفوظة هنا، لكن البريد لم يصل.', 'The requests are saved here, but the email did not go out.')), h('a', {href: '#/alerts'}, S('معرفة السبب', 'See why'))) : null }, 0),
    h('div.columns', leads && later(async () => {
      const [fresh, latest] = await Promise.all([env.ops.count_leads({status: 'new'}), env.ops.list_leads({size: 5})])
      return h('section.card', h('h2', S('أحدث الطلبات', 'Recent requests'), ' ', fresh ? badge(S(`${fresh} جديد`, `${fresh} new`), 'changed') : null), latest.length ? h('ul.lines', ...latest.map(m => h('li', h('a', {href: '#/leads/' + m.id}, m.status === 'new' ? h('b', m.name) : m.name), h('small', when(m.created_at))))) : empty(S('لا توجد طلبات بعد', 'No requests yet')))
    }, 3), env.can('audit.read') && later(async () => {
      const [events, people] = await Promise.all([env.ops.list_events({size: 8}), team()])
      return h('section.card', h('h2', S('آخر التغييرات', 'Recent changes')), events.length ? h('ul.lines', ...events.map(e => h('li', h('span', sentence(e, people)), h('small', when(e.at))))) : empty(S('لا توجد تغييرات بعد', 'No changes yet')))
    }, 3)))
}
export {icon}
