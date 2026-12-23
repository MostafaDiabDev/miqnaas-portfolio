// The original website as content. It fills a new database once, and it is what the build
// uses when the CMS cannot be reached. After that, editing happens in Miqnaas Studio.
import {en} from '../src/en.js'
import {slugify} from '../src/studio/schema.js'

const L = ar => { if (!(ar in en)) throw Error('No English for ' + ar); return {ar, en: en[ar]} }
const same = text => ({ar: text, en: text})
const id = (group, n) => `${group}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const texts = list => list.map(x => ({text: L(x)}))
const slugs = title => ({ar: slugify(title.ar), en: slugify(title.en)})

// ---------------------------------------------------------------- files shipped with the site
const file = (n, path, title, more = {}) => ({id: id('a', n), path, kind: 'image', mime: 'image/webp', w: 1536, h: 1024, title, ...more})
export const media = [
  file(1, '1.webp', 'Perfume', {small: '1-sm.webp'}), file(2, '2.webp', 'Paper identity', {small: '2-sm.webp'}), file(3, '3.webp', 'Phone', {small: '3-sm.webp'}), file(4, 'wing.webp', 'Titanium wing', {w: 1024, h: 1024}),
  file(5, '1-map.webp', 'Depth map: perfume', {w: 1920, h: 854}), file(6, '2-map.webp', 'Depth map: paper', {w: 1920, h: 854}), file(7, '3-map.webp', 'Depth map: phone', {w: 1920, h: 854}),
  file(8, 'share.jpg', 'Sharing image', {mime: 'image/jpeg', w: 1200, h: 630}), file(9, 'wing.glb', 'Wing model', {kind: 'model', mime: 'model/gltf-binary', w: null, h: null}),
]
const M = n => id('a', n)

// ---------------------------------------------------------------- projects
const project = (n, key, tag, focus, title, summary, lead, body, scope, crops, colours, goal, scene) => ({id: id('c', n), kind: 'project', key, rank: n, data: {
  title: L(title), slug: slugs(L(title)), concept: true, tag, summary: L(summary), lead: L(lead), body: L(body), scope: texts(scope), goal, cover: M(n), focus, depth: {map: M(4 + n), scene},
  crops: crops.map(([label, x, y]) => ({label: L(label), x, y})), colours: colours.map(hex => ({hex})), results: [], gallery: [], seo: {}}})
const projects = [
  project(1, 'scent', 'PERFUME STORE', '34% 50%', 'رائحة تُحكى بالصورة', 'تصوّر لمتجر عطور يربط تفاصيل المكوّنات بتجربة اختيار العطر.', 'ضوء واحد مائل يكشف لون العطر قبل أن يقرأ الزائر اسمه.', 'الصورة تبدأ التجربة، ثم تقود تفاصيل المكوّنات الزائر إلى الاختيار. الأحمر العميق يحمل الدفء، والحجر الخام يعطي الزجاج ثقله.',
    ['متجر إلكتروني', 'إخراج بصري', 'تجربة اختيار'], [['غطاء منحوت', 32, 16], ['ضوء يعبر العنبر', 34, 52], ['حافة الحجر', 46, 92]], ['#c34526', '#a9250e', '#5c0f03', '#0f0a08'], 0, 'object'),
  project(2, 'paper', 'BRAND IDENTITY', '40% 50%', 'هوية تبدأ من الورق', 'هوية تعتمد على ملمس الورق وتباين الحبر لتوحيد تجربة العلامة.', 'شعار محفور بلا حبر، ولمسة برتقالية واحدة.', 'العلامة تُلمس قبل أن تُقرأ. الورق الفاتح يحمل الحفر، والبطاقات الداكنة تحمل اللون، والخامة تجمعهما في تجربة واحدة.',
    ['هوية بصرية', 'مطبوعات', 'دليل استخدام'], [['حفر بلا حبر', 42, 30], ['لون واحد', 76, 40], ['بطاقة داكنة', 56, 74]], ['#d3cfc7', '#a7a197', '#544d43', '#131210'], 1, 'paper'),
  project(3, 'commerce', 'MOBILE EXPERIENCE', '46% 50%', 'عمارة في راحة يدك', 'تجربة رقمية لاستكشاف المساحات المعمارية ومقارنة تفاصيلها على الهاتف.', 'شاشة داكنة تترك المساحة للعمارة.', 'تسلسل واضح من المجموعة إلى القطعة، وعناوين كبيرة، ولون واحد للأفعال المهمة. يبقى التصفح هادئًا والصورة هي البطل.',
    ['تجربة هاتف', 'تصميم واجهات', 'محتوى بصري'], [['عنوان يقود النظر', 46, 40], ['من المجموعة إلى القطعة', 48, 74], ['إطار من الضوء', 58, 8]], ['#8d8c8a', '#4e4d4d', '#1f1f1e', '#ff582b'], 0, 'glass'),
]
const service = (n, key, title, summary, points, image) => ({id: id('c', 20 + n), kind: 'service', key, data: {title: L(title), slug: slugs(L(title)), summary: L(summary), points: texts(points), body: same(''), image: M(image), seo: {}}})
const services = [
  service(1, 'strategy', 'استراتيجية العلامة', 'نحدّد جمهورك ورسالتك وقنوات الوصول إليه.', ['الجمهور', 'الرسالة', 'قنوات الوصول'], 4),
  service(2, 'identity', 'الهوية والتصميم', 'نصمّم الشعار والألوان والخطوط ودليل الاستخدام.', ['الشعار', 'الألوان', 'الخطوط', 'دليل الاستخدام'], 2),
  service(3, 'stores', 'المواقع والمتاجر', 'نرسم رحلة المستخدم ونختبرها قبل التصميم والتطوير.', ['رحلة المستخدم', 'الاختبار', 'التصميم', 'التطوير'], 3),
  service(4, 'growth', 'التسويق والنمو', 'نراجع الحملات ونقيس أثرها على المبيعات.', ['مراجعة الحملات', 'قياس الأثر'], 1),
]
const article = (n, key, title, summary) => ({id: id('c', 40 + n), kind: 'article', key, data: {title: L(title), slug: slugs(L(title)), summary: L(summary), body: same(''), tags: [], seo: {}}})
const articles = [
  article(1, 'redesign', 'متى يحتاج متجرك لإعادة تصميم؟', 'ابدأ بمراجعة رحلة الشراء على الهاتف. لو كان التوقف عند الدفع، اختبر تبسيط الحقول وإظهار تكاليف التوصيل مبكرًا قبل تغيير التصميم بالكامل.'),
  article(2, 'consistency', 'كيف تحافظ على هويتك عبر القنوات؟', 'اعتمد دليلًا للألوان والخطوط ونبرة الكتابة. راجع إعلانًا وصفحة منتج ورسالة تأكيد معًا للتأكد من اتساق التجربة.'),
]

// ---------------------------------------------------------------- pages
const block = (name, type, props, more = {}) => ({id: 'home-' + name, type, schemaVersion: 1, variant: '', props, responsive: {base: {}, tablet: {}, mobile: {}}, motion: {preset: 'reveal'}, bindings: {}, ...more})
const process = [['نفهم الهدف', 'جلسة لفهم هدفك، ثم نحدّد نطاق العمل والمخرجات.'], ['نرسم المسار', 'نرسم رحلة المستخدم ونختبرها قبل التصميم.'], ['نصمّم ونطوّر', 'نحوّل المسار إلى واجهات، ثم إلى موقع يعمل.'], ['نقيس ونحسّن', 'نقيس أين يتوقف العميل، ونختبر ما يسهّل عليه الشراء.']]
export const goals = [['تطوير متجر أو موقع', 'تصميم وتطوير متجر أو موقع', 3], ['بناء هوية جديدة', 'استراتيجية وهوية بصرية', 2], ['زيادة المبيعات', 'تحليل رحلة الشراء وتحسين التحويل', 1], ['أحتاج استشارة', 'جلسة اكتشاف وتحديد الأولويات', 4]]
const home = {id: id('c', 60), kind: 'page', key: 'home', data: {
  title: L('مقناص | Miqnaas'), slug: {ar: 'home', en: 'home'}, seo: {description: L('من هوية علامتك إلى تجربة متجرك، نصمّم كل خطوة حول هدفك.'), ogTitle: L('نحوّل طموحك إلى أثر يُرى.'), image: M(8)}, blocks: [
    block('hero', 'hero', {eyebrow: same('MIQNAAS / DIGITAL STUDIO'), line1: L('نحوّل طموحك'), line2: L('إلى أثر يُرى.'), text: L('من هوية علامتك إلى تجربة متجرك، نصمّم كل خطوة حول هدفك.'), label: L('استكشف أعمالنا'), link: '#work'}, {variant: 'wing'}),
    block('strip', 'strip', {title: L('قطاعات نصمّم لها'), items: texts(['التجزئة', 'العطور', 'التقنية', 'الضيافة'])}),
    block('idea', 'brandStatement', {text: L('كل تفصيلة تُصنع لتُرى، وكل خطوة تُصمَّم لتبيع.')}),
    block('work', 'projectGrid', {anchor: 'work', eyebrow: same('01 / SELECTED WORK'), title: L('الأثر يتكلم عنّا.'), text: L('ثلاثة نماذج تصوّرية من تصميمنا. افتح أي مشروع لترى التفاصيل عن قرب.')}, {variant: 'film', bindings: {source: 'project', only: 'featured', limit: 6}}),
    block('services', 'serviceAccordion', {anchor: 'services', eyebrow: same('02 / EXPERTISE'), title: L('كيف نساعدك؟'), items: []}),
    block('finder', 'finder', {anchor: 'finder', eyebrow: same('03 / PROJECT FINDER'), title: L('خلّينا نبدأ بهدفك.'), hint: L('المسار المقترح'), label: L('ناقش مشروعك معنا'), items: goals.map(([text, plan, image]) => ({text: L(text), plan: L(plan), image: M(image)}))}),
    block('impact', 'journey', {anchor: 'impact', eyebrow: same('04 / IMPACT'), title: L('إزاي نعرف إن التجربة نجحت؟'), text: L('في المتجر، نتابع رحلة العميل من أول زيارة لحد إتمام الطلب. نقيس أين يتوقف، ونختبر التعديلات اللي تسهّل عليه الشراء.'), items: texts(['أول زيارة', 'تصفّح المنتجات', 'سلة الشراء', 'إتمام الطلب'])}),
    block('process', 'processTimeline', {anchor: 'process', eyebrow: same('05 / PROCESS'), title: L('من الفكرة للإطلاق.'), items: process.map(([a, b]) => ({title: L(a), text: L(b)}))}),
    block('faq', 'faq', {anchor: 'faq', eyebrow: same('06 / FAQ'), title: L('قبل ما نبدأ.'), items: [['كيف يبدأ التعاون؟', 'نبدأ بجلسة لفهم هدفك ثم نحدد نطاق العمل والمخرجات.'], ['كيف تتحدد التكلفة والمدة؟', 'حسب عدد الصفحات والتكاملات والمحتوى المتاح.'], ['هل أقدر أعدّل الموقع بعد التسليم؟', 'تتيح لوحة التحكم المخطط لها تعديل المحتوى والأعمال.']].map(([q, a]) => ({q: L(q), a: L(a)}))}),
    block('journal', 'articleList', {anchor: 'journal', eyebrow: same('07 / INSIGHTS'), title: L('من دفتر مقناص.'), items: []}),
  ]}}
const page = (n, key, title, slug, blocks, more = {}) => ({id: id('c', 60 + n), kind: 'page', key, draft: true, data: {title, slug, seo: {}, blocks: blocks.map((b, i) => ({...b, id: `${key}-${String(i + 1).padStart(2, '0')}`})), ...more}})
const opening = title => block('', 'hero', {eyebrow: same('MIQNAAS'), line1: title, line2: same(''), text: same(''), label: same(''), link: ''}, {variant: 'plain'})
const drafts = [
  page(1, 'about', L('عن مقناص'), {ar: 'عن-مقناص', en: 'about'}, [opening(L('عن مقناص')), {...home.data.blocks[2]}, {...home.data.blocks[7], props: {...home.data.blocks[7].props, anchor: '', eyebrow: same('PROCESS')}}]),
  page(2, 'work', L('أعمالنا'), {ar: 'اعمالنا', en: 'work'}, [opening(L('أعمالنا')), block('', 'projectGrid', {title: same(''), eyebrow: same(''), text: same('')}, {variant: 'cards', bindings: {source: 'project', only: 'all', limit: 24}})]),
  page(3, 'contact', L('تواصل معنا'), {ar: 'تواصل', en: 'contact'}, [opening(L('تواصل معنا')), block('', 'contact', {eyebrow: same(''), title: L('احكي لنا عن فكرتك.'), text: same(''), label: L('ابدأ مشروعك')})]),
  page(4, 'privacy', {ar: 'سياسة الخصوصية', en: 'Privacy policy'}, {ar: 'الخصوصية', en: 'privacy'}, [], {legal: true, approved: false}),
  page(5, 'terms', {ar: 'الشروط والأحكام', en: 'Terms and conditions'}, {ar: 'الشروط', en: 'terms'}, [], {legal: true, approved: false}),
]
const template = (n, key, title, blocks) => ({id: id('c', 80 + n), kind: 'template', key, draft: true, data: {title, blocks: blocks.map((b, i) => ({...b, id: `t${n}-${String(i + 1).padStart(2, '0')}`}))}})
const templates = [template(1, 'standard', {ar: 'صفحة عادية', en: 'Standard page'}, [opening({ar: 'عنوان الصفحة', en: 'Page heading'}), block('', 'richText', {title: same(''), text: {ar: 'اكتب هنا.', en: 'Write here.'}}), block('', 'contact', {eyebrow: same(''), title: L('احكي لنا عن فكرتك.'), text: same(''), label: L('ابدأ مشروعك')})])]

// ---------------------------------------------------------------- site parts
const link = (label, to) => ({label: L(label), link: to})
const globals = [
  {id: id('c', 90), kind: 'global', key: 'theme', data: {title: {ar: 'هوية الموقع', en: 'Theme'}, logo: 'miqnaas.', ember: '#ff582b', rust: '#923516', night: '#090909', paper: '#f8f6f1', stone: '#e9e6df', ink: '#181817', font: 'Alexandria', scale: 100, text: 17, gutter: 5, space: 7, radius: 8, pill: 40}},
  {id: id('c', 91), kind: 'global', key: 'header', data: {title: {ar: 'رأس الموقع', en: 'Header'}, links: [link('أعمالنا', '#work'), link('الخدمات', '#services'), link('عن مقناص', '#process'), link('تواصل معنا', '#contact')], label: L('ابدأ مشروعك'), link: 'brief', language: true, sticky: true}},
  {id: id('c', 92), kind: 'global', key: 'footer', data: {title: {ar: 'تذييل الموقع', en: 'Footer'}, wing: true, links: [link('الأعمال', '#work'), link('الخدمات', '#services'), link('الأسئلة الشائعة', '#faq')], columns: [], social: [], copyright: same(''), ...{label: L('ابدأ مشروعك'), link: 'brief'}, heading: undefined}},
]
globals[2].data.title = L('احكي لنا عن فكرتك.')
delete globals[2].data.heading

export const items = [...projects, ...services, ...articles, home, ...drafts, ...templates, ...globals].map((x, i, all) => ({...x, sort: all.filter((y, j) => j < i && y.kind === x.kind).length}))
/** The published part in the shape of published_content rows. */
export const rows = items.filter(x => !x.draft).map(x => ({item_id: x.id, kind: x.kind, key: x.key, sort: x.sort, featured_rank: x.rank ?? null, published_at: '', data: {...x.data, media: Object.fromEntries(media.map(m => [m.id, {source: 'static', path: m.path, small: m.small, kind: m.kind, w: m.w, h: m.h, alt: {ar: '', en: ''}}]))}}))
