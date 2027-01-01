import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as A from '../js/analytics.mjs'; import * as P from '../js/protocol.mjs'; import { demoRecords } from '../js/demo.mjs'; import { toCsv, fromCsv, toSummaryCsv, summaryFields } from '../js/db.mjs'; import { fixTimes } from '../js/band.mjs';
const END = Date.UTC(2026, 5, 30, 20) / 1000, near = (a, b, t, m) => assert.ok(Math.abs(a - b) <= t, `${m}: ${a} vs ${b} ±${t}`);
const recs = demoRecords(24, END, 0), days = A.summarize(recs, A.defaultProfile, () => 0);

test('finds one night per day at the right times', () => { for (const d of days.slice(1)) { assert.ok(d.sleep, d.key); const h = d.sleep.end % 86400 / 3600; near(h, 6.7, 1, 'wake'); near(d.sleep.asleep / 60, 7.8, 1.6, 'hours'); } });
test('stage minutes add up to time in bed', () => { for (const d of days) if (d.sleep) assert.equal(Object.values(d.sleep.minutes).reduce((a, b) => a + b), d.sleep.inBed); });
test('resting heart rate and HRV match the simulated wearer', () => { near(A.mean(days.slice(1).map(d => d.rhr)), 55, 3, 'rhr'); near(A.mean(days.slice(1).map(d => d.hrv)), 63, 6, 'hrv'); });
test('recovery stays empty until there is a baseline, then stays in range', () => { assert.equal(days[1].recovery, null); const r = days.slice(7).map(d => d.recovery); assert.ok(r.every(v => v >= 1 && v <= 99)); });
test('an ill day lowers recovery and raises alerts', () => { const d = A.summarize(demoRecords(24, END, 0, { sickDay: 20 }), A.defaultProfile, () => 0)[20], ok = days[20]; assert.ok(d.recovery < 34 && d.recovery < ok.recovery, `${d.recovery} vs ${ok.recovery}`); assert.ok(d.alerts.length >= 3); });
test('run days carry more strain and are detected as workouts', () => { const run = days.filter((d, i) => i % 7 && i % 2 === 0 && i < 24), rest = days.filter((d, i) => i % 2 && i < 24); assert.ok(A.mean(run.map(d => d.strain)) > A.mean(rest.map(d => d.strain)) + 4); assert.ok(run.every(d => d.workouts.length === 1)); assert.ok(rest.every(d => d.workouts.length === 0)); });
test('strain is bounded and monotonic', () => { assert.equal(A.strainOf(0), 0); assert.ok(A.strainOf(50) < A.strainOf(100)); assert.ok(A.strainOf(1e6) <= 21); });
test('records without a valid clock or without wear are ignored', () => { assert.deepEqual(A.summarize(recs.map(r => ({ ...r, flags: r.flags & ~4 }))), []); assert.deepEqual(A.findSleep(recs.map(r => ({ ...r, flags: 4 }))), []); });
test('empty and tiny inputs are safe', () => { assert.deepEqual(A.summarize([]), []); assert.equal(A.summarize(recs.slice(0, 3), A.defaultProfile, () => 0).length, 1); });
test('days follow local time', () => { assert.equal(A.dayKey(Date.UTC(2026, 0, 1, 23, 30) / 1000, 60), '2026-01-02'); assert.equal(A.dayStart('2026-01-02', 60), Date.UTC(2026, 0, 1, 23) / 1000); });

test('records survive encoding, and damage is rejected', () => { const r = recs[5000], b = P.encodeRecord(r); assert.deepEqual(P.parseRecord(b), r); b[6] ^= 1; assert.equal(P.parseRecord(b), null); assert.equal(P.parseRecord(new Uint8Array(20).fill(255)), 'end'); assert.equal(P.parseRecord(new Uint8Array(5)), null); });
test('CRC matches the firmware check value', () => assert.equal(P.crc8(new TextEncoder().encode('123456789')), 0xf4));
test('parses standard heart rate packets', () => { const v = new DataView(Uint8Array.of(0x10, 60, 0, 4).buffer); assert.deepEqual(P.parseHeartRate(v), { hr: 60, rr: [1000] }); });
test('commands and record layout agree with the firmware source', () => {
  const h = readFileSync(new URL('../../firmware/algo/algo.h', import.meta.url), 'utf8'), c = readFileSync(new URL('../../firmware/src/ble.c', import.meta.url), 'utf8');
  for (const [k, v] of Object.entries(P.OP)) assert.match(c, new RegExp(`OP_${k.toUpperCase()} = ${v}\\b`));
  assert.match(c, /0x4c420000 \+ \(n\), 0x7a3d, 0x4b1e, 0x9c55, 0x1d0f6a2b9e31/); assert.equal(P.UUID.records, '4c420003-7a3d-4b1e-9c55-1d0f6a2b9e31');
  const body = h.slice(h.indexOf('struct __attribute__'), h.indexOf('};', h.indexOf('struct __attribute__')))
    .replace(/\/\*[\s\S]*?\*\//g, ''), names = [...body.matchAll(/u?int(\d+)_t ([^;]+);/g)].flatMap(m => m[2].split(',').map(n => [n.trim(), m[1] / 8]));
  assert.deepEqual(names, [['time', 4], ['seq', 2], ['hr', 1], ['hr_min', 1], ['hr_max', 1], ['rmssd', 1], ['resp4', 1], ['spo2', 1], ['temp_c100', 2], ['steps', 2], ['motion', 1], ['battery', 1], ['flags', 1], ['crc', 1]]);
});
test('CSV export and import round-trip, and bad files are refused', () => { const a = recs.slice(0, 300).map(({ seq, ...r }) => r); assert.deepEqual(fromCsv(toCsv(a)), a); assert.throws(() => fromCsv('a,b\n1,2')); assert.throws(() => fromCsv(toCsv(a.slice(0, 2)).replace(/\d+/, 'x'))); });
test('minutes logged before the clock was set are recovered, older boots dropped', () => {
  const r = (time, flags) => ({ time, flags }), got = fixTimes([r(6000, 5), r(60, 1), r(120, 1), r(0, 1), r(60, 1), r(120, 1)], 60000);
  assert.deepEqual(got.map(x => x.time), [6000, 60000, 60060, 60120]); assert.ok(got.every(x => x.flags & 4)); assert.deepEqual(fixTimes([], 5), []); assert.deepEqual(fixTimes([r(60, 5), r(120, 5)], 0).length, 2);
});
test('a year of data is summarised quickly', () => { const y = demoRecords(365, END, 0), t = performance.now(); assert.equal(A.summarize(y, A.defaultProfile, () => 0).length, 366); const ms = performance.now() - t; assert.ok(ms < 15000, `${ms} ms`); console.log(`year summary: ${Math.round(ms)} ms`); });
test('a minute without a heart rate does not blank the workout peak', () => { const t0 = 1700000000, recs = []; for (let i = 0; i < 15; i++) recs.push({ time: t0 + i * 60, hr: 150, hrMax: 155, flags: A.WORN, steps: 0 }); recs.push({ time: t0 + 15 * 60, flags: A.WORN, steps: 0 }); recs.push({ time: t0 + 16 * 60, hr: 152, hrMax: 158, flags: A.WORN, steps: 0 }); const [w] = A.workouts(recs, 60, 190); assert.equal(w.maxHr, 158); });
test('daily summary CSV has one row per day and opens in a spreadsheet', () => {
  const days = A.summarize(demoRecords(14, END, 0), A.defaultProfile, () => 0), csv = toSummaryCsv(days), lines = csv.trim().split('\n'), head = lines[0].split(',');
  assert.equal(lines[0], summaryFields.join(',')); assert.equal(lines.length, days.length + 1);
  for (const l of lines.slice(1)) { const c = l.split(','); assert.equal(c.length, head.length); assert.match(c[0], /^\d{4}-\d{2}-\d{2}$/); for (const v of c.slice(1)) assert.ok(v === '' || Number.isFinite(Number(v)), `${v} on ${c[0]}`); }
  const row = Object.fromEntries(lines[1].split(',').map((v, i) => [head[i], v])), d = days[0];
  assert.equal(row.date, d.key); assert.equal(Number(row.steps), d.steps);
  if (d.sleep) assert.equal(Number(row.sleep_hours), +(d.sleep.asleep / 60).toFixed(2));
});
