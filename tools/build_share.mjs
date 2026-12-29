// The picture shown when the site is shared: the headline of the homepage beside the wing, 1200 x 630.
//   node tools/build_share.mjs     needs Playwright and Chromium on this machine
import {createRequire} from 'node:module'
import {readFileSync} from 'node:fs'
import sharp from 'sharp'
import {items} from '../content/seed.mjs'
const {chromium} = createRequire(import.meta.url)('playwright'), hero = items.find(x => x.key === 'home').data.blocks[0].props, file = (n, type) => `data:${type};base64,${readFileSync('public/' + n).toString('base64')}`
const browser = await chromium.launch(), page = await browser.newPage({viewport: {width: 1200, height: 630}, deviceScaleFactor: 2})
await page.setContent(`<html dir="rtl"><style>@font-face{font-family:A;font-weight:400;src:url(${file('alexandria-regular.woff2', 'font/woff2')})}@font-face{font-family:A;font-weight:700;src:url(${file('alexandria-bold.woff2', 'font/woff2')})}@font-face{font-family:I;font-weight:400 700;src:url(${file('inter-la.woff2', 'font/woff2')})}
body{margin:0;width:1200px;height:630px;background:#090909;color:#faf8f3;font-family:A;position:relative;overflow:hidden}img{position:absolute;left:56px;top:40px;width:550px;mix-blend-mode:screen}main{position:absolute;right:64px;top:0;height:630px;width:560px;display:flex;flex-direction:column;justify-content:center}
b{position:absolute;top:44px;right:0;font:700 36px I;direction:ltr}small{color:#ff582b;font:700 15px I;letter-spacing:.06em;direction:ltr;text-align:right}h1{font-size:62px;line-height:1.42;margin:14px 0 18px}em{font-style:normal;color:#ff582b;display:block}p{margin:0;font-size:21px;line-height:1.8;color:#ccc}</style>
<body><img src="${file('wing.webp', 'image/webp')}"><main><b>miqnaas.</b><small>${hero.eyebrow.ar.replace(' / ', '&emsp;/&emsp;')}</small><h1>${hero.line1.ar}<em>${hero.line2.ar}</em></h1><p>${hero.text.ar}</p></main>`)
await page.evaluate(() => document.fonts.ready); await sharp(await page.screenshot()).resize(1200, 630).jpeg({quality: 86, mozjpeg: true}).toFile('public/share.jpg'); await browser.close()
