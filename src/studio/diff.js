const flat = (v, path = '', out = {}) => { if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) flat(x, path ? path + '.' + k : k, out); else out[path] = v; return out }
/** What changed between two documents, as [path, before, after]. */
export const diff = (a, b) => { const x = flat(a), y = flat(b); return [...new Set([...Object.keys(x), ...Object.keys(y)])].filter(k => x[k] !== y[k] && !((x[k] ?? '') === '' && (y[k] ?? '') === '')).map(k => [k, x[k], y[k]]) }
