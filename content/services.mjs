// What Miqnaas offers, in both languages. For the owner to review: nothing here names a client, a result or a partnership.
const l = (ar, en) => ({ar, en})
export const categories = [
  ['brand', l('العلامة والإبداع', 'Brand and creative'), l('العلامة-والابداع', 'brand-and-creative')],
  ['stores', l('المتاجر الإلكترونية', 'E-commerce experiences'), l('المتاجر-الالكترونية', 'e-commerce')],
  ['web', l('المواقع والتجارب الرقمية', 'Websites and digital experiences'), l('المواقع', 'websites')],
  ['marketing', l('التسويق الرقمي', 'Digital marketing'), l('التسويق', 'marketing')],
]
export const services = [
  {key: 'identity', category: 'brand', image: 2, tag: 'BRAND & CREATIVE', focus: '40% 50%', scene: 'paper', slug: l('هوية-العلامة', 'brand-identity'),
    title: l('استراتيجية العلامة والهوية', 'Brand strategy and identity'),
    summary: l('نحدّد ما تمثّله علامتك ولمن تتحدث، ثم نترجمه إلى هوية بصرية متسقة في كل قناة.', 'We define what your brand stands for and who it speaks to, then turn that into an identity that holds together on every channel.'),
    points: [l('تموضع العلامة', 'Positioning'), l('الهوية البصرية', 'Visual identity'), l('نبرة الكتابة', 'Tone of voice'), l('دليل الاستخدام', 'Brand guidelines')],
    seo: l('استراتيجية علامة وهوية بصرية متكاملة: تموضع ورسائل وشعار وألوان وخطوط ودليل استخدام واضح لفريقك.', 'Brand strategy and visual identity: positioning, messaging, logo, colour, typography and clear guidelines your team can use.'),
    body: l(`الهوية ليست شعارًا فقط. هي ما يتذكره العميل عنك بعد أن يغلق الصفحة.

## ما الذي نعمل عليه
- فهم نشاطك وجمهورك ومنافسيك
- تموضع العلامة ورسائلها الأساسية
- الشعار والألوان والخطوط وأسلوب الصور
- نبرة الكتابة بالعربية والإنجليزية
- دليل استخدام يعتمد عليه فريقك وشركاؤك

## متى تحتاجها
عند إطلاق علامة جديدة، أو عندما تبدو قنواتك كأنها لأكثر من شركة، أو قبل الاستثمار في متجر أو حملة كبيرة.`, `An identity is more than a logo. It is what a customer remembers after closing the page.

## What we work on
- Understanding your business, audience and competitors
- Positioning and key messages
- Logo, colour, typography and image style
- Tone of voice in Arabic and English
- Guidelines your team and suppliers can rely on

## When you need it
When you launch a new brand, when your channels look like they belong to different companies, or before you invest in a store or a large campaign.`)},
  {key: 'creative', category: 'brand', slug: l('التصميم-والمحتوى', 'creative-and-content'),
    title: l('التصميم الإبداعي وإنتاج المحتوى', 'Creative design and content'),
    summary: l('توجيه فني وتصميم حملات ومحتوى رقمي يحافظ على هوية علامتك في كل ظهور.', 'Art direction, campaign design and digital content that stay true to your brand every time it appears.'),
    points: [l('التوجيه الفني', 'Art direction'), l('تصميم الحملات', 'Campaign design'), l('التصميم الجرافيكي', 'Graphic design'), l('المحتوى الرقمي', 'Digital content')],
    seo: l('توجيه فني وتصميم جرافيكي وتصميم حملات وإنتاج محتوى رقمي متسق مع هوية علامتك.', 'Art direction, graphic design, campaign design and digital content production, consistent with your brand identity.'),
    body: l(`الفكرة الجيدة تحتاج تنفيذًا يحميها. نبدأ من هدف الحملة، ثم نبني لها فكرة واحدة واضحة تعمل في كل مقاس وكل منصة.

## ما الذي نعمل عليه
- الفكرة الإبداعية والتوجيه الفني
- تصميم الحملات والمواد الإعلانية
- التصميم الجرافيكي للاستخدام اليومي
- محتوى رقمي للمتاجر والمواقع ومنصات التواصل

## كيف نحافظ على الاتساق
نعمل بقوالب ومعايير يستطيع فريقك متابعة العمل بها بعد التسليم.`, `A good idea needs execution that protects it. We start from the goal of the campaign, then build one clear idea that works in every size and on every platform.

## What we work on
- Creative concept and art direction
- Campaign and advertising design
- Everyday graphic design
- Digital content for stores, websites and social platforms

## How we keep it consistent
We work with templates and standards your team can continue to use after handover.`)},
  {key: 'ecommerce', category: 'stores', image: 3, tag: 'E-COMMERCE', focus: '46% 50%', scene: 'glass', slug: l('تجارب-المتاجر', 'online-stores'),
    title: l('تصميم وتطوير المتاجر الإلكترونية', 'Online store design and development'),
    summary: l('متاجر على سلة وزد تُبنى حول رحلة الشراء: من أول انطباع إلى إتمام الطلب.', 'Stores on Salla and Zid, built around the purchase journey from first impression to completed order.'),
    points: [l('متاجر سلة', 'Salla stores'), l('متاجر زد', 'Zid stores'), l('صفحات هبوط', 'Landing pages'), l('واجهات مخصصة', 'Custom storefronts')],
    seo: l('تصميم وتطوير متاجر إلكترونية على سلة وزد، وصفحات هبوط وواجهات مخصصة مبنية حول رحلة الشراء.', 'Online store design and development on Salla and Zid, with landing pages and custom storefronts built around the purchase journey.'),
    body: l(`المتجر الناجح يجيب عن أسئلة العميل قبل أن يسألها: ما المنتج؟ لماذا أثق؟ متى يصل؟

## ما الذي نعمل عليه
- تصميم وتطوير متاجر سلة وزد
- إعادة تصميم المتاجر القائمة
- تجربة الاستخدام وهيكل التصنيفات وصفحات المنتجات
- صفحات هبوط للحملات والمواسم
- واجهات شراء مخصصة حسب إمكانات المنصة

## أي منصة تناسبك؟
يعتمد الاختيار على منتجاتك وطرق الدفع والشحن والتكاملات التي تحتاجها. نراجع ذلك معك قبل أن نقترح.`, `A store that works answers questions before they are asked. What is it? Why should I trust it? When will it arrive?

## What we work on
- Design and development of Salla and Zid stores
- Redesign of existing stores
- User experience, category structure and product pages
- Landing pages for campaigns and seasons
- Custom storefront experiences, within what each platform allows

## Which platform suits you?
It depends on your products, payment and delivery options, and the integrations you need. We go through that with you before we recommend anything.`)},
  {key: 'salla', category: 'stores', slug: l('تصميم-متاجر-سلة', 'salla-stores'),
    title: l('تصميم وتطوير متاجر سلة', 'Salla store design'),
    summary: l('متجر سلة يحمل هوية علامتك، ويسهّل على العميل الوصول إلى المنتج وإتمام الطلب.', 'A Salla store that carries your brand and makes it easy to find a product and place an order.'),
    points: [l('تصميم الواجهة', 'Storefront design'), l('تهيئة المتجر', 'Store setup'), l('صفحات المنتجات', 'Product pages'), l('تجربة الهاتف', 'Mobile experience')],
    seo: l('تصميم وتطوير متاجر سلة بهوية علامتك: واجهة وتصنيفات وصفحات منتجات وتجربة شراء واضحة على الهاتف.', 'Salla store design and development with your own identity: storefront, categories, product pages and a clear mobile purchase journey.'),
    body: l(`نصمّم متجرك على سلة بحيث لا يبدو قالبًا جاهزًا، ونحافظ في الوقت نفسه على سهولة إدارته من لوحة المنصة.

## ما الذي يشمله العمل
- مراجعة نشاطك ومنتجاتك وطريقة الشراء
- تصميم الصفحة الرئيسية والتصنيفات وصفحات المنتجات
- تهيئة الأقسام والقوائم والصفحات التعريفية
- تجربة شراء مريحة على الهاتف أولًا
- مراجعة قبل الإطلاق، وتسليم مع شرح لفريقك

## ما نحتاجه منك
حساب المتجر، وبيانات المنتجات وصورها، وسياسات الشحن والاسترجاع. إن لم تكن جاهزة نساعدك على ترتيبها.`, `We design your Salla store so it does not look like a ready-made theme, and keep it easy to run from the platform's own dashboard.

## What it includes
- A review of your business, products and buying process
- Design of the homepage, categories and product pages
- Setup of sections, menus and information pages
- A comfortable purchase journey, mobile first
- A pre-launch review and a handover session for your team

## What we need from you
Your store account, product data and images, and your delivery and returns policies. If they are not ready, we help you put them in order.`)},
  {key: 'zid', category: 'stores', slug: l('تصميم-متاجر-زد', 'zid-stores'),
    title: l('تصميم وتطوير متاجر زد', 'Zid store design'),
    summary: l('متجر زد منظّم وواضح، مصمّم ليخدم منتجاتك ويكبر مع نشاطك.', 'A clear, well-organised Zid store, designed around your products and ready to grow with your business.'),
    points: [l('تصميم الواجهة', 'Storefront design'), l('هيكل التصنيفات', 'Category structure'), l('صفحات هبوط', 'Landing pages'), l('تهيئة المتجر', 'Store setup')],
    seo: l('تصميم وتطوير متاجر زد: واجهة بهوية علامتك، وهيكل تصنيفات واضح، وصفحات منتجات وصفحات هبوط للحملات.', 'Zid store design and development: a storefront in your identity, a clear category structure, product pages and campaign landing pages.'),
    body: l(`كلما زادت منتجاتك زادت أهمية التنظيم. نبني متجرك على زد بهيكل يساعد العميل على المقارنة والاختيار دون تشتيت.

## ما الذي يشمله العمل
- ترتيب التصنيفات والمنتجات حسب طريقة بحث عملائك
- تصميم الواجهة بهوية علامتك
- صفحات منتجات تجيب عن الأسئلة المهمة
- صفحات هبوط للعروض والمواسم
- مراجعة قبل الإطلاق، وتسليم مع شرح لفريقك

## إن كان لديك متجر قائم
نبدأ بمراجعته ونحدّد ما يستحق التغيير الآن وما يمكن أن ينتظر، بدل إعادة كل شيء من الصفر.`, `The more products you have, the more structure matters. We build your Zid store so customers can compare and choose without distraction.

## What it includes
- Categories and products arranged the way your customers search
- A storefront designed in your identity
- Product pages that answer the questions that matter
- Landing pages for offers and seasons
- A pre-launch review and a handover session for your team

## If you already have a store
We review it first and separate what deserves changing now from what can wait, rather than starting everything again.`)},
  {key: 'store-ux', category: 'stores', slug: l('تحسين-المتاجر', 'store-optimisation'),
    title: l('تحسين المتاجر ومعدل التحويل', 'Store and conversion optimisation'),
    summary: l('نراجع رحلة الشراء في متجرك، ونحدّد أين يتوقف العملاء، ونختبر ما يسهّل عليهم الإكمال.', 'We review the purchase journey in your store, find where customers stop, and test what helps them finish.'),
    points: [l('مراجعة تجربة الاستخدام', 'UX review'), l('إعادة التصميم', 'Redesign'), l('اختبار التحسينات', 'Testing'), l('تحسين التحويل', 'Conversion')],
    seo: l('مراجعة تجربة الاستخدام في متجرك وإعادة تصميم الخطوات التي يتوقف عندها العملاء، مع اختبار التحسينات وقياسها.', 'A user experience review of your store, redesign of the steps where customers stop, and measured testing of improvements.'),
    body: l(`ليست كل مشكلة في المتجر مشكلة تصميم. نبدأ بالبيانات المتاحة وسلوك العملاء، ثم نقترح.

## كيف نعمل
- مراجعة الرحلة من الإعلان إلى صفحة الشكر
- تحديد نقاط التوقف وأسبابها المحتملة
- ترتيب التحسينات حسب الأثر المتوقع والجهد
- تنفيذ التغييرات واختبارها
- قياس الفرق قبل الانتقال إلى الخطوة التالية

لا نعد بنسبة محددة. نتفق معك على ما نقيسه، ونعرض عليك ما تغيّر فعلًا.`, `Not every problem in a store is a design problem. We start with the data you have and how customers behave, then we recommend.

## How we work
- Review the journey from the ad to the thank-you page
- Find where people stop and the likely reasons
- Rank improvements by expected effect and effort
- Make the changes and test them
- Measure the difference before moving on

We do not promise a percentage. We agree with you what to measure, and show you what actually changed.`)},
  {key: 'websites', category: 'web', slug: l('المواقع-والتجارب-الرقمية', 'websites'),
    title: l('المواقع والتجارب الرقمية', 'Websites and digital experiences'),
    summary: l('مواقع شركات وصفحات هبوط ومواقع مخصصة، سريعة وسهلة التحديث بالعربية والإنجليزية.', 'Corporate websites, landing pages and custom builds that are fast, bilingual and easy to update.'),
    points: [l('مواقع الشركات', 'Corporate websites'), l('تطوير مخصص', 'Custom development'), l('صفحات هبوط تفاعلية', 'Interactive landing pages'), l('إدارة المحتوى', 'Content management')],
    seo: l('تصميم وتطوير مواقع شركات ومواقع مخصصة وصفحات هبوط تفاعلية بلوحة تحكم سهلة، بالعربية والإنجليزية.', 'Design and development of corporate websites, custom builds and interactive landing pages, with simple content management in Arabic and English.'),
    body: l(`موقعك هو المكان الوحيد الذي تملك فيه التجربة كاملة. نصمّمه ليشرح ما تقدمه بوضوح، ويقود الزائر إلى الخطوة التالية.

## ما الذي نعمل عليه
- مواقع الشركات والعلامات
- مواقع مخصصة حسب احتياج نشاطك
- صفحات هبوط تفاعلية للحملات والإطلاقات
- لوحة تحكم تعدّل منها النصوص والصور والصفحات
- عربية وإنجليزية بتصميم مناسب لاتجاه كل لغة

## ما نهتم به دائمًا
السرعة، وسهولة الاستخدام لكل الزوار، والأمان، والظهور السليم في محركات البحث.`, `Your website is the one place where you own the whole experience. We design it to explain what you offer clearly and lead visitors to the next step.

## What we work on
- Websites for companies and brands
- Custom builds shaped by how your business works
- Interactive landing pages for campaigns and launches
- A dashboard where you edit text, images and pages
- Arabic and English, each designed for its own direction

## What we always look after
Speed, accessibility for every visitor, security, and sound foundations for search.`)},
  {key: 'interactive', category: 'web', slug: l('تجارب-الحركة-والابعاد', 'motion-and-3d'),
    title: l('تجارب الحركة والأبعاد الثلاثية', 'Motion and 3D experiences'),
    summary: l('حركة ومشاهد ثلاثية الأبعاد تعمل في المتصفح، وتخدم القصة بدل أن تشتت عنها.', 'Motion and real-time 3D in the browser that serve the story instead of competing with it.'),
    points: [l('تصميم الحركة', 'Motion design'), l('مشاهد ثلاثية الأبعاد', 'Real-time 3D'), l('تجارب التمرير', 'Scroll experiences'), l('بديل للأجهزة الأضعف', 'Lighter fallbacks')],
    seo: l('تجارب ويب متقدمة: تصميم حركة ومشاهد ثلاثية الأبعاد وتجارب تمرير تعمل في المتصفح مع بديل للأجهزة الأضعف.', 'Advanced web experiences: motion design, real-time 3D and scroll storytelling in the browser, with a lighter version for weaker devices.'),
    body: l(`الجناح في صفحتنا الرئيسية مثال على ما نقصده: أربع وعشرون ريشة تُرسم مباشرة في متصفحك، لا مقطع فيديو.

## أين تفيد
- إطلاق منتج يستحق أن يُرى من كل زاوية
- شرح فكرة يصعب وصفها بالكلمات
- صفحة حملة تريد أن يتذكرها الزائر

## كيف نحافظ على التجربة
نضع حدودًا للحجم والسرعة منذ البداية، ونحترم إعداد تقليل الحركة، ونوفر نسخة ثابتة كاملة لمن لا يدعم جهازه المشهد.`, `The wing on our homepage shows what we mean: twenty-four feathers drawn live in your browser, not a video.

## Where it helps
- Launching a product worth seeing from every angle
- Explaining an idea that is hard to put into words
- A campaign page you want people to remember

## How we protect the experience
We set limits for size and speed from the start, respect the reduced-motion setting, and provide a complete still version for devices that cannot show the scene.`)},
  {key: 'marketing', category: 'marketing', image: 1, tag: 'DIGITAL MARKETING', focus: '34% 50%', scene: 'object', slug: l('استراتيجية-التسويق', 'digital-marketing'),
    title: l('استراتيجية التسويق الرقمي', 'Digital marketing strategy'),
    summary: l('خطة تربط القنوات والمحتوى والإعلانات بهدف واحد، مع قياس واضح لما يعمل.', 'One plan that ties channels, content and advertising to a single goal, with clear measurement of what works.'),
    points: [l('خطة القنوات', 'Channel plan'), l('الحملات', 'Campaigns'), l('المحتوى', 'Content'), l('التحليلات والقياس', 'Analytics')],
    seo: l('استراتيجية تسويق رقمي تربط القنوات والمحتوى والإعلانات بهدف نشاطك، مع إعداد التحليلات وقياس واضح.', 'Digital marketing strategy that ties channels, content and ads to your business goal, with analytics set up for clear measurement.'),
    body: l(`قبل زيادة الميزانية، نتأكد أن كل ريال يعرف أين يذهب ولماذا.

## ما الذي نعمل عليه
- فهم الهدف والجمهور والعرض
- اختيار القنوات المناسبة وترتيبها
- خطة محتوى وحملات بجدول واضح
- إعداد التحليلات وتتبع الأحداث المهمة
- مراجعة دورية تقود القرار التالي

## ما ستراه
تقارير مختصرة بلغة مفهومة: ما الذي جرّبناه، وماذا تعلمنا، وما الذي نقترحه بعد ذلك.`, `Before the budget grows, we make sure every riyal knows where it is going and why.

## What we work on
- Understanding the goal, the audience and the offer
- Choosing the right channels and their order
- A content and campaign plan with a clear calendar
- Analytics and tracking of the events that matter
- Regular reviews that lead to the next decision

## What you will see
Short reports in plain language: what we tried, what we learned, and what we suggest next.`)},
  {key: 'performance', category: 'marketing', slug: l('الاعلانات-المدفوعة', 'paid-advertising'),
    title: l('الإعلانات المدفوعة وتسويق الأداء', 'Paid advertising and performance'),
    summary: l('إدارة حملات مدفوعة على محركات البحث ومنصات التواصل، من الإعداد إلى التحسين المستمر.', 'Paid campaigns on search and social platforms, managed from setup to continuous improvement.'),
    points: [l('إعداد الحملات', 'Campaign setup'), l('الاستهداف', 'Targeting'), l('اختبار الإعلانات', 'Ad testing'), l('تحسين الإنفاق', 'Budget optimisation')],
    seo: l('إدارة الحملات الإعلانية المدفوعة على محركات البحث ومنصات التواصل: إعداد واستهداف واختبار وتحسين مستمر.', 'Paid advertising management on search and social platforms: setup, targeting, ad testing and continuous optimisation.'),
    body: l(`الإعلان يجلب الزائر، والصفحة تقنعه. لذلك ننظر إلى الاثنين معًا.

## ما الذي نعمل عليه
- مراجعة الحسابات والحملات الحالية
- هيكل الحملات والاستهداف
- نصوص الإعلانات وتصاميمها
- اختبار الرسائل وصفحات الهبوط
- توزيع الميزانية حسب النتائج الفعلية

تبقى الحسابات الإعلانية باسمك وتحت ملكيتك، وترى فيها كل ما يُنفق.`, `The ad brings the visitor; the page convinces them. So we look at both together.

## What we work on
- A review of your current accounts and campaigns
- Campaign structure and targeting
- Ad copy and design
- Testing messages and landing pages
- Moving budget according to actual results

Ad accounts stay in your name and under your ownership, and you can see everything that is spent.`)},
  {key: 'social', category: 'marketing', slug: l('التواصل-والمحتوى', 'social-and-content'),
    title: l('التواصل الاجتماعي وتسويق المحتوى', 'Social media and content marketing'),
    summary: l('محتوى منتظم له هدف، يعكس شخصية علامتك ويخدم ما تحتاجه من كل قناة.', 'Regular content with a purpose, in your brand’s own voice and shaped for each channel.'),
    points: [l('خطة المحتوى', 'Content plan'), l('الكتابة', 'Copywriting'), l('التصميم', 'Design'), l('إدارة النشر', 'Publishing')],
    seo: l('إدارة حسابات التواصل الاجتماعي وتسويق المحتوى: خطة شهرية وكتابة وتصميم ونشر منتظم بصوت علامتك.', 'Social media management and content marketing: a monthly plan, writing, design and regular publishing in your brand’s voice.'),
    body: l(`النشر اليومي ليس هدفًا. الهدف أن يجد جمهورك سببًا للمتابعة، ثم سببًا للتواصل أو الشراء.

## ما الذي نعمل عليه
- محاور المحتوى ونبرة العلامة
- خطة شهرية قابلة للمراجعة قبل النشر
- كتابة وتصميم مناسبان لكل منصة
- مقالات ومحتوى للموقع والمتجر
- مراجعة ما تفاعل معه الجمهور وتعديل الخطة`, `Posting every day is not the goal. The goal is to give your audience a reason to follow, then a reason to get in touch or buy.

## What we work on
- Content themes and brand voice
- A monthly plan you can review before anything goes out
- Writing and design suited to each platform
- Articles and content for your website and store
- Reviewing what people responded to, and adjusting the plan`)},
  {key: 'seo', category: 'marketing', slug: l('تحسين-محركات-البحث', 'seo'),
    title: l('تحسين محركات البحث', 'Search engine optimisation'),
    summary: l('أساس تقني سليم ومحتوى يجيب عمّا يبحث عنه عملاؤك بالعربية والإنجليزية.', 'Sound technical foundations and content that answers what your customers search for, in Arabic and English.'),
    points: [l('المراجعة التقنية', 'Technical review'), l('كلمات البحث', 'Keyword research'), l('تحسين الصفحات', 'On-page work'), l('خطة المحتوى', 'Content plan')],
    seo: l('تحسين محركات البحث للمواقع والمتاجر: مراجعة تقنية وبحث عن الكلمات وتحسين الصفحات وخطة محتوى بالعربية والإنجليزية.', 'Search engine optimisation for websites and stores: technical review, keyword research, on-page work and a bilingual content plan.'),
    body: l(`الظهور في البحث يُبنى مع الوقت. نبدأ بما يعيق ظهورك الآن، ثم نعمل على المحتوى.

## ما الذي نعمل عليه
- مراجعة تقنية للسرعة والفهرسة وبنية الروابط
- فهم ما يبحث عنه عملاؤك وبأي لغة
- تحسين العناوين والأوصاف وصفحات المنتجات والخدمات
- خطة محتوى تجيب عن أسئلة حقيقية
- متابعة دورية للأداء

لا أحد يستطيع ضمان ترتيب محدد في نتائج البحث، ولن نعدك به. نلتزم بعمل واضح يمكنك متابعته.`, `Visibility in search is built over time. We start with what is holding you back now, then work on content.

## What we work on
- A technical review of speed, indexing and link structure
- Understanding what your customers search for, and in which language
- Improving titles, descriptions, product pages and service pages
- A content plan that answers real questions
- Regular performance reviews

Nobody can guarantee a position in search results, and we will not promise one. We commit to clear work you can follow.`)},
]
