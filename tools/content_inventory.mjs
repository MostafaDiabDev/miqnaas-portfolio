// docs/release/02-content.md: every page of the first content in both languages.   node tools/content_inventory.mjs
import {writeFile} from 'node:fs/promises'
import {items} from '../content/seed.mjs'
import {folder} from '../src/studio/page.js'
const pub = items.filter(x => !x.draft), by = k => pub.filter(x => x.kind === k), row = x => `| ${x.data.title.ar} | ${x.data.title.en} | \`/${folder(x.kind, x, 'ar')}\` | \`/${folder(x.kind, x, 'en')}\` |`, terms = Object.fromEntries(by('term').map(t => [t.id, t.data.title.en]))
const table = list => `| Arabic | English | Arabic address | English address |\n|---|---|---|---|\n${list.map(row).join('\n')}\n`
await writeFile('docs/release/02-content.md', `# Content inventory

Generated from \`content/seed.mjs\` by \`tools/content_inventory.mjs\`. This is the text a new database starts with. After that, everything is edited in the studio.

**All service descriptions are proposals for the owner to review.** Nothing names a client, a result, a certification or a partnership.

## Pages
${table(by('page'))}
Drafts that are not public: privacy policy, terms and conditions. The studio refuses to publish them until the company approves the legal text.

## Services
${by('term').map(t => `### ${t.data.title.en} / ${t.data.title.ar}\n${table(by('service').filter(s => s.data.category === t.id))}`).join('\n')}
## Articles
${table(by('article'))}
## Also written
Header, footer, project finder, the five-step project brief with its choices, confirmation and error messages, search titles and descriptions, the sharing image.

## Removed demo data
| What | Where it was |
|---|---|
| Three concept projects: "A scent told in light", "Identity starts on paper", "Architecture in your palm", with stories, close-ups and colours | Homepage film, case pages, project list |
| "Three concepts by our studio", "The work speaks" | Homepage |
| "Industries we design for: retail, fragrance, technology, hospitality" (implied experience) | Homepage strip |
| "The planned control panel lets you edit content" | FAQ |
| Four generic services without pages, two articles without a body | Services, insights |
| 126 demo phrases that were also downloaded by every visitor | Site scripts |

They live on only in \`tests/fixtures/\`, where they prove that the approved design has not moved.

The three photographs stay as illustrations of a service. Their descriptions say "illustrative image". The phone picture shows an invented shop screen; replace it when a real one is available.

## Needed from the company
- Projects that may be shown: name, pictures, story, written approval, and evidence for every result
- Contact details: email, phone or WhatsApp, city, social accounts
- Legal name and commercial registration, privacy policy and terms
- Confirmation of the 12 services, and of any Salla or Zid partnership before it is mentioned
- Team names and photographs, client quotes and logos, if they should appear
`)
console.log('written')
