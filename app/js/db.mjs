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
/** One row per day: the numbers analytics.mjs already computes, in a file a spreadsheet can open. */
export const summaryFields = ['date', 'recovery', 'strain', 'sleep_hours', 'in_bed_hours', 'sleep_efficiency_pct', 'rhr', 'hrv', 'resp', 'spo2', 'temp', 'sleep_need_hours', 'sleep_debt_hours', 'steps', 'kcal_resting', 'kcal_active', 'workouts'];
export const toSummaryCsv = days => {
  const n = (v, d = 2) => v == null ? '' : +v.toFixed(d), sl = d => d.sleep;
  return summaryFields.join(',') + '\n' + days.map(d => [
    d.key, n(d.recovery, 0), n(d.strain), n(sl(d) && sl(d).asleep / 60), n(sl(d) && sl(d).inBed / 60), n(sl(d) && sl(d).efficiency * 100, 1),
    n(d.rhr, 0), n(d.hrv, 0), n(d.resp, 1), n(d.spo2, 0), n(d.temp), n(d.sleepNeed / 60), n(d.sleepDebt / 60),
    d.steps, n(d.calories && d.calories.resting, 0), n(d.calories && d.calories.active, 0), d.workouts.length,
  ].join(',')).join('\n') + '\n';
};

export function fromCsv(text) {
  const [head, ...rows] = text.trim().split(/\r?\n/); if (head !== FIELDS.join(',')) throw Error('This is not a LibreBand CSV export.');
  return rows.map((l, i) => { const c = l.split(','), r = Object.fromEntries(FIELDS.map((f, j) => [f, c[j] === '' || c[j] == null ? null : Number(c[j])])); if (!Number.isInteger(r.time) || c.length !== FIELDS.length || Object.values(r).some(Number.isNaN)) throw Error(`Line ${i + 2} is damaged.`); return r; });
}
