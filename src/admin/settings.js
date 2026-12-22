// Settings screen: site sound and the budget ranges of the brief.
import {trackUrl} from '../settings.js'
import {studio} from '../sound.js'

const types = {mp3: 'audio/mpeg', m4a: 'audio/mp4', ogg: 'audio/ogg', wav: 'audio/wav'}
const LIMIT = 10 * 1024 * 1024

export function settingsPage(db, form) {
  const f = form.elements, output = form.querySelector('output'), current = form.querySelector('.current')
  const remove = form.querySelector('[data-untrack]'), preview = form.querySelector('[data-preview]'), save = form.querySelector('.primary'), status = form.querySelector('[role=status]')
  let track = null, stored = null, player = null, timer = 0

  const say = (text, bad = false) => { status.textContent = text; status.classList.toggle('danger', bad) }
  const chosen = () => ({theme: f.sound_theme.value, volume: Number(f.sound_volume.value), track: trackUrl(track)})
  function paint() {
    output.textContent = f.sound_volume.value + '%'
    current.textContent = track ? 'المستخدم الآن: ' + track.replace(/^\d+-/, '') : 'لا توجد موسيقى خاصة، يُستخدم الطابع المختار.'
    remove.hidden = !track
    player?.set(chosen())
  }
  function quiet() {
    clearInterval(timer)
    player?.stop()
    preview.setAttribute('aria-pressed', false); preview.textContent = 'استماع للمعاينة'
  }
  async function open() {
    say('')
    const {data, error} = await db.from('site_settings').select('*').single()
    save.disabled = Boolean(error)
    if (error) return say('تعذّر تحميل الإعدادات. حاول مرة أخرى.', true)
    f.sound_enabled.checked = data.sound_enabled; f.sound_theme.value = data.sound_theme; f.sound_volume.value = data.sound_volume
    f.budgets_ar.value = (data.budgets.ar || []).join('\n'); f.budgets_en.value = (data.budgets.en || []).join('\n')
    track = stored = data.sound_track
    paint()
  }

  form.addEventListener('input', e => { if (e.target.name !== 'file') { paint(); say('') } })
  preview.onclick = () => {
    if (preview.getAttribute('aria-pressed') === 'true') return quiet()
    player ||= studio(chosen())
    player.set(chosen()); player.start()
    preview.setAttribute('aria-pressed', true); preview.textContent = 'إيقاف المعاينة'
    const tour = ['feather', 'feather', 'scene', 'step', 'flood', 'finale']                  // what visitors hear while scrolling
    let i = 0
    timer = setInterval(() => player.cue(tour[i++ % tour.length]), 1700)
  }
  remove.onclick = () => { track = null; paint(); say('اضغط حفظ لتطبيق التغيير.') }

  f.file.onchange = async () => {
    const file = f.file.files[0]
    f.file.value = ''
    if (!file) return
    const extension = file.name.split('.').pop().toLowerCase()
    if (!types[extension]) return say('نوع الملف غير مدعوم. استخدم MP3 أو M4A أو OGG أو WAV.', true)
    if (file.size > LIMIT) return say('الملف أكبر من 10 ميجابايت.', true)
    // The name is checked by the database too: plain letters, digits and dashes.
    const base = file.name.slice(0, -extension.length - 1).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'music'
    const name = `${Date.now()}-${base}.${extension}`
    save.disabled = true; say('جارٍ رفع الملف...')
    const {error} = await db.storage.from('site-audio').upload(name, file, {contentType: types[extension], cacheControl: '31536000'})
    save.disabled = false
    if (error) return say('تعذّر رفع الملف. حاول مرة أخرى.', true)
    if (track && track !== stored) db.storage.from('site-audio').remove([track])               // replaced before it was ever saved
    track = name; paint(); say('تم الرفع. اضغط حفظ لتطبيقه في الموقع.')
  }

  const lines = text => text.split('\n').map(x => x.trim().slice(0, 80)).filter(Boolean).slice(0, 6)
  form.onsubmit = async e => {
    e.preventDefault()
    save.disabled = true; say('')
    const next = {sound_enabled: f.sound_enabled.checked, sound_theme: f.sound_theme.value, sound_volume: Number(f.sound_volume.value), sound_track: track,
      budgets: {ar: lines(f.budgets_ar.value), en: lines(f.budgets_en.value)}}
    const {data, error} = await db.from('site_settings').update(next).eq('id', true).select('id')
    save.disabled = false
    if (error || !data.length) return say('تعذّر حفظ الإعدادات. حاول مرة أخرى.', true)
    if (stored && stored !== track) db.storage.from('site-audio').remove([stored])              // the old soundtrack is no longer used
    stored = track
    f.budgets_ar.value = next.budgets.ar.join('\n'); f.budgets_en.value = next.budgets.en.join('\n')
    say('تم الحفظ. يظهر التغيير للزوار عند فتح الموقع.')
  }
  return {open, quiet}
}
