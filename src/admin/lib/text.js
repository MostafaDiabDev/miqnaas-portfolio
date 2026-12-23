// The studio speaks Arabic and English: S('عربي', 'English').
const read = (k, other) => { try { return localStorage.getItem(k) || other } catch { return other } }
export const ui = read('studio-lang', 'ar') === 'en' ? 'en' : 'ar'
export const S = (ar, en) => ui === 'en' ? en : ar
export const say = x => S(x?.ar ?? x?.[0], x?.en ?? x?.[1])
export const setUi = next => { try { localStorage.setItem('studio-lang', next) } catch {} location.reload() }
export const theme = () => read('studio-theme', matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light')
export const setTheme = next => { try { localStorage.setItem('studio-theme', next) } catch {} document.documentElement.dataset.theme = next }
const at = new Intl.DateTimeFormat(ui, {dateStyle: 'medium', timeStyle: 'short', numberingSystem: 'latn'})
export const when = v => v ? at.format(new Date(v)) : ''
export const bytes = n => !n ? '' : n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(1) + ' MB'
/** Title of a localised value in the interface language, falling back to the other one. */
export const pick = v => v?.[ui]?.trim?.() || v?.ar || v?.en || ''

const errors = {
  network: ['تعذّر الاتصال. لم يُحفظ شيء بعد، وعملك ما زال هنا.', 'No connection. Nothing was saved yet, and your work is still here.'], not_ready: ['قاعدة البيانات لم تُحدَّث بعد لتشغيل الاستوديو.', 'The database has not been updated for the studio yet.'],
  not_allowed: ['لا تملك صلاحية لهذا الإجراء.', 'You do not have permission to do this.'], not_found: ['العنصر غير موجود.', 'This item no longer exists.'], conflict: ['حفظ شخص آخر نسخة أحدث.', 'Someone else saved a newer version.'], slug_taken: ['هذا الرابط مستخدم. اختر رابطًا آخر.', 'This address is already used. Choose another.'],
  archived: ['العنصر مؤرشف. أعده أولًا.', 'This item is archived. Bring it back first.'], protected: ['هذا الجزء أساسي في الموقع ولا يمكن إزالته.', 'The site needs this part, so it cannot be removed.'], title_missing: ['أضف العنوان بالعربية قبل النشر.', 'Add the Arabic title before publishing.'], slug_missing: ['أضف الرابط العربي قبل النشر.', 'Add the Arabic address before publishing.'],
  invalid_slug: ['الرابط يقبل الحروف والأرقام والشرطة فقط، ولا يقبل الأسماء المحجوزة.', 'Addresses use letters, digits and dashes only, and some names are reserved.'], unsafe_link: ['يوجد رابط غير آمن في المحتوى.', 'The content has an unsafe link.'], invalid_document: ['المحتوى غير صالح أو كبير جدًا.', 'The content is not valid or is too large.'], invalid_blocks: ['أحد الأقسام غير صالح.', 'One of the sections is not valid.'],
  legal_not_approved: ['لا تُنشر الصفحة القانونية قبل اعتماد نصها.', 'A legal page needs its text approved before publishing.'], client_not_authorized: ['أكّد موافقة العميل أولًا.', 'Confirm that the client agreed first.'], testimonial_not_verified: ['أكّد أن الرأي حقيقي ومصرّح بنشره.', 'Confirm that the quote is real and approved.'], result_without_evidence: ['أضف الدليل لكل رقم قبل النشر.', 'Add evidence for every figure before publishing.'],
  media_not_public: ['تعذّر تجهيز أحد الملفات للنشر.', 'One of the files could not be prepared for publishing.'], in_use: ['الملف مستخدم في المحتوى. أزله منه أولًا.', 'This file is used in content. Remove it there first.'], file_type: ['نوع الملف غير مدعوم أو لا يطابق محتواه.', 'This file type is not supported, or the content does not match it.'], file_size: ['الحد الأقصى 50 ميجابايت.', 'Files can be up to 50 MB.'], upload_failed: ['تعذّر رفع الملف.', 'The file could not be uploaded.'],
  no_recipient: ['أضف بريدًا واحدًا على الأقل واحفظ.', 'Add at least one address and save.'], invalid_recipient: ['أحد عناوين البريد غير صحيح.', 'One of the email addresses is not valid.'], invalid_sender: ['اكتب المرسل هكذا: Miqnaas <hello@example.com>', 'Write the sender like this: Miqnaas <hello@example.com>'], wait: ['أرسلت 10 رسائل تجريبية خلال ساعة. حاول لاحقًا.', 'You sent 10 test emails in an hour. Try again later.'],
  not_published: ['انشر المشروع قبل تمييزه.', 'Publish the project before featuring it.'], too_many: ['الحد الأقصى 6 مشاريع مميزة.', 'You can feature up to 6 projects.'], last_owner: ['يجب أن يبقى مالك واحد على الأقل.', 'There must be at least one owner.'], cannot_assign: ['هذا الحساب لا يملك صلاحية الطلبات.', 'This account cannot see requests.'],
}
export const problem = e => say(errors[e?.code] || ['حدث خطأ. حاول مرة أخرى.', 'Something went wrong. Try again.'])
const checks = {required: ['مطلوب', 'Required'], long: ['طويل جدًا', 'Too long'], format: ['صيغة غير صحيحة', 'Not a valid format'], range: ['خارج الحدود', 'Out of range'], link: ['رابط غير صالح', 'Not a valid link'], many: ['عدد أكبر من المسموح', 'Too many'], few: ['عدد أقل من المطلوب', 'Too few'], type: ['قيمة غير صحيحة', 'Not a valid value'], once: ['يُستخدم مرة واحدة في الصفحة', 'Can be used once per page'], unknown: ['قسم غير معروف', 'Unknown section'], repeat: ['معرّف مكرر', 'Repeated id']}
export const check = p => say(checks[p.code] || checks.format) + (p.max !== undefined && p.code !== 'type' ? ` (${p.min !== undefined ? p.min + '–' : ''}${p.max})` : '')
