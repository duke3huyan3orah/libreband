// Local storage only: nothing leaves this browser. SPDX-License-Identifier: Apache-2.0
const open = () => new Promise((ok, no) => { const q = indexedDB.open('libreband', 1); q.onupgradeneeded = () => q.result.createObjectStore('records', { keyPath: 'time' }); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); });
let db; const store = async mode => (db ??= await open()).transaction('records', mode).objectStore('records');
export async function allRecords() { const s = await store('readonly'); return new Promise((ok, no) => { const q = s.getAll(); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); }
export async function putRecords(list) { const s = await store('readwrite'); for (const r of list) s.put(r); return new Promise((ok, no) => { s.transaction.oncomplete = ok; s.transaction.onerror = () => no(s.transaction.error); }); }
export async function clearRecords() { const s = await store('readwrite'); s.clear(); return new Promise(ok => { s.transaction.oncomplete = ok; }); }
export const get = (k, d) => { try { return JSON.parse(localStorage.getItem('lb.' + k)) ?? d; } catch { return d; } };
export const set = (k, v) => localStorage.setItem('lb.' + k, JSON.stringify(v));

const FIELDS = ['time', 'hr', 'hrMin', 'hrMax', 'rmssd', 'resp', 'spo2', 'temp', 'steps', 'motion', 'battery', 'flags'];
export const toCsv = recs => FIELDS.join(',') + '\n' + recs.map(r => FIELDS.map(f => r[f] ?? '').join(',')).join('\n') + '\n';
export function fromCsv(text) {
  const [head, ...rows] = text.trim().split(/\r?\n/); if (head !== FIELDS.join(',')) throw Error('This is not a LibreBand CSV export.');
  return rows.map((l, i) => { const c = l.split(','), r = Object.fromEntries(FIELDS.map((f, j) => [f, c[j] === '' || c[j] == null ? null : Number(c[j])])); if (!Number.isInteger(r.time) || c.length !== FIELDS.length || Object.values(r).some(Number.isNaN)) throw Error(`Line ${i + 2} is damaged.`); return r; });
}
