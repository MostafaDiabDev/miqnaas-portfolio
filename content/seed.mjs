// The website's first content. It fills a new database once (tools/build_seed_sql.mjs); after that, editing happens in
// Miqnaas Studio. It holds no clients, projects, quotes or figures: those are added when they are real and approved.
import {categories, services as offers} from './services.mjs'
import {slugify} from '../src/studio/schema.js'

const l = (ar, en) => ({ar, en}), same = text => l(text, text), none = same('')
const id = (group, n) => `${group}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const texts = (...list) => list.map(([ar, en]) => ({text: l(ar, en)}))

// ---------------------------------------------------------------- files shipped with the site
const file = (n, path, title, more = {}) => ({id: id('a', n), path, kind: 'image', mime: 'image/webp', w: 1536, h: 1024, title, ...more})
export const media = [
  file(1, '1.webp', 'Illustration: product light', {small: '1-sm.webp', alt: l('زجاجة على حجر تحت ضوء مائل، صورة توضيحية', 'A bottle on stone in slanted light, illustrative image')}),
  file(2, '2.webp', 'Illustration: paper and print', {small: '2-sm.webp', alt: l('بطاقات وأوراق مطبوعة على حجر، صورة توضيحية', 'Printed cards and paper on stone, illustrative image')}),
  file(3, '3.webp', 'Illustration: store on a phone', {small: '3-sm.webp', alt: l('واجهة متجر على هاتف، صورة توضيحية', 'A store interface on a phone, illustrative image')}),
  file(4, 'wing.webp', 'Titanium wing', {w: 1024, h: 1024, alt: l('جناح من التيتانيوم', 'A titanium wing')}),
  file(5, '1-map.webp', 'Depth map: product light', {w: 1920, h: 854}), file(6, '2-map.webp', 'Depth map: paper', {w: 1920, h: 854}), file(7, '3-map.webp', 'Depth map: phone', {w: 1920, h: 854}),
  file(8, 'share.jpg', 'Sharing image', {mime: 'image/jpeg', w: 1200, h: 630}), file(9, 'wing.glb', 'Wing model', {kind: 'model', mime: 'model/gltf-binary', w: null, h: null}),
]
const M = n => id('a', n)

// ---------------------------------------------------------------- services and their categories
const terms = categories.map(([key, title, slug], i) => ({id: id('c', 110 + i), kind: 'term', key, data: {title, slug}}))
const category = Object.fromEntries(terms.map(x => [x.key, x.id]))
const services = offers.map((s, i) => ({id: id('c', 120 + i), kind: 'service', key: s.key, data: {title: s.title, slug: s.slug, summary: s.summary, points: s.points.map(text => ({text})), body: s.body, category: category[s.category], image: s.image ? M(s.image) : null, tag: s.tag || '', focus: s.focus || '', depth: s.scene ? {map: M(4 + s.image), scene: s.scene} : {}, seo: {description: s.seo}}}))
const S = key => services.find(s => s.key === key).id

// ---------------------------------------------------------------- articles
const article = (n, key, title, slug, summary, body) => ({id: id('c', 40 + n), kind: 'article', key, data: {title, slug, summary, body, tags: [], seo: {}}})
const articles = [
  article(1, 'redesign', l('متى يحتاج متجرك إلى إعادة تصميم؟', 'When does your store need a redesign?'), l('متى-تعيد-تصميم-متجرك', 'when-to-redesign-your-store'),
    l('ابدأ برحلة الشراء على الهاتف قبل أن تغيّر الشكل كله. أحيانًا تكفي خطوة واحدة.', 'Start with the purchase journey on a phone before you change the whole look. Sometimes one step is enough.'),
    l(`إعادة التصميم قرار مكلف، ولا تكون دائمًا الحل. قبل أن تبدأ، راجع متجرك كما يراه العميل.

## ثلاث علامات تستحق الانتباه
- يصل الزوار إلى صفحة المنتج ثم يغادرون دون إضافته إلى السلة
- تمتلئ السلال ولا يكتمل الطلب
- يسألك العملاء في الرسائل عن معلومات يُفترض أنها في الصفحة

## جرّب هذا أولًا
اشترِ من متجرك بنفسك من الهاتف. لاحظ أين توقفت ولماذا. اختصر الحقول غير الضرورية، وأظهر تكلفة التوصيل مبكرًا، واجعل سياسة الاسترجاع سهلة الوصول.

## متى تعيد التصميم فعلًا
عندما تتكرر المشكلة في أكثر من صفحة، أو تتغير هويتك أو منتجاتك، أو تصبح إضافة أي شيء جديد أصعب من البدء من جديد.`, `A redesign is an expensive decision, and not always the answer. Before you begin, look at your store the way a customer does.

## Three signs worth attention
- Visitors reach a product page and leave without adding it to the basket
- Baskets fill up but orders are not completed
- Customers message you for information that should be on the page

## Try this first
Buy something from your own store on a phone. Notice where you stopped and why. Remove fields you do not need, show the delivery cost early, and make the returns policy easy to find.

## When to really redesign
When the same problem appears on several pages, when your identity or products have changed, or when adding anything new has become harder than starting again.`)),
  article(2, 'consistency', l('كيف تحافظ على هويتك عبر القنوات؟', 'How do you keep your identity consistent?'), l('هوية-متسقة-عبر-القنوات', 'keeping-your-identity-consistent'),
    l('ضع إعلانًا وصفحة منتج ورسالة تأكيد جنبًا إلى جنب. هل تبدو من الشركة نفسها؟', 'Put an ad, a product page and a confirmation message side by side. Do they look like the same company?'),
    l(`يرى العميل علامتك في أماكن كثيرة قبل أن يشتري. كل اختلاف صغير بينها يطرح سؤالًا: هل أنا في المكان الصحيح؟

## ما الذي يجب أن يتفق
- الألوان والخطوط وأسلوب الصور
- نبرة الكتابة وطريقة مخاطبة العميل
- أسماء المنتجات والعروض

## اختبار بسيط
اجمع آخر إعلان، وصفحة منتج، ورسالة تأكيد طلب، ومنشورًا على التواصل. ضعها في صفحة واحدة واسأل شخصًا من خارج الفريق: ما الذي لا ينتمي؟

## اجعل الاتساق سهلًا
دليل مختصر يستخدمه الفريق أفضل من دليل طويل لا يفتحه أحد. ابدأ بصفحة واحدة: الألوان، والخط، وثلاثة أمثلة لما نقوله وما لا نقوله.`, `Customers see your brand in many places before they buy. Every small difference raises a question: am I in the right place?

## What should agree
- Colour, typography and image style
- Tone of voice and how you address the customer
- Names of products and offers

## A simple test
Collect your latest ad, a product page, an order confirmation and a social post. Put them on one page and ask someone outside the team: what does not belong?

## Make consistency easy
A short guide the team uses is better than a long one nobody opens. Start with one page: the colours, the typeface, and three examples of what we say and what we do not.`)),
]

// ---------------------------------------------------------------- pages
const block = (name, type, props, more = {}) => ({id: 'home-' + name, type, schemaVersion: 1, variant: '', props, responsive: {base: {}, tablet: {}, mobile: {}}, motion: {preset: 'reveal'}, bindings: {}, ...more})
const start = l('ابدأ مشروعك', 'Start a project')
/** The goals in the finder and in the first step of the project brief: same order, so a choice carries over. */
const goals = [
  [l('أحتاج متجرًا على سلة أو زد', 'I need a Salla or Zid store'), l('تصميم المتجر وتطويره حول رحلة الشراء', 'Store design and development around the purchase journey'), 3],
  [l('أحتاج موقعًا أو تجربة رقمية', 'I need a website or digital experience'), l('تصميم وتطوير موقع مخصص سهل التحديث', 'A custom website that is easy to update'), 4],
  [l('أبني علامة أو أجددها', 'I am building or renewing a brand'), l('استراتيجية العلامة ثم الهوية البصرية', 'Brand strategy, then visual identity'), 2],
  [l('أريد تسويقًا أفضل', 'I want better marketing'), l('خطة قنوات وحملات مع قياس واضح', 'A channel and campaign plan with clear measurement'), 1],
]
const steps = [
  [l('نفهم الهدف', 'Understand the goal'), l('جلسة نتعرف فيها على نشاطك وهدفك، ثم نتفق على النطاق والمخرجات.', 'A session to understand your business and goal, then we agree the scope and deliverables.')],
  [l('نرسم المسار', 'Map the path'), l('نخطط الرحلة والمحتوى ونراجعهما معك قبل التصميم.', 'We plan the journey and the content, and review both with you before design.')],
  [l('نصمّم وننفّذ', 'Design and build'), l('نحوّل الخطة إلى تصميم، ثم إلى متجر أو موقع أو حملة تعمل.', 'We turn the plan into design, then into a working store, website or campaign.')],
  [l('نقيس ونحسّن', 'Measure and improve'), l('نتابع ما يحدث فعلًا بعد الإطلاق، ونقترح الخطوة التالية بناءً عليه.', 'We follow what actually happens after launch and base the next step on it.')],
]
const statement = block('idea', 'brandStatement', {text: l('نربط الإبداع بالاستراتيجية، لتخدم كل خطوة هدفًا واضحًا.', 'We connect creativity with strategy, so every step serves a clear goal.')})
const process = block('process', 'processTimeline', {anchor: 'process', eyebrow: same('05 / PROCESS'), title: l('من الهدف إلى الأثر.', 'From goal to outcome.'), items: steps.map(([title, text]) => ({title, text}))})
const work = {emptyTitle: l('أعمال تستحق أن تُروى كما حدثت.', 'Work worth telling as it happened.'), emptyText: l('ننشر دراسات الحالة بعد موافقة أصحابها، وبنتائج يمكن التحقق منها. إلى ذلك الحين يسعدنا أن نتحدث معك مباشرة عن خبرة الفريق وما يناسب مشروعك.', 'We publish case studies once their owners approve them, with results that can be checked. Until then, we are glad to talk with you directly about the team’s experience and what suits your project.')}
const home = {id: id('c', 60), kind: 'page', key: 'home', data: {
  title: l('مقناص | تجارب رقمية وتسويق ومتاجر إلكترونية', 'Miqnaas | Digital marketing, stores and experiences'), slug: same('home'),
  seo: {description: l('من بناء الهوية إلى تطوير متجرك على سلة أو زد وإدارة حملاتك: نربط الإبداع والاستراتيجية بتجارب رقمية مصممة حول أهدافك.', 'From brand strategy and Salla or Zid stores to marketing and digital development, we create experiences built around your business goals.'), ogTitle: l('نصنع تجارب رقمية تدفع علامتك للنمو.', 'Digital experiences designed for growth.'), image: M(8)}, blocks: [
    block('hero', 'hero', {eyebrow: same('MIQNAAS / DIGITAL GROWTH'), line1: l('تجارب رقمية', 'Digital experiences'), line2: l('تدفع علامتك للنمو.', 'designed for growth.'), text: l('من بناء الهوية إلى تطوير متجرك وإدارة حملاتك، نربط الإبداع والاستراتيجية بتجارب رقمية مصممة حول أهدافك.', 'From brand strategy and e-commerce to marketing and digital development, we create experiences built around your business goals.'), label: l('اكتشف خدماتنا', 'Explore our services'), link: '#expertise'}, {variant: 'wing'}),
    block('strip', 'strip', {title: l('ما نقدمه', 'What we do'), items: texts(['الهوية والإبداع', 'Brand and creative'], ['متاجر سلة وزد', 'Salla and Zid stores'], ['المواقع', 'Websites'], ['التسويق الرقمي', 'Digital marketing'])}),
    statement,
    block('offer', 'serviceList', {anchor: 'expertise', eyebrow: same('01 / EXPERTISE'), title: l('خبرة واحدة متصلة.', 'One connected practice.'), text: l('العلامة والمتجر والتسويق تعمل معًا أو لا تعمل. لذلك نخطط لها كتجربة واحدة.', 'Brand, store and marketing work together or not at all. So we plan them as one experience.'), items: ['identity', 'ecommerce', 'marketing'].map(S)}, {variant: 'film'}),
    block('services', 'serviceAccordion', {anchor: 'services', eyebrow: same('02 / SERVICES'), title: l('كيف نساعدك؟', 'How we help'), items: ['salla', 'zid', 'websites', 'performance', 'seo'].map(S)}),
    block('work', 'projectGrid', {anchor: 'work', eyebrow: same('SELECTED WORK'), title: l('من أعمالنا.', 'Selected work.'), text: none}, {variant: 'film', bindings: {source: 'project', only: 'featured', limit: 6}}),
    block('finder', 'finder', {anchor: 'finder', eyebrow: same('03 / PROJECT FINDER'), title: l('ابدأ بهدفك.', 'Start with your goal.'), hint: l('المسار المقترح', 'Suggested path'), label: l('ناقش مشروعك معنا', 'Discuss your project'), items: goals.map(([text, plan, image]) => ({text, plan, image: M(image)}))}),
    block('impact', 'journey', {anchor: 'impact', eyebrow: same('04 / MEASUREMENT'), title: l('كيف نعرف أن التجربة نجحت؟', 'How do we know it worked?'), text: l('نتابع رحلة العميل من أول زيارة حتى إتمام الطلب، ونحدّد أين يتوقف، ونختبر ما يسهّل عليه الإكمال.', 'We follow the customer from the first visit to the completed order, find where people stop, and test what helps them finish.'), items: texts(['أول زيارة', 'First visit'], ['تصفّح المنتجات', 'Browsing'], ['سلة الشراء', 'Basket'], ['إتمام الطلب', 'Order placed'])}),
    process,
    block('faq', 'faq', {anchor: 'faq', eyebrow: same('06 / FAQ'), title: l('قبل أن نبدأ.', 'Before we start.'), items: [
      [l('كيف يبدأ التعاون؟', 'How do we begin?'), l('ترسل لنا موجزًا قصيرًا عن مشروعك، ثم نحدّد جلسة لفهم الهدف ونتفق على النطاق والمخرجات قبل أي التزام.', 'You send us a short project brief. Then we arrange a session to understand the goal, and agree the scope and deliverables before any commitment.')],
      [l('على أي منصات تعملون؟', 'Which platforms do you work with?'), l('تركيزنا الحالي في المتاجر على سلة وزد، ونطوّر أيضًا مواقع مخصصة. إن كنت تستخدم منصة أخرى فأخبرنا، ونوضح لك ما يمكننا تقديمه.', 'For stores, our current focus is Salla and Zid. We also build custom websites. If you use another platform, tell us and we will be clear about what we can offer.')],
      [l('كيف تتحدد التكلفة والمدة؟', 'What decides the cost and timeline?'), l('حسب نطاق العمل والتكاملات والمحتوى المتاح. نقدّم لك عرضًا مكتوبًا بالتكلفة والمراحل قبل البدء.', 'The scope, the integrations and the content you already have. You receive a written proposal with costs and stages before work starts.')],
      [l('هل أستطيع تعديل المحتوى بعد التسليم؟', 'Can I edit the content after handover?'), l('نعم. تُدار متاجر سلة وزد من لوحة المنصة، والمواقع المخصصة من لوحة تحكم نشرحها لفريقك.', 'Yes. Salla and Zid stores are run from the platform’s dashboard, and custom websites from a dashboard we explain to your team.')],
      [l('هل يمكن البدء بخدمة واحدة؟', 'Can we start with one service?'), l('نعم. خطوة واحدة واضحة بداية جيدة، ثم نقرر معًا ما بعدها.', 'Yes. One clear step is a good way to begin, and we decide together what comes after it.')],
    ].map(([q, a]) => ({q, a}))}),
    block('journal', 'articleList', {anchor: 'journal', eyebrow: same('07 / INSIGHTS'), title: l('من دفتر مقناص.', 'From our notebook.'), items: []}),
  ]}}
const page = (n, key, title, slug, description, blocks, more = {}) => ({id: id('c', 60 + n), kind: 'page', key, ...(more.legal ? {draft: true} : {}), data: {title, slug, seo: description ? {description} : {}, blocks: blocks.map((b, i) => ({...b, id: `${key}-${String(i + 1).padStart(2, '0')}`})), ...more}})
const opening = (line1, line2 = none, text = none) => block('', 'hero', {eyebrow: same('MIQNAAS'), line1, line2, text, label: none, link: ''}, {variant: 'plain'})
const words = (title, text) => block('', 'richText', {title, text})
const contact = (title, text) => block('', 'contact', {eyebrow: none, title, text, label: start})
const talk = l('أخبرنا عن مشروعك.', 'Tell us about your project.')
const pages = [
  page(1, 'about', l('عن مقناص', 'About Miqnaas'), l('عن-مقناص', 'about'), l('مقناص شركة تسويق وتجارب رقمية تجمع الاستراتيجية والإبداع والتقنية لخدمة نمو العلامات.', 'Miqnaas is a digital marketing and digital experience company that brings strategy, creativity and technology together to help brands grow.'), [
    opening(l('الإبداع وحده', 'Creativity alone'), l('لا يكفي.', 'is not enough.'), l('مقناص شركة تسويق وتجارب رقمية. نجمع الاستراتيجية والتصميم والتقنية في فريق واحد يعمل على هدف واحد: نمو علامتك.', 'Miqnaas is a digital marketing and digital experience company. We bring strategy, design and technology into one team with one aim: helping your brand grow.')),
    words(l('كيف نفكر', 'How we think'), l(`نبدأ من السؤال التجاري، لا من شكل الصفحة. ما الذي تريد أن يحدث؟ ومن الذي نريد أن نصل إليه؟ وما الذي يمنعه اليوم؟

- **الوضوح قبل الزخرفة.** كل عنصر يبقى لأنه يخدم الزائر.
- **القياس قبل الرأي.** نتفق على ما نتابعه قبل أن نبدأ.
- **الصدق قبل الوعود.** نقول لك ما نعرفه وما لا نعرفه.`, `We begin with the business question, not the look of the page. What do you want to happen? Who are we trying to reach? What stops them today?

- **Clarity before decoration.** Every element stays because it serves the visitor.
- **Measurement before opinion.** We agree what to follow before we start.
- **Honesty before promises.** We tell you what we know and what we do not.`)),
    statement,
    words(l('ما نركز عليه اليوم', 'What we focus on today'), l(`في التجارة الإلكترونية نركز حاليًا على سلة وزد، ونخطط لإضافة منصات أخرى عندما نكون مستعدين لتقديمها بالمستوى نفسه. وإلى جانب المتاجر نعمل على الهوية والمواقع والتسويق الرقمي.

[تعرّف على خدماتنا](page:services)`, `In e-commerce our current focus is Salla and Zid. We plan to add other platforms when we are ready to offer them to the same standard. Alongside stores, we work on identity, websites and digital marketing.

[See our services](page:services)`)),
    {...process, props: {...process.props, anchor: '', eyebrow: same('PROCESS')}}, contact(talk, none)]),
  page(2, 'work', l('أعمالنا', 'Our work'), l('اعمالنا', 'work'), l('دراسات حالة من مقناص تُنشر بعد موافقة أصحابها وبنتائج يمكن التحقق منها.', 'Case studies from Miqnaas, published with their owners’ approval and with results that can be checked.'), [
    opening(l('أعمالنا', 'Our work')), block('', 'projectGrid', {title: none, eyebrow: none, text: none, ...work}, {variant: 'cards', bindings: {source: 'project', only: 'all', limit: 24}})]),
  page(3, 'contact', l('تواصل معنا', 'Contact'), l('تواصل', 'contact'), l('أخبرنا عن مشروعك في خمس خطوات قصيرة، وسنعود إليك عبر البريد الإلكتروني.', 'Tell us about your project in five short steps and we will reply by email.'), [
    opening(l('لنتحدث عن', 'Let’s talk about'), l('مشروعك.', 'your project.'), l('خمس خطوات قصيرة تكفي لنفهم ما تحتاجه. نراجع طلبك ثم نعود إليك عبر البريد الإلكتروني.', 'Five short steps are enough for us to understand what you need. We review your brief and reply by email.')),
    contact(l('جاهز للبدء؟', 'Ready to begin?'), l('لا تحتاج إلى موجز مكتمل. هدف واضح يكفي.', 'You do not need a finished brief. A clear goal is enough.')),
    words(l('ماذا يحدث بعد الإرسال؟', 'What happens next?'), l(`- نقرأ طلبك ونراجع ما أرسلته
- نتواصل معك لتحديد موعد جلسة قصيرة
- نرسل لك عرضًا مكتوبًا بالنطاق والمراحل والتكلفة`, `- We read your brief and review what you sent
- We get in touch to arrange a short session
- You receive a written proposal with scope, stages and cost`))]),
  page(6, 'services', l('خدماتنا', 'Our services'), l('خدماتنا', 'our-services'), l('خدمات مقناص: الهوية والإبداع، ومتاجر سلة وزد، والمواقع والتجارب الرقمية، والتسويق الرقمي.', 'Miqnaas services: brand and creative, Salla and Zid stores, websites and digital experiences, and digital marketing.'), [
    opening(l('خدمات متصلة', 'Connected services'), l('لهدف واحد.', 'for one goal.'), l('اختر ما تحتاجه الآن. كل خدمة تعمل وحدها، وتعمل أفضل مع غيرها.', 'Choose what you need now. Each service stands alone, and works better with the others.')),
    block('', 'serviceList', {title: none, eyebrow: none, text: none, items: []}), contact(l('لست متأكدًا من أين تبدأ؟', 'Not sure where to start?'), l('أخبرنا بهدفك، ونقترح عليك الخطوة الأولى.', 'Tell us your goal and we will suggest the first step.'))]),
  page(4, 'privacy', l('سياسة الخصوصية', 'Privacy policy'), l('الخصوصية', 'privacy'), null, [], {legal: true, approved: false}),
  page(5, 'terms', l('الشروط والأحكام', 'Terms and conditions'), l('الشروط', 'terms'), null, [], {legal: true, approved: false}),
]
const templates = [{id: id('c', 81), kind: 'template', key: 'standard', draft: true, data: {title: l('صفحة عادية', 'Standard page'), blocks: [opening(l('عنوان الصفحة', 'Page heading')), words(none, l('اكتب هنا.', 'Write here.')), contact(talk, none)].map((b, i) => ({...b, id: `t1-${String(i + 1).padStart(2, '0')}`}))}}]

// ---------------------------------------------------------------- site parts
const link = (ar, en, to) => ({label: l(ar, en), link: to})
const globals = [
  {id: id('c', 90), kind: 'global', key: 'theme', data: {title: l('هوية الموقع', 'Theme'), logo: 'miqnaas.', ember: '#ff582b', rust: '#923516', night: '#090909', paper: '#f8f6f1', stone: '#e9e6df', ink: '#181817', font: 'Alexandria', scale: 100, text: 17, gutter: 5, space: 7, radius: 8, pill: 40}},
  {id: id('c', 91), kind: 'global', key: 'header', data: {title: l('رأس الموقع', 'Header'), links: [link('الخدمات', 'Services', 'page:services'), link('كيف نعمل', 'Process', '#process'), link('عن مقناص', 'About', 'page:about'), link('تواصل معنا', 'Contact', 'page:contact')], label: start, link: 'brief', language: true, sticky: true}},
  {id: id('c', 92), kind: 'global', key: 'footer', data: {title: talk, wing: true, label: start, link: 'brief', links: [link('الخدمات', 'Services', 'page:services'), link('أعمالنا', 'Work', 'page:work'), link('عن مقناص', 'About', 'page:about'), link('الأسئلة الشائعة', 'FAQ', '#faq'), link('تواصل معنا', 'Contact', 'page:contact')], columns: [], social: [], copyright: none}},
]

/** The choices of the project brief. Stored in the settings, edited in the studio. */
const list = (...rows) => rows.map(([ar, en]) => l(ar, en))
export const form = {goals: goals.map(([text]) => text),
  scopes: list(['استراتيجية وهوية', 'Brand strategy and identity'], ['تصميم ومحتوى', 'Design and content'], ['متجر سلة', 'Salla store'], ['متجر زد', 'Zid store'], ['تحسين متجر قائم', 'Improving an existing store'], ['موقع أو صفحة هبوط', 'Website or landing page'], ['إعلانات مدفوعة', 'Paid advertising'], ['إدارة التواصل الاجتماعي', 'Social media'], ['تحسين محركات البحث', 'SEO']),
  timelines: list(['خلال شهر', 'Within a month'], ['من شهر إلى 3 أشهر', '1 to 3 months'], ['من 3 إلى 6 أشهر', '3 to 6 months'], ['الموعد مرن', 'Flexible']),
  budgets: list(['لدي ميزانية محددة', 'I have a set budget'], ['الميزانية مرنة', 'My budget is flexible'], ['أحتاج تقديرًا منكم', 'I need an estimate']),
  company: 'optional', message: 'optional', doneTitle: l('وصلنا طلبك', 'We have your brief'), doneText: l('شكرًا لك. سنراجع التفاصيل ونتواصل معك عبر البريد الإلكتروني.', 'Thank you. We will review the details and reply by email.')}

export const items = [...terms, ...services, ...articles, home, ...pages, ...templates, ...globals].map((x, i, all) => ({...x, sort: all.filter((y, j) => j < i && y.kind === x.kind).length}))
for (const x of items) for (const k of ['ar', 'en']) if (x.data.slug && slugify(x.data.slug[k]) !== x.data.slug[k]) throw Error(`Address of ${x.kind} ${x.key} (${k})`)
/** The published part in the shape of published_content rows. */
export const rows = items.filter(x => !x.draft).map(x => ({item_id: x.id, kind: x.kind, key: x.key, sort: x.sort, featured_rank: null, published_at: '', data: {...x.data, media: Object.fromEntries(media.map(m => [m.id, {source: 'static', path: m.path, small: m.small, kind: m.kind, w: m.w, h: m.h, alt: m.alt || none}]))}}))
