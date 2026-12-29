// What content looks like. Used by the dashboard forms, the page builder, the build and,
// later, an MCP server. Field: {k: key, t: type, ar, en, ...}. l: true = one value per language.
//   text area rich slug bool number select color link media ref(kind, many) list(of)
const f = (k, t, ar, en, more = {}) => ({k, t, ar, en, ...more})
const T = (k, ar, en, more) => f(k, 'text', ar, en, {l: true, max: 200, ...more})
const A = (k, ar, en, more) => f(k, 'area', ar, en, {l: true, max: 1200, ...more})
const opt = (v, ar, en) => ({v, ar, en})

// ---------------------------------------------------------------- blocks
const heading = [T('eyebrow', 'السطر العلوي', 'Eyebrow'), T('title', 'العنوان', 'Heading')]
const anchor = f('anchor', 'text', 'معرّف القسم (للروابط)', 'Section id (for links)', {max: 40, pattern: '^[a-z][a-z0-9-]*$'})
const button = [T('label', 'نص الزر', 'Button text'), f('link', 'link', 'رابط الزر', 'Button link')]
const source = kind => f('items', 'ref', 'العناصر (فارغ = كل المنشور)', 'Items (empty = all published)', {kind, many: true})
const evidence = f('evidence', 'text', 'الدليل (داخلي، مطلوب للنشر)', 'Evidence (internal, required to publish)', {max: 300})

export const blocks = {
  hero: {ar: 'واجهة رئيسية', en: 'Hero', group: 'intro', variants: [opt('wing', 'الجناح ثلاثي الأبعاد', '3D wing'), opt('plain', 'نصّي', 'Text'), opt('media', 'مع صورة', 'With image')],
    guard: {wing: {ar: 'محرّك الجناح محمي. يمكنك تعديل النصوص والزر فقط.', en: 'The wing engine is protected. Only the text and button can be edited.'}},
    fields: [T('eyebrow', 'السطر العلوي', 'Eyebrow'), T('line1', 'السطر الأول', 'First line'), T('line2', 'السطر الثاني (برتقالي)', 'Second line (orange)'), A('text', 'الوصف', 'Text'), ...button, f('image', 'media', 'الصورة', 'Image', {kind: 'image', variants: ['media']})],
    make: {eyebrow: {ar: 'MIQNAAS', en: 'MIQNAAS'}, line1: {ar: 'عنوان الصفحة', en: 'Page heading'}, line2: {ar: '', en: ''}, text: {ar: '', en: ''}, label: {ar: '', en: ''}, link: ''}, variant: 'plain'},
  strip: {ar: 'شريط القطاعات', en: 'Industries strip', group: 'intro', fields: [T('title', 'العنوان', 'Label'), f('items', 'list', 'القطاعات', 'Industries', {max: 8, of: [T('text', 'النص', 'Text')]})], make: {title: {ar: 'قطاعات نصمّم لها', en: 'Industries we design for'}, items: []}},
  brandStatement: {ar: 'عبارة العلامة', en: 'Brand statement', group: 'intro', fields: [A('text', 'العبارة', 'Statement', {max: 220})], make: {text: {ar: 'عبارتك هنا.', en: 'Your statement here.'}}},
  projectGrid: {ar: 'المشاريع', en: 'Projects', group: 'work', variants: [opt('film', 'مشاهد بملء الشاشة', 'Full-screen scenes'), opt('cards', 'بطاقات', 'Cards')],
    fields: [...heading, A('text', 'الوصف', 'Text'), f('only', 'select', 'المصدر', 'Source', {options: [opt('featured', 'المشاريع المميزة', 'Featured projects'), opt('all', 'كل المنشور', 'All published')], bind: true}), f('limit', 'number', 'العدد الأقصى', 'Maximum', {min: 1, max: 24, bind: true}), T('emptyTitle', 'العنوان عندما لا توجد مشاريع', 'Heading while there are no projects'), A('emptyText', 'النص عندما لا توجد مشاريع', 'Text while there are no projects', {max: 500}), anchor],
    make: {eyebrow: {ar: 'WORK', en: 'WORK'}, title: {ar: 'أعمالنا', en: 'Our work'}, text: {ar: '', en: ''}}, bindings: {source: 'project', only: 'all', limit: 12}, variant: 'cards'},
  featuredProject: {ar: 'مشروع مميز', en: 'Featured project', group: 'work', fields: [f('project', 'ref', 'المشروع', 'Project', {kind: 'project'})], make: {project: null}},
  beforeAfter: {ar: 'قبل وبعد', en: 'Before and after', group: 'work', fields: [...heading, f('before', 'media', 'قبل', 'Before', {kind: 'image'}), f('after', 'media', 'بعد', 'After', {kind: 'image'})], make: {title: {ar: 'قبل وبعد', en: 'Before and after'}, before: null, after: null}},
  gallery: {ar: 'معرض صور', en: 'Media gallery', group: 'work', fields: [...heading, f('items', 'list', 'الصور', 'Images', {max: 24, of: [f('image', 'media', 'الصورة', 'Image', {kind: 'image'}), T('caption', 'التعليق', 'Caption')]})], make: {title: {ar: '', en: ''}, items: []}},
  serviceList: {ar: 'قائمة الخدمات', en: 'Service list', group: 'services', variants: [opt('', 'بطاقات', 'Cards'), opt('film', 'مشاهد بملء الشاشة', 'Full-screen scenes')], fields: [...heading, A('text', 'الوصف', 'Text'), source('service'), anchor], make: {title: {ar: 'خدماتنا', en: 'Services'}, items: []}},
  serviceAccordion: {ar: 'الخدمات القابلة للفتح', en: 'Service accordion', group: 'services', fields: [...heading, source('service'), anchor], make: {title: {ar: 'كيف نساعدك؟', en: 'How we help'}, items: []}},
  finder: {ar: 'اختيار الهدف', en: 'Goal finder', group: 'services', fields: [...heading, T('hint', 'نص المسار المقترح', 'Suggested path label'), T('label', 'نص الزر', 'Button text'), f('items', 'list', 'الأهداف', 'Goals', {min: 1, max: 6, of: [T('text', 'الهدف', 'Goal'), T('plan', 'المسار', 'Path'), f('image', 'media', 'الصورة', 'Image', {kind: 'image'})]}), anchor],
    make: {title: {ar: 'ابدأ بهدفك', en: 'Start with your goal'}, hint: {ar: 'المسار المقترح', en: 'Suggested path'}, label: {ar: 'ناقش مشروعك معنا', en: 'Discuss your project'}, items: [{text: {ar: 'هدف', en: 'Goal'}, plan: {ar: '', en: ''}, image: null}]}, once: true},
  journey: {ar: 'رحلة العميل', en: 'Customer journey', group: 'services', fields: [...heading, A('text', 'الوصف', 'Text'), f('items', 'list', 'المراحل', 'Stages', {min: 2, max: 4, of: [T('text', 'المرحلة', 'Stage')]}), anchor], make: {title: {ar: 'رحلة العميل', en: 'Customer journey'}, text: {ar: '', en: ''}, items: [{text: {ar: 'البداية', en: 'Start'}}, {text: {ar: 'النهاية', en: 'End'}}]}},
  processTimeline: {ar: 'خطوات العمل', en: 'Process timeline', group: 'services', fields: [...heading, f('items', 'list', 'الخطوات', 'Steps', {min: 2, max: 6, of: [T('title', 'العنوان', 'Title'), A('text', 'الوصف', 'Text')]}), anchor], make: {title: {ar: 'كيف نعمل', en: 'How we work'}, items: [{title: {ar: 'خطوة', en: 'Step'}, text: {ar: '', en: ''}}, {title: {ar: 'خطوة', en: 'Step'}, text: {ar: '', en: ''}}]}},
  logoMarquee: {ar: 'شعارات العملاء', en: 'Logo marquee', group: 'proof', fields: [T('title', 'العنوان', 'Label'), source('client')], make: {title: {ar: 'عملاؤنا', en: 'Clients'}, items: []}},
  statistics: {ar: 'أرقام', en: 'Statistics', group: 'proof', fields: [...heading, f('items', 'list', 'الأرقام', 'Figures', {max: 6, of: [f('value', 'text', 'الرقم', 'Figure', {max: 20}), T('label', 'الوصف', 'Label'), evidence]})], make: {title: {ar: '', en: ''}, items: []}},
  testimonials: {ar: 'آراء العملاء', en: 'Testimonials', group: 'proof', fields: [...heading, source('testimonial')], make: {title: {ar: 'آراء عملائنا', en: 'What clients say'}, items: []}},
  team: {ar: 'الفريق', en: 'Team', group: 'proof', fields: [...heading, source('member')], make: {title: {ar: 'الفريق', en: 'Team'}, items: []}},
  richText: {ar: 'نص', en: 'Rich text', group: 'content', fields: [T('title', 'العنوان', 'Heading'), f('text', 'rich', 'النص', 'Text', {l: true, max: 20000})], make: {title: {ar: '', en: ''}, text: {ar: 'اكتب هنا.', en: 'Write here.'}}},
  faq: {ar: 'أسئلة شائعة', en: 'FAQ', group: 'content', fields: [...heading, f('items', 'list', 'الأسئلة', 'Questions', {max: 30, of: [T('q', 'السؤال', 'Question'), A('a', 'الإجابة', 'Answer')]}), anchor], make: {title: {ar: 'أسئلة شائعة', en: 'FAQ'}, items: []}},
  articleList: {ar: 'المقالات', en: 'Articles', group: 'content', fields: [...heading, source('article'), anchor], make: {title: {ar: 'مقالات', en: 'Insights'}, items: []}},
  video: {ar: 'فيديو', en: 'Video', group: 'content', fields: [T('title', 'العنوان', 'Heading'), f('video', 'media', 'الفيديو', 'Video', {kind: 'video'}), f('poster', 'media', 'صورة الغلاف', 'Poster', {kind: 'image'})], make: {title: {ar: '', en: ''}, video: null, poster: null}},
  contact: {ar: 'نموذج التواصل', en: 'Contact', group: 'action', fields: [...heading, A('text', 'الوصف', 'Text'), T('label', 'نص الزر', 'Button text')], make: {title: {ar: 'لنتحدث عن مشروعك', en: 'Tell us about your project'}, text: {ar: '', en: ''}, label: {ar: 'ابدأ مشروعك', en: 'Start a project'}}},
  cta: {ar: 'دعوة للإجراء', en: 'Call to action', group: 'action', fields: [T('title', 'العنوان', 'Heading'), A('text', 'الوصف', 'Text'), ...button], make: {title: {ar: 'جاهز للبدء؟', en: 'Ready to start?'}, text: {ar: '', en: ''}, label: {ar: 'ابدأ مشروعك', en: 'Start a project'}, link: 'brief'}},
}
export const blockGroups = {intro: ['البداية', 'Opening'], work: ['الأعمال', 'Work'], services: ['الخدمات', 'Services'], proof: ['الثقة', 'Proof'], content: ['المحتوى', 'Content'], action: ['التواصل', 'Action']}

// Layout and style use names from this list only, never free CSS.
export const styles = {
  background: {ar: 'الخلفية', en: 'Background', options: [opt('', 'الافتراضي', 'Default'), opt('paper', 'فاتح', 'Paper'), opt('stone', 'حجري', 'Stone'), opt('night', 'داكن', 'Night'), opt('ember', 'برتقالي', 'Ember')]},
  align: {ar: 'المحاذاة', en: 'Alignment', responsive: true, options: [opt('', 'الافتراضي', 'Default'), opt('start', 'البداية', 'Start'), opt('center', 'الوسط', 'Centre')]},
  space: {ar: 'المسافة الرأسية', en: 'Vertical space', responsive: true, options: [opt('', 'الافتراضي', 'Default'), opt('s', 'صغيرة', 'Small'), opt('m', 'متوسطة', 'Medium'), opt('l', 'كبيرة', 'Large')]},
  width: {ar: 'عرض المحتوى', en: 'Content width', responsive: true, options: [opt('', 'الافتراضي', 'Default'), opt('narrow', 'ضيق', 'Narrow')]},
  hide: {ar: 'إخفاء', en: 'Hide', responsive: true, bool: true},
}
export const devices = {base: ['كل الشاشات', 'All screens'], tablet: ['الجهاز اللوحي', 'Tablet'], mobile: ['الهاتف', 'Mobile']}
export const motions = [opt('reveal', 'ظهور تدريجي', 'Reveal'), opt('none', 'بدون حركة', 'None')]
// Scroll scenes own their layout: padding or width would break the pinned stage.
export const fixedLayout = b => ['brandStatement', 'journey', 'processTimeline'].includes(b.type) || (b.type === 'hero' && b.variant === 'wing') || (['projectGrid', 'serviceList'].includes(b.type) && b.variant === 'film') || b.type === 'featuredProject'

// ---------------------------------------------------------------- content kinds
const slug = f('slug', 'slug', 'الرابط', 'Address', {l: true})
const seo = f('seo', 'group', 'الظهور في البحث', 'Search appearance', {tab: 'seo', of: [T('title', 'عنوان الصفحة', 'Page title', {max: 70}), A('description', 'الوصف', 'Description', {max: 170}), T('ogTitle', 'عنوان المشاركة', 'Sharing title', {max: 90}), A('ogDescription', 'وصف المشاركة', 'Sharing description', {max: 200}), f('image', 'media', 'صورة المشاركة', 'Sharing image', {kind: 'image'}), f('canonical', 'text', 'الرابط الأساسي (اختياري)', 'Canonical URL (optional)', {max: 300, pattern: '^(https://.+)?$'}), f('noindex', 'bool', 'إخفاء من محركات البحث', 'Hide from search engines')]})
const depth = f('depth', 'group', 'المشهد الحي (اختياري)', 'Live scene (optional)', {tab: 'media', of: [f('map', 'media', 'خريطة العمق', 'Depth map', {kind: 'image'}), f('scene', 'select', 'نوع الإضاءة', 'Lighting', {options: [opt('object', 'منتج أمام جدار', 'Object and wall'), opt('paper', 'ورق ومطبوعات', 'Paper'), opt('glass', 'شاشة أو زجاج', 'Screen or glass')]})]})
const title = T('title', 'العنوان', 'Title', {required: true})

export const kinds = {
  page: {ar: 'الصفحات', en: 'Pages', one: ['صفحة', 'Page'], area: 'content', public: true, fields: [title, slug, f('legal', 'bool', 'صفحة قانونية', 'Legal page'), f('approved', 'bool', 'النص القانوني معتمد من الشركة', 'Legal text approved by the company', {when: d => d.legal}), seo]},
  project: {ar: 'المشاريع', en: 'Projects', one: ['مشروع', 'Project'], area: 'content', public: true, fields: [title, slug, f('concept', 'bool', 'نموذج تصوّري (وليس عملًا لعميل)', 'Concept (not client work)'), f('tag', 'text', 'التصنيف الظاهر على الصورة', 'Label on the image', {max: 40}), A('summary', 'وصف قصير', 'Short description', {max: 300}), T('lead', 'الجملة الافتتاحية', 'Opening line', {max: 240}), A('body', 'الوصف الكامل', 'Full description', {max: 4000}),
    A('challenge', 'التحدي', 'Challenge', {max: 2000, tab: 'story'}), A('strategy', 'الاستراتيجية', 'Strategy', {max: 2000, tab: 'story'}), A('solution', 'الحل', 'Solution', {max: 2000, tab: 'story'}), f('scope', 'list', 'المخرجات', 'Deliverables', {max: 10, tab: 'story', of: [T('text', 'النص', 'Text')]}),
    f('results', 'list', 'النتائج', 'Results', {max: 6, tab: 'story', note: ['لا تُنشر أي نتيجة دون دليل.', 'A result without evidence cannot be published.'], of: [f('value', 'text', 'القيمة', 'Value', {max: 20}), T('label', 'الوصف', 'Label'), evidence]}),
    f('client', 'ref', 'العميل', 'Client', {kind: 'client', tab: 'facts'}), T('industry', 'القطاع', 'Industry', {tab: 'facts'}), f('services', 'ref', 'الخدمات', 'Services', {kind: 'service', many: true, tab: 'facts'}), f('tags', 'ref', 'الوسوم', 'Tags', {kind: 'term', many: true, tab: 'facts'}), f('date', 'text', 'التاريخ (سنة أو سنة-شهر)', 'Date (year or year-month)', {tab: 'facts', pattern: '^(\\d{4}(-\\d{2})?)?$'}), f('goal', 'number', 'رقم الهدف في اختيار الهدف', 'Goal number in the finder', {min: 0, max: 5, tab: 'facts'}),
    f('cover', 'media', 'الصورة الرئيسية', 'Cover image', {kind: 'image', required: true, tab: 'media'}), f('focus', 'text', 'نقطة التركيز', 'Focus point', {tab: 'media', pattern: '^(\\d{1,3}% \\d{1,3}%)?$', hint: ['مثال: 40% 50%', 'Example: 40% 50%']}), depth,
    f('crops', 'list', 'التفاصيل المقرّبة', 'Close-ups', {max: 6, tab: 'media', of: [T('label', 'التعليق', 'Caption'), f('x', 'number', 'أفقي %', 'Horizontal %', {min: 0, max: 100}), f('y', 'number', 'رأسي %', 'Vertical %', {min: 0, max: 100})]}), f('gallery', 'list', 'صور إضافية', 'Gallery', {max: 20, tab: 'media', of: [f('image', 'media', 'الصورة', 'Image', {kind: 'image'}), T('caption', 'التعليق', 'Caption')]}), f('video', 'media', 'فيديو', 'Video', {kind: 'video', tab: 'media'}), f('model', 'media', 'ملف ثلاثي الأبعاد (للحفظ فقط)', '3D file (stored only)', {kind: 'model', tab: 'media'}), f('colours', 'list', 'ألوان المشروع', 'Colours', {max: 6, tab: 'media', of: [f('hex', 'color', 'اللون', 'Colour')]}), seo]},
  service: {ar: 'الخدمات', en: 'Services', one: ['خدمة', 'Service'], area: 'content', public: true, fields: [title, slug, A('summary', 'الوصف', 'Description', {max: 400}), f('points', 'list', 'النقاط', 'Points', {max: 10, of: [T('text', 'النص', 'Text')]}), f('body', 'rich', 'التفاصيل', 'Details', {l: true, max: 12000}), f('category', 'ref', 'المجموعة', 'Category', {kind: 'term'}), f('image', 'media', 'الصورة', 'Image', {kind: 'image'}), f('tag', 'text', 'التصنيف الظاهر على الصورة', 'Label on the image', {max: 40, tab: 'media'}), f('focus', 'text', 'نقطة التركيز', 'Focus point', {tab: 'media', pattern: '^(\\d{1,3}% \\d{1,3}%)?$', hint: ['مثال: 40% 50%', 'Example: 40% 50%']}), depth, seo]},
  article: {ar: 'المقالات', en: 'Articles', one: ['مقال', 'Article'], area: 'content', public: true, fields: [title, slug, A('summary', 'الملخص', 'Summary', {max: 500}), f('body', 'rich', 'النص', 'Body', {l: true, max: 40000}), f('image', 'media', 'الصورة', 'Image', {kind: 'image'}), f('tags', 'ref', 'الوسوم', 'Tags', {kind: 'term', many: true}), seo]},
  client: {ar: 'العملاء', en: 'Clients', one: ['عميل', 'Client'], area: 'content', fields: [T('title', 'الاسم', 'Name', {required: true}), f('logo', 'media', 'الشعار', 'Logo', {kind: 'image'}), f('url', 'text', 'الموقع', 'Website', {pattern: '^(https://.+)?$'}), f('authorized', 'bool', 'وافق العميل على ظهور اسمه وشعاره', 'The client agreed to be named')]},
  testimonial: {ar: 'آراء العملاء', en: 'Testimonials', one: ['رأي', 'Testimonial'], area: 'content', fields: [T('title', 'اسم القائل', 'Name', {required: true}), T('role', 'المنصب والشركة', 'Role and company'), A('quote', 'النص', 'Quote', {max: 800}), f('photo', 'media', 'الصورة', 'Photo', {kind: 'image'}), f('verified', 'bool', 'النص حقيقي ولدينا إذن بنشره', 'The quote is real and approved for publishing')]},
  member: {ar: 'الفريق', en: 'Team', one: ['عضو', 'Member'], area: 'content', fields: [T('title', 'الاسم', 'Name', {required: true}), T('role', 'الدور', 'Role'), A('bio', 'نبذة', 'Bio', {max: 600}), f('photo', 'media', 'الصورة', 'Photo', {kind: 'image'})]},
  term: {ar: 'التصنيفات والوسوم', en: 'Categories and tags', one: ['وسم', 'Tag'], area: 'content', fields: [T('title', 'الاسم', 'Name', {required: true}), slug]},
  template: {ar: 'القوالب', en: 'Templates', one: ['قالب', 'Template'], area: 'design', fields: [title]},
  section: {ar: 'الأقسام المحفوظة', en: 'Saved sections', one: ['قسم', 'Section'], area: 'design', fields: [title]},
  global: {ar: 'عناصر الموقع', en: 'Site parts', one: ['عنصر', 'Part'], area: 'design', fields: []},
}

const menu = f('links', 'list', 'الروابط', 'Links', {max: 8, of: [T('label', 'النص', 'Text'), f('link', 'link', 'الرابط', 'Link')]})
export const globals = {
  theme: {ar: 'هوية الموقع', en: 'Theme', fields: [
    f('logo', 'text', 'نص الشعار', 'Logo text', {max: 30}), f('logoDark', 'media', 'شعار للخلفية الداكنة (اختياري)', 'Logo for dark backgrounds (optional)', {kind: 'image'}), f('favicon', 'media', 'أيقونة المتصفح (اختياري)', 'Browser icon (optional)', {kind: 'image'}),
    f('ember', 'color', 'اللون الأساسي', 'Primary', {tab: 'colours'}), f('rust', 'color', 'الأساسي على الخلفية الفاتحة', 'Primary on light', {tab: 'colours'}), f('night', 'color', 'الخلفية الداكنة', 'Dark background', {tab: 'colours'}), f('paper', 'color', 'الخلفية الفاتحة', 'Light background', {tab: 'colours'}), f('stone', 'color', 'الخلفية الثانوية', 'Second background', {tab: 'colours'}), f('ink', 'color', 'لون النص', 'Text', {tab: 'colours'}),
    f('font', 'select', 'خط العناوين', 'Heading font', {tab: 'type', options: [opt('Alexandria', 'Alexandria', 'Alexandria'), opt('Inter', 'Inter (للإنجليزية)', 'Inter (English)')]}), f('scale', 'number', 'حجم العناوين %', 'Heading size %', {tab: 'type', min: 80, max: 115}), f('text', 'number', 'حجم النص بالبكسل', 'Text size in px', {tab: 'type', min: 15, max: 20}),
    f('gutter', 'number', 'الهامش الجانبي %', 'Side margin %', {tab: 'layout', min: 3, max: 9}), f('space', 'number', 'المسافة بين الأقسام %', 'Section spacing %', {tab: 'layout', min: 4, max: 11}), f('radius', 'number', 'استدارة الحقول بالبكسل', 'Field radius in px', {tab: 'layout', min: 0, max: 28}), f('pill', 'number', 'استدارة الأزرار بالبكسل', 'Button radius in px', {tab: 'layout', min: 0, max: 60})]},
  header: {ar: 'رأس الموقع', en: 'Header', fields: [menu, T('label', 'نص الزر', 'Button text'), f('link', 'link', 'رابط الزر', 'Button link'), f('language', 'bool', 'إظهار تبديل اللغة', 'Show language switch'), f('sticky', 'bool', 'تثبيت عند التمرير', 'Stick while scrolling')]},
  motion: {ar: 'الحركة', en: 'Motion', fields: [
    f('enabled', 'bool', 'تفعيل حركة التمرير', 'Scroll animation'), f('opening', 'bool', 'الافتتاحية المتحركة (مرة واحدة في كل زيارة)', 'Opening animation (once per visit)'), f('wing', 'bool', 'الجناح ثلاثي الأبعاد (عند الإيقاف تظهر صورته الثابتة)', '3D wing (when off, its still image is shown)'), f('scenes', 'bool', 'الإضاءة الحية في صور المشاريع', 'Live light in project photos'),
    f('intensity', 'select', 'شدة الحركة', 'Intensity', {options: [opt('full', 'كاملة', 'Full'), opt('calm', 'هادئة', 'Calm')]}), f('reveal', 'number', 'مدة الظهور (مللي ثانية)', 'Reveal duration (ms)', {min: 300, max: 1400}), f('hover', 'bool', 'تأثيرات مؤشر الفأرة', 'Pointer effects'),
    f('quality', 'select', 'جودة العرض', 'Render quality', {options: [opt('auto', 'تلقائية: تقل الحدة فقط إن تأخرت الإطارات', 'Automatic: sharpness drops only when frames are late'), opt('high', 'الأعلى دائمًا', 'Always highest'), opt('light', 'أخف على الأجهزة الضعيفة', 'Lighter on weak devices')]})]},
  footer: {ar: 'تذييل الموقع', en: 'Footer', fields: [T('title', 'العنوان', 'Heading'), T('label', 'نص الزر', 'Button text'), f('link', 'link', 'رابط الزر', 'Button link'), menu, f('columns', 'list', 'أعمدة إضافية', 'Extra columns', {max: 4, of: [T('title', 'العنوان', 'Title'), A('text', 'النص', 'Text', {max: 400}), menu]}), f('social', 'list', 'حسابات التواصل', 'Social links', {max: 8, of: [f('label', 'text', 'الاسم', 'Name', {max: 30}), f('link', 'link', 'الرابط', 'Link')]}), T('copyright', 'حقوق النشر', 'Copyright'), f('wing', 'bool', 'إظهار الجناح', 'Show the wing')]},
}

// ---------------------------------------------------------------- helpers
export const fieldsOf = (kind, key) => kind === 'global' ? globals[key]?.fields || [] : kinds[kind]?.fields || []
export const uid = () => 'b' + crypto.randomUUID().replace(/-/g, '').slice(0, 11)
export const newBlock = type => ({id: uid(), type, schemaVersion: 1, variant: blocks[type].variant || '', props: structuredClone(blocks[type].make), responsive: {base: {}, tablet: {}, mobile: {}}, motion: {preset: 'reveal'}, bindings: structuredClone(blocks[type].bindings || {})})
export const safeLink = v => typeof v === 'string' && (v === '' || v === 'brief' || /^#[a-z][a-z0-9-]*$/.test(v) || /^page:[a-z0-9-]+$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v) || /^mailto:[^\s"'<>]+@[^\s"'<>]+$/.test(v) || /^tel:\+?[0-9 -]+$/.test(v))
export const slugify = text => String(text || '').trim().toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/[^a-z0-9\u0621-\u064A\u0660-\u0669]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)
const filled = v => v !== null && v !== undefined && v !== ''

/** Problems in a document: [{path, code, ...}]. The same check runs in the dashboard and before publishing. */
export function validate(kind, doc, key) {
  const out = [], add = (path, code, more) => out.push({path, code, ...more})
  const walk = (fields, value, path, variant) => {
    for (const x of fields) {
      if (x.variants && !x.variants.includes(variant)) continue
      const v = value?.[x.k], at = path + x.k
      if (x.t === 'group') { walk(x.of, v || {}, at + '.'); continue }
      if (x.t === 'list') {
        if (v !== undefined && !Array.isArray(v)) { add(at, 'type'); continue }
        if ((v?.length || 0) > (x.max || 60)) add(at, 'many', {max: x.max})
        if ((v?.length || 0) < (x.min || 0)) add(at, 'few', {min: x.min})
        ;(v || []).forEach((item, i) => walk(x.of, item, `${at}.${i}.`)); continue
      }
      const values = x.l ? [['ar', v?.ar], ['en', v?.en]] : [['', v]]
      if (x.required && !filled(x.l ? v?.ar?.trim?.() : v)) add(at, 'required')
      for (const [lang, one] of values) {
        if (!filled(one)) continue
        const where = lang ? `${at}.${lang}` : at
        if (['text', 'area', 'rich', 'slug'].includes(x.t)) {
          if (typeof one !== 'string') add(where, 'type')
          else if (x.max && one.length > x.max) add(where, 'long', {max: x.max})
          else if (x.pattern && !new RegExp(x.pattern).test(one)) add(where, 'format')
          else if (x.t === 'slug' && slugify(one) !== one) add(where, 'format')
        }
        if (x.t === 'number' && (typeof one !== 'number' || one < (x.min ?? -1e9) || one > (x.max ?? 1e9))) add(where, 'range', {min: x.min, max: x.max})
        if (x.t === 'color' && !/^#[0-9a-f]{6}$/i.test(one)) add(where, 'format')
        if (x.t === 'link' && !safeLink(one)) add(where, 'link')
        if (x.t === 'select' && !x.options.some(o => o.v === one)) add(where, 'format')
        if (['media', 'ref'].includes(x.t) && ![].concat(one).every(id => /^[0-9a-f-]{36}$/.test(id))) add(where, 'type')
      }
    }
  }
  walk(fieldsOf(kind, key), doc, '')
  const seen = new Set()
  ;(doc.blocks || []).forEach((b, i) => {
    const s = blocks[b.type], at = `blocks.${i}.`
    if (!s) return add(at + 'type', 'unknown')
    if (seen.has(b.id)) add(at + 'id', 'repeat'); seen.add(b.id)
    if (s.variants && !s.variants.some(o => o.v === b.variant)) add(at + 'variant', 'format')
    if (s.once && doc.blocks.filter(x => x.type === b.type).length > 1) add(at + 'type', 'once')
    walk(s.fields.filter(x => !x.bind), b.props, at + 'props.', b.variant)
    for (const device of Object.keys(devices)) for (const [k, v] of Object.entries(b.responsive?.[device] || {})) if (!styles[k] || (styles[k].bool ? typeof v !== 'boolean' : !styles[k].options.some(o => o.v === v))) add(at + 'responsive', 'format')
  })
  if (doc.blocks?.filter(b => b.type === 'hero' && b.variant === 'wing').length > 1) add('blocks', 'once')
  return out
}
/** Localised texts that still need English. */
export function untranslated(kind, doc, key) {
  let n = 0
  const walk = (fields, v) => { for (const x of fields) { const one = v?.[x.k]; if (x.t === 'group') walk(x.of, one); else if (x.t === 'list') (one || []).forEach(i => walk(x.of, i)); else if (x.l && x.t !== 'slug' && one?.ar?.trim() && !one?.en?.trim()) n++ } }
  walk(fieldsOf(kind, key).filter(x => x.k !== 'seo'), doc); (doc.blocks || []).forEach(b => walk(blocks[b.type]?.fields || [], b.props))
  return n
}
/** What search results still miss. */
export function seoGaps(doc) {
  const gaps = [], s = doc.seo || {}
  for (const l of ['ar', 'en']) { if (!s.title?.[l] && !doc.title?.[l]) gaps.push('title.' + l); if (!s.description?.[l] && !doc.summary?.[l]) gaps.push('description.' + l) }
  if (!s.image && !doc.cover && !doc.image) gaps.push('image')
  return gaps
}
