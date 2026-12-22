import {lang, t} from './i18n.js'

// Case pages. They describe what is visible in each concept: no clients, no results.
// crops: [label, x%, y%] = the point of the image to magnify.
export const cases = [
  {
    scope: ['متجر إلكتروني', 'إخراج بصري', 'تجربة اختيار'], goal: 0,
    lead: 'ضوء واحد مائل يكشف لون العطر قبل أن يقرأ الزائر اسمه.',
    body: 'الصورة تبدأ التجربة، ثم تقود تفاصيل المكوّنات الزائر إلى الاختيار. الأحمر العميق يحمل الدفء، والحجر الخام يعطي الزجاج ثقله.',
    crops: [['غطاء منحوت', 32, 16], ['ضوء يعبر العنبر', 34, 52], ['حافة الحجر', 46, 92]],
    colours: ['#c34526', '#a9250e', '#5c0f03', '#0f0a08'],
  },
  {
    scope: ['هوية بصرية', 'مطبوعات', 'دليل استخدام'], goal: 1,
    lead: 'شعار محفور بلا حبر، ولمسة برتقالية واحدة.',
    body: 'العلامة تُلمس قبل أن تُقرأ. الورق الفاتح يحمل الحفر، والبطاقات الداكنة تحمل اللون، والخامة تجمعهما في تجربة واحدة.',
    crops: [['حفر بلا حبر', 42, 30], ['لون واحد', 76, 40], ['بطاقة داكنة', 56, 74]],
    colours: ['#d3cfc7', '#a7a197', '#544d43', '#131210'],
  },
  {
    scope: ['تجربة هاتف', 'تصميم واجهات', 'محتوى بصري'], goal: 0,
    lead: 'شاشة داكنة تترك المساحة للعمارة.',
    body: 'تسلسل واضح من المجموعة إلى القطعة، وعناوين كبيرة، ولون واحد للأفعال المهمة. يبقى التصفح هادئًا والصورة هي البطل.',
    crops: [['عنوان يقود النظر', 46, 40], ['من المجموعة إلى القطعة', 48, 74], ['إطار من الضوء', 58, 8]],
    colours: ['#8d8c8a', '#4e4d4d', '#1f1f1e', '#ff582b'],
  },
]

export function casePage(project, i, next) {
  const c = cases[i]
  return `<div class="case-hero"><img src="${project.image}" alt="" width="1536" height="1024"><div><small>0${i + 1} / CONCEPT</small><h2>${project.title}</h2></div></div>
<div class="case-body">
<ul class="chips rise">${c.scope.map(s => `<li>${t(s)}</li>`).join('')}</ul>
<p class="lead rise">${t(c.lead)}</p>
<div class="case-text rise"><p>${project.text}</p><p>${t(c.body)}</p></div>
<div class="crops">${c.crops.map(([label, x, y]) => `<figure class="rise"><div role="img" aria-label="${t(label)}" style="background-image:url(${project.image});background-position:${x}% ${y}%"></div><figcaption>${t(label)}</figcaption></figure>`).join('')}</div>
<ul class="swatches rise" aria-label="${t('ألوان المشروع')}">${c.colours.map(x => `<li style="background:${x}"><span>${x}</span></li>`).join('')}</ul>
<p class="fine rise">${t('نموذج تصوّري من تصميم مقناص.')}</p>
<div class="case-end rise"><button type="button" class="pill" data-similar>${t('ابدأ مشروعًا مشابهًا')} <i aria-hidden="true">${lang === 'en' ? '→' : '←'}</i></button><button type="button" class="next" data-next><span>${t('المشروع التالي')}</span>${next.title}</button></div>
</div>`
}
