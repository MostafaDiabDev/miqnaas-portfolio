// Settings that are saved as one JSON value: defaults, and a reader that never trusts the stored value.
const pick = (v, list, other) => list.includes(v) ? v : other
const num = (v, min, max, other) => Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : other

export const motionDefaults = {enabled: true, opening: true, wing: true, scenes: true, intensity: 'full', reveal: 800, hover: true, quality: 'auto'}
export const readMotion = v => ({
  enabled: v?.enabled !== false, opening: v?.opening !== false, wing: v?.wing !== false, scenes: v?.scenes !== false, hover: v?.hover !== false,
  intensity: pick(v?.intensity, ['full', 'calm'], 'full'), reveal: num(v?.reveal, 300, 1400, 800), quality: pick(v?.quality, ['auto', 'high', 'light'], 'auto'),
})

const l = (ar, en) => ({ar, en})
export const formDefaults = {
  goals: [l('تطوير متجر أو موقع', 'Build a store or website'), l('بناء هوية جديدة', 'Create a new identity'), l('زيادة المبيعات', 'Increase sales'), l('أحتاج استشارة', 'I need advice')],
  scopes: [l('استراتيجية العلامة', 'Brand strategy'), l('هوية بصرية كاملة', 'Full visual identity'), l('موقع تعريفي', 'Company website'), l('متجر إلكتروني', 'Online store'), l('تطبيق أو منصة', 'App or platform'), l('تصوير ومحتوى', 'Photography and content'), l('حملات تسويق', 'Marketing campaigns')],
  timelines: [l('خلال شهر', 'Within a month'), l('من شهر إلى 3 أشهر', '1 to 3 months'), l('من 3 إلى 6 أشهر', '3 to 6 months'), l('الموعد مرن', 'Flexible')],
  budgets: [l('لدي ميزانية محددة', 'I have a set budget'), l('الميزانية مرنة', 'My budget is flexible'), l('أحتاج تقديرًا منكم', 'I need an estimate')],
  company: 'optional', message: 'optional',                                     // optional, required or hidden. Name and email are always required.
  doneTitle: l('وصلنا طلبك', 'We have your brief'), doneText: l('شكرًا لك، سنتواصل معك عبر البريد الإلكتروني.', 'Thank you. We will reply by email.'),
}
const list = (v, other) => { const kept = Array.isArray(v) ? v.filter(x => typeof x?.ar === 'string' && x.ar.trim()).slice(0, 12).map(x => l(x.ar.slice(0, 100), String(x.en || x.ar).slice(0, 100))) : []; return kept.length ? kept : other }
/** form: site_settings.form, budgets: the older site_settings.budgets column, which still works. */
export function readForm(v, budgets) {
  const d = formDefaults, out = {}
  for (const k of ['goals', 'scopes', 'timelines', 'budgets']) out[k] = list(v?.[k], d[k])
  const older = budgets?.ar?.length ? budgets.ar.map((ar, i) => l(ar, budgets.en?.[i] || ar)) : null
  if (older && !v?.budgets?.length) out.budgets = older
  for (const k of ['company', 'message']) out[k] = pick(v?.[k], ['optional', 'required', 'hidden'], d[k])
  for (const k of ['doneTitle', 'doneText']) out[k] = v?.[k]?.ar?.trim() ? l(v[k].ar.slice(0, 300), String(v[k].en || v[k].ar).slice(0, 300)) : d[k]
  return out
}
