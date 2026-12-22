// Arabic is the source language. en.js holds the English for every Arabic text, and
// tools/build.mjs refuses to build if one is missing.
import {en} from './en.js'
export const lang = document.documentElement.lang === 'en' ? 'en' : 'ar'
export const t = text => lang === 'en' ? en[text] ?? text : text
