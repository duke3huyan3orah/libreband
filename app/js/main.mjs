// LibreBand app. SPDX-License-Identifier: Apache-2.0
import * as A from './analytics.mjs'; import * as DB from './db.mjs'; import { Band, supported } from './band.mjs'; import { chart, h } from './charts.mjs'; import { demoRecords } from './demo.mjs';

const $ = id => document.getElementById(id), st = { view: 'today', days: [], recs: [], i: -1, demo: false, range: 30, live: null, busy: false };
const profile = () => ({ ...A.defaultProfile, ...DB.get('profile', {}) }), band = new Band(); let connected = false;
const hm = m => m == null ? '–' : `${Math.floor(m / 60)} h ${String(Math.round(m % 60)).padStart(2, '0')} min`, clock = t => new Date(t * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), num = (v, d = 0) => v == null ? '–' : v.toLocaleString(undefined, { maximumFractionDigits: d, minimumFractionDigits: d });
const date = (k, o = { weekday: 'long', day: 'numeric', month: 'long' }) => new Date(k + 'T12:00:00').toLocaleDateString([], o), WORD = { good: '● Ready', warning: '▲ Moderate', critical: '▼ Low' };
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'bad' : ''; };

const summary = () => { const last = st.recs.at(-1)?.time ?? 0; return A.summarize(st.recs.filter(r => r.time > last - 125 * 86400), profile()); }; // 90 days of trends plus baseline
async function load() { st.demo = DB.get('demo', false); st.recs = st.demo ? demoRecords(45) : (await DB.allRecords()).sort((a, b) => a.time - b.time); st.days = summary(); st.i = st.days.length - 1; render(); }
const tile = (label, value, unit, note) => h('div', { class: 'tile' }, h('span', { class: 'label' }, label), h('span', { class: 'value' }, value, unit && value !== '–' ? h('small', {}, ' ' + unit) : null), note ? h('span', { class: 'muted' }, note) : null);
const meter = (v, max, color) => h('div', { class: 'meter' }, h('i', { style: `width:${v == null ? 0 : Math.min(100, 100 * v / max)}%;background:${color}` }));
const hero = (label, value, note, v, max, color) => h('div', { class: 'hero' }, h('span', { class: 'label' }, label), h('span', { class: 'big' }, value), meter(v, max, color), h('span', { class: 'muted' }, note));
const ofDay = d => { const e = d.start + 90000; return st.recs.filter(r => r.time >= d.start && r.time < e && A.dayKey(r.time, A.tzAt(r.time)) === d.key); };
const hours = d => [0, 6, 12, 18].map(x => ({ x: d.start + x * 3600, label: `${String(x).padStart(2, '0')}:00` }));

function nav() { const d = st.days[st.i], go = n => { st.i += n; render(); }; return h('div', { class: 'daynav' }, h('button', { onclick: () => go(-1), disabled: st.i <= 0, 'aria-label': 'Previous day' }, '‹'), h('h2', {}, date(d.key)), h('button', { onclick: () => go(1), disabled: st.i >= st.days.length - 1, 'aria-label': 'Next day' }, '›')); }

const views = {
  today() {
    const d = st.days[st.i], b = A.recoveryBand(d.recovery), pts = []; for (const r of ofDay(d)) { const k = Math.floor(r.time / 300), p = pts.at(-1); if (p?.k === k) { if (r.hr) { p.s += r.hr; p.n++; } } else pts.push({ k, x: k * 300, s: r.hr, n: r.hr ? 1 : 0 }); }
    pts.forEach(p => { p.y = p.n ? p.s / p.n : null; p.label = `at ${clock(p.x)}`; });
    return [nav(), h('div', { class: 'heroes' },
      hero('Recovery', d.recovery == null ? '–' : d.recovery + '%', d.recovery == null ? (!d.sleep ? 'Needs a night of sleep' : `Learning your baseline: ${Math.min(4, d.nights)} of 4 nights`) : WORD[b], d.recovery, 100, `var(--${b || 'good'})`),
      hero('Strain', num(d.strain, 1), 'of 21', d.strain, 21, 'var(--c1)'), hero('Sleep', d.sleepPerf == null ? '–' : Math.round(d.sleepPerf * 100) + '%', d.sleep ? `${hm(d.sleep.asleep)} of ${hm(d.sleepNeed)} needed` : 'No sleep recorded', d.sleepPerf, 1, 'var(--c1)')),
      d.alerts.length ? h('section', { class: 'alert' }, h('h3', {}, '⚠ Different from your usual'), h('ul', {}, d.alerts.map(([k, v]) => h('li', {}, h('strong', {}, k + ': '), v))), h('p', { class: 'muted' }, 'Common causes include illness, alcohol, hard training or a loose strap. This is not a diagnosis. If you feel unwell, talk to a doctor.')) : null,
      h('div', { class: 'tiles' }, tile('Resting heart rate', num(d.rhr), 'bpm'), tile('Heart rate variability', num(d.hrv), 'ms'), tile('Breathing rate', num(d.resp, 1), '/min'), tile('Blood oxygen', num(d.spo2), '%', 'Uncalibrated estimate'), tile('Skin temperature', num(d.temp, 1), '°C', d.tempDelta == null ? 'Asleep' : `${d.tempDelta >= 0 ? '+' : ''}${d.tempDelta.toFixed(1)} from usual`), tile('Steps', num(d.steps)), tile('Calories', num(d.calories.resting + d.calories.active), 'kcal', `${num(d.calories.active)} active`), tile('VO₂ max', num(d.vo2max), '', 'Rough estimate')),
      card(chart({ title: 'Heart rate', points: pts, unit: ' bpm', xTicks: hours(d) })),
      card(chart({ title: 'Time in heart rate zones', type: 'bar', points: ['Light', 'Easy', 'Steady', 'Hard', 'Peak'].map((n, i) => ({ x: i, y: d.zones[i], label: `in ${n}` })), min: 0, unit: ' min', height: 150, xTicks: ['Light', 'Easy', 'Steady', 'Hard', 'Peak'].map((label, x) => ({ x, label })) })),
      d.workouts.length ? h('section', { class: 'card' }, h('h3', {}, 'Workouts'), h('div', { class: 'scroll' }, h('table', {}, h('thead', {}, h('tr', {}, ['Start', 'Duration', 'Average', 'Highest', 'Strain'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, d.workouts.map(w => h('tr', {}, h('td', {}, clock(w.start)), h('td', {}, hm((w.end - w.start) / 60)), h('td', {}, num(w.avgHr) + ' bpm'), h('td', {}, w.maxHr + ' bpm'), h('td', {}, num(w.strain, 1)))))))) : null,
      card(chart({ title: 'Stress while still (0 calm, 3 high)', type: 'bar', points: Array.from({ length: 96 }, (_, i) => { const x = d.start + i * 900, q = d.stress.find(s => s.time === x); return { x, y: q ? q.level : null, label: `at ${clock(x)}` }; }), min: 0, max: 3, format: v => v.toFixed(1), height: 140, xTicks: hours(d) }))];
  },
  sleep() {
    const d = st.days[st.i], s = d.sleep, N = ['Deep', 'Light', 'REM', 'Awake'], L = { deep: 0, light: 1, rem: 2, awake: 3 }; if (!s) return [nav(), h('p', { class: 'card' }, 'No sleep recorded for this day.')];
    const ticks = []; for (let t = Math.ceil(s.start / 7200) * 7200; t < s.end; t += 7200) ticks.push({ x: t, label: clock(t) });
    const e = s.stages.map((v, i) => ({ x: s.start + i * 300, y: L[v], label: `at ${clock(s.start + i * 300)}` })), rs = st.recs.filter(r => r.time >= s.start && r.time < s.end);
    return [nav(), h('div', { class: 'heroes' }, hero('Asleep', hm(s.asleep), `${clock(s.start)} to ${clock(s.end)}`, d.sleepPerf, 1, 'var(--c1)'), hero('Efficiency', Math.round(s.efficiency * 100) + '%', 'of time in bed', s.efficiency, 1, 'var(--c1)'), hero('Consistency', d.consistency == null ? '–' : Math.round(d.consistency * 100) + '%', d.consistency == null ? 'Needs a few nights' : 'versus the past week', d.consistency, 1, 'var(--c1)')),
      card(chart({ title: 'Estimated sleep stages', points: e, names: N, min: -0.3, max: 3.3, xTicks: ticks })), h('div', { class: 'tiles' }, ...['deep', 'light', 'rem', 'awake'].map(k => tile(N[L[k]], hm(s.minutes[k]), '', `${Math.round(100 * s.minutes[k] / s.inBed)}% of the night`)), tile('Sleep needed', hm(d.sleepNeed), '', 'Tonight’s need rises with strain'), tile('Sleep debt', hm(d.sleepDebt)), tile('Naps', hm(d.naps.reduce((a, n) => a + n.asleep, 0)))),
      card(chart({ title: 'Heart rate overnight', points: rs.map(r => ({ x: r.time, y: r.hr || null, label: `at ${clock(r.time)}` })), unit: ' bpm', xTicks: ticks })), h('p', { class: 'muted' }, 'Stages are estimated from movement and heart rate. Total sleep is more reliable than the split between stages.')];
  },
  trends() {
    const ds = st.days.slice(-st.range), every = Math.max(1, Math.ceil(ds.length / 6)), ticks = ds.map((d, i) => ({ x: i, label: date(d.key, { day: 'numeric', month: 'short' }) })).filter((_, i) => i % every === 0), P = (f, col) => ds.map((d, i) => ({ x: i, y: f(d), label: `on ${date(d.key, { weekday: 'short', day: 'numeric', month: 'short' })}`, color: col?.(d) }));
    const C = (title, f, o = {}) => card(chart({ title, points: P(f, o.col), xTicks: ticks, height: 150, ...o }));
    return [h('div', { class: 'daynav' }, h('h2', {}, 'Trends'), h('div', { class: 'seg' }, [7, 30, 90].map(n => h('button', { 'aria-pressed': String(st.range === n), onclick: () => { st.range = n; render(); } }, `${n} days`)))), h('div', { class: 'grid2' },
      C('Recovery', d => d.recovery, { type: 'bar', min: 0, max: 100, unit: '%' }), C('Strain', d => d.strain, { type: 'bar', min: 0, max: 21, format: v => +v.toFixed(1) }), C('Hours asleep', d => d.sleep ? d.sleep.asleep / 60 : null, { type: 'bar', min: 0, unit: ' h', format: v => +v.toFixed(1) }), C('Heart rate variability', d => d.hrv, { unit: ' ms' }), C('Resting heart rate', d => d.rhr, { unit: ' bpm' }), C('Breathing rate', d => d.resp, { unit: ' /min', format: v => v.toFixed(1) }), C('Skin temperature', d => d.temp, { unit: ' °C', format: v => v.toFixed(1) }), C('Steps', d => d.steps, { type: 'bar', min: 0, format: v => v >= 1000 ? (v / 1000).toFixed(1) + 'k' : v }))];
  },
  band() {
    const p = profile(), f = (label, k, type, extra = {}) => h('label', {}, label, type === 'select' ? h('select', { name: k }, extra.options.map(([v, t]) => h('option', { value: v, selected: p[k] === v }, t))) : h('input', { name: k, type: 'number', value: p[k] ?? '', ...extra }));
    const act = fn => async () => { if (st.busy) return; st.busy = true; try { await fn(); } catch (e) { if (e.name !== 'NotFoundError') say(e.message, true); } st.busy = false; };
    return [h('h2', {}, 'Band'), h('section', { class: 'card' }, supported() ? null : h('p', {}, 'This browser cannot use Bluetooth. Open the app in Chrome or Edge on Android, Windows, macOS or Linux. On iPhone, use the Bluefy browser.'),
      connected ? h('div', {}, h('p', {}, `Connected. Battery ${band.info.battery}%.`), h('p', {}, h('span', { class: 'big', id: 'live' }, st.live ?? '–'), ' bpm now'), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: act(sync) }, 'Sync now'), h('button', { onclick: act(() => band.buzz()) }, 'Find my band'), h('button', { onclick: () => band.disconnect() }, 'Disconnect')),
        h('form', { class: 'row', onsubmit: e => { e.preventDefault(); const v = e.target.t.value; act(async () => { if (!v) return; const [H, M] = v.split(':'), t = new Date(); t.setHours(H, M, 0, 0); if (t <= new Date()) t.setDate(t.getDate() + 1); await band.alarm(Math.floor(t / 1000)); say(`Vibration alarm set for ${t.toLocaleString([], { weekday: 'long', hour: '2-digit', minute: '2-digit' })}.`); })(); } }, h('label', {}, 'Vibration alarm', h('input', { type: 'time', name: 't' })), h('button', {}, 'Set alarm'), h('button', { type: 'button', onclick: act(async () => { await band.alarm(0); say('Alarm off.'); }) }, 'Turn off')))
        : h('div', {}, h('p', {}, 'To pair for the first time, put the band on its charger.'), h('button', { class: 'primary', disabled: !supported(), onclick: act(connect) }, 'Connect band'))),
      h('section', { class: 'card' }, h('h3', {}, 'About you'), h('p', { class: 'muted' }, 'Used for calories and heart rate zones. Stays on this device.'), h('form', { class: 'fields', onsubmit: e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); DB.set('profile', { sex: v.sex, age: +v.age, weightKg: +v.weightKg, heightCm: +v.heightCm, maxHr: +v.maxHr || null }); st.days = summary(); say('Saved.'); } }, f('Age', 'age', 0, { min: 10, max: 110, required: true }), f('Weight (kg)', 'weightKg', 0, { min: 25, max: 300, step: 0.1, required: true }), f('Height (cm)', 'heightCm', 0, { min: 100, max: 230, required: true }), f('Sex, for the calorie formula', 'sex', 'select', { options: [['unspecified', 'Average of both'], ['female', 'Female'], ['male', 'Male']] }), f('Highest heart rate, if known', 'maxHr', 0, { min: 100, max: 230 }), h('button', { class: 'primary' }, 'Save'))),
      h('section', { class: 'card' }, h('h3', {}, 'Your data'), h('p', {}, st.demo ? 'Showing simulated data.' : `${num(st.recs.length)} minutes stored in this browser only. Export a backup now and then: clearing site data deletes it.`), h('div', { class: 'row' }, h('button', { onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([DB.toCsv(st.recs)], { type: 'text/csv' })), download: `libreband-${new Date().toISOString().slice(0, 10)}.csv` }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }, disabled: !st.recs.length }, 'Export CSV'), h('label', { class: 'button' }, 'Import CSV', h('input', { type: 'file', accept: '.csv', class: 'sr' })), h('button', { onclick: toggleDemo }, st.demo ? 'Leave demo' : 'Try demo data'), h('button', { class: 'danger', disabled: st.demo || !st.recs.length, onclick: act(async () => { if (!confirm('Delete all health data stored in this browser? This cannot be undone.')) return; await DB.clearRecords(); DB.set('cursor', 0); await load(); say('Deleted.'); }) }, 'Delete all'))),
      h('p', { class: 'muted' }, 'LibreBand is an open-source wellness project, not a medical device. Do not use it to diagnose or treat any condition.')];
  },
};
const card = c => h('section', { class: 'card' }, c);
async function toggleDemo() { DB.set('demo', !st.demo); await load(); say(''); }
async function connect() { say('Choose LibreBand in the browser window…'); await band.connect(); connected = true; render(); await sync(); }
async function sync() {
  const cur = DB.get('cursorDevice', null) === band.device.id ? DB.get('cursor', 0) : 0; say('Syncing…');
  const { recs, cursor } = await band.sync(cur, p => say(`Syncing… ${Math.min(99, Math.round(p * 100))}%`)); await DB.putRecords(recs); DB.set('cursor', cursor); DB.set('cursorDevice', band.device.id); DB.set('demo', false); await load(); say(recs.length ? `Synced ${num(recs.length)} minutes.` : 'Already up to date.');
}
band.addEventListener('hr', e => { st.live = e.detail.hr || null; const n = $('live'); if (n) n.textContent = st.live ?? '–'; });
band.addEventListener('disconnect', () => { connected = false; st.live = null; if (st.view === 'band') render(); });

function render() {
  $('demo').hidden = !st.demo; for (const b of document.querySelectorAll('nav button')) b.setAttribute('aria-current', b.dataset.view === st.view ? 'page' : 'false');
  const empty = !st.days.length && st.view !== 'band';
  $('view').replaceChildren(...(empty ? [h('section', { class: 'card empty' }, h('h2', {}, 'No data yet'), h('p', {}, 'Connect your band to load your readings, or look around with simulated data first.'), h('div', { class: 'row' }, h('button', { class: 'primary', onclick: () => { st.view = 'band'; render(); } }, 'Connect band'), h('button', { onclick: toggleDemo }, 'Try demo data')))] : views[st.view]()).filter(Boolean));
  const file = document.querySelector('input[type=file]'); if (file) file.onchange = async () => { try { const r = DB.fromCsv(await file.files[0].text()); await DB.putRecords(r); DB.set('demo', false); await load(); say(`Imported ${num(r.length)} minutes.`); } catch (e) { say(e.message, true); } };
}
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => { st.view = b.dataset.view; say(''); render(); scrollTo(0, 0); })); $('leave').addEventListener('click', toggleDemo);
if (new URLSearchParams(location.search).has('demo')) { DB.set('demo', true); history.replaceState(null, '', location.pathname); } // link straight to simulated data
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js'); navigator.storage?.persist?.();
load().catch(e => say(`Could not open local storage: ${e.message}`, true));
