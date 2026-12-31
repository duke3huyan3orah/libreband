// LibreBand analytics. Pure functions over minute records, so everything runs on your own device.
// Wellness estimates only, not medical advice. SPDX-License-Identifier: Apache-2.0
export const WORN = 1, CHARGING = 2, TIME_SET = 4, STILL = 8;
const DAY = 86400;

export const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;
export const median = a => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
export const sd = a => { if (a.length < 2) return null; const m = mean(a); return Math.sqrt(a.reduce((s, v) => s + (v - m) ** 2, 0) / (a.length - 1)); };
export const quantile = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, l = Math.floor(i); return s[l] + (s[Math.min(l + 1, s.length - 1)] - s[l]) * (i - l); };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const defaultProfile = { age: 30, weightKg: 70, heightCm: 172, sex: 'unspecified', maxHr: null };
export const maxHr = p => p.maxHr || Math.round(208 - 0.7 * p.age); // Tanaka 2001

/** Local calendar day as YYYY-MM-DD. tz = minutes east of UTC. */
export const dayKey = (t, tz) => new Date((t + tz * 60) * 1000).toISOString().slice(0, 10);
export const dayStart = (key, tz) => Date.parse(key + 'T00:00:00Z') / 1000 - tz * 60;
const localTz = t => -new Date(t * 1000).getTimezoneOffset();
export const tzAt = localTz;

// ---------- sleep ----------
/** Finds sleep periods. Records must be sorted by time. */
export function findSleep(recs) {
  const worn = recs.filter(r => r.flags & WORN && r.hr);
  if (worn.length < 60) return [];
  const dayMedian = median(worn.map(r => r.hr)), rest = quantile(worn.map(r => r.hr), 0.1), limit = Math.max(rest * 1.22, (rest + dayMedian) / 2);
  let lo = 0, hi = 0, m = 0, h = 0, hn = 0; // running totals over the surrounding 11 minutes
  const add = (q, k) => { m += k * q.motion; if (q.hr) { h += k * q.hr; hn += k; } };
  const asleep = r => { // quiet, and heart rate near resting
    while (hi < recs.length && recs[hi].time <= r.time + 330) add(recs[hi++], 1);
    while (recs[lo].time < r.time - 330) add(recs[lo++], -1);
    const n = hi - lo;
    return !!(r.flags & WORN) && !(r.flags & CHARGING) && n >= 6 && m / n < 5 && r.steps < 10 && hn > 0 && h / hn < limit;
  };
  const runs = []; let cur = null;
  for (const r of recs) if (asleep(r)) { if (cur && r.time - cur.end <= 60) cur.end = r.time + 60; else runs.push(cur = { start: r.time, end: r.time + 60 }); }
  const merged = []; // short wakings belong to the same night
  for (const s of runs.filter(s => s.end - s.start >= 10 * 60)) { const p = merged.at(-1); if (p && s.start - p.end <= 45 * 60) p.end = s.end; else merged.push({ ...s }); }
  return merged.filter(s => s.end - s.start >= 20 * 60).map(s => describeSleep(s, recs.filter(r => r.time >= s.start && r.time < s.end)));
}

/** Stages are a heuristic from motion, heart rate and HRV; wrist devices cannot match a sleep lab. */
function describeSleep(s, recs) {
  const hrs = recs.filter(r => r.hr).map(r => r.hr), base = median(hrs), q = quantile(hrs, 0.35), rms = median(recs.filter(r => r.rmssd).map(r => r.rmssd));
  const E = 5, raw = [];
  for (let t = s.start; t < s.end; t += E * 60) {
    const e = recs.filter(r => r.time >= t && r.time < t + E * 60), h = e.filter(r => r.hr), mot = mean(e.map(r => r.motion)) ?? 0, hr = mean(h.map(r => r.hr)) ?? base;
    const swing = h.length > 1 ? mean(h.slice(1).map((r, i) => Math.abs(r.hr - h[i].hr))) : 0, v = median(e.filter(r => r.rmssd).map(r => r.rmssd)), frac = (t - s.start) / (s.end - s.start);
    let stage = 'light';
    if (mot > 7 || hr > base * 1.25) stage = 'awake';
    else if (hr <= q && mot < 2 && swing < 1.6 && frac < 0.75) stage = 'deep';
    else if (mot < 2 && frac > 0.12 && (swing >= 1.8 || hr > base * 1.04) && (v == null || rms == null || v <= rms * 1.1)) stage = 'rem';
    raw.push(stage);
  }
  const stages = raw.map((v, i) => i && i < raw.length - 1 && raw[i - 1] === raw[i + 1] && v !== 'awake' ? raw[i - 1] : v); // drop single-epoch flickers
  const minutes = { awake: 0, light: 0, deep: 0, rem: 0 }; let left = Math.round((s.end - s.start) / 60);
  stages.forEach(v => { const m = Math.min(E, left); minutes[v] += m; left -= m; });
  const inBed = Math.round((s.end - s.start) / 60), sleep = inBed - minutes.awake, low = []; // resting HR: lowest 30-minute average
  for (let i = 0; i + 30 <= recs.length; i++) { const w = recs.slice(i, i + 30).filter(r => r.hr); if (w.length >= 20) low.push(mean(w.map(r => r.hr))); }
  const pick = k => recs.filter(r => r[k] != null && r[k] !== 0).map(r => r[k]);
  return { ...s, stages, epochMin: E, minutes, inBed, asleep: sleep, efficiency: sleep / inBed, rhr: low.length ? Math.min(...low) : null,
    hrv: median(pick('rmssd')), resp: median(pick('resp')), spo2: median(pick('spo2')), temp: median(recs.filter(r => r.temp != null && r.flags & WORN).map(r => r.temp)) };
}

// ---------- effort ----------
const hrr = (hr, rest, max) => clamp((hr - rest) / (max - rest), 0, 1);
/** Banister training impulse, mapped to a 0-21 scale that gets harder to climb. */
export function trimp(recs, rest, max) { let t = 0; for (const r of recs) if (r.hr && r.flags & WORN) { const x = hrr(r.hr, rest, max); if (x >= 0.3) t += x * 0.75 * Math.exp(1.8 * x); } return t; }
export const strainOf = t => 21 * (1 - Math.exp(-t / 110));
export function zones(recs, rest, max) { const z = [0, 0, 0, 0, 0]; for (const r of recs) if (r.hr && r.flags & WORN) { const x = hrr(r.hr, rest, max); if (x >= 0.3) z[x < 0.5 ? 0 : x < 0.6 ? 1 : x < 0.7 ? 2 : x < 0.85 ? 3 : 4]++; } return z; }

export function calories(recs, p, rest) { // Mifflin-St Jeor at rest; Keytel 2005 when the heart is working
  const m = p.sex === 'male', f = p.sex === 'female', bmr = (10 * p.weightKg + 6.25 * p.heightCm - 5 * p.age + (m ? 5 : f ? -161 : -78)) / 1440;
  const km = h => (-55.0969 + 0.6309 * h + 0.1988 * p.weightKg + 0.2017 * p.age) / 4.184, kf = h => (-20.4022 + 0.4472 * h - 0.1263 * p.weightKg + 0.074 * p.age) / 4.184;
  let active = 0; for (const r of recs) if (r.hr && r.flags & WORN && hrr(r.hr, rest, maxHr(p)) >= 0.3) active += Math.max(0, (m ? km(r.hr) : f ? kf(r.hr) : (km(r.hr) + kf(r.hr)) / 2) - bmr);
  return { resting: bmr * recs.length, active, perDayResting: bmr * 1440 };
}

export function workouts(recs, rest, max) {
  const out = []; let cur = null;
  const hot = r => r.hr && r.flags & WORN && hrr(r.hr, rest, max) >= 0.45;
  for (const r of recs) if (hot(r)) { if (cur && r.time - cur.last <= 5 * 60) cur.last = r.time; else out.push(cur = { start: r.time, last: r.time }); }
  return out.filter(w => w.last - w.start >= 10 * 60).map(w => { const x = recs.filter(r => r.time >= w.start && r.time <= w.last), h = x.filter(r => r.hr).map(r => r.hr); return { start: w.start, end: w.last + 60, avgHr: mean(h), maxHr: Math.max(...x.map(r => r.hrMax || r.hr || 0)), steps: x.reduce((s, r) => s + r.steps, 0), strain: strainOf(trimp(x, rest, max)) }; });
}

/** 0 to 3 per 15 minutes, only while still, so exercise is not mistaken for stress. */
export function stress(recs, rest, hrvBase) {
  const bins = new Map();
  for (const r of recs) if (r.hr && r.flags & WORN && r.flags & STILL && r.steps === 0) { const k = Math.floor(r.time / 900) * 900; (bins.get(k) ?? bins.set(k, []).get(k)).push(r); }
  return [...bins].filter(([, x]) => x.length >= 3).map(([time, x]) => { const v = median(x.filter(r => r.rmssd).map(r => r.rmssd)), a = (mean(x.map(r => r.hr)) / rest - 1.1) * 4, b = v && hrvBase ? Math.log(hrvBase / v) * 1.5 : a; return { time, level: clamp((a + b) / 2 + 0.5, 0, 3) }; });
}

// ---------- day by day ----------
const z = (v, base, floor) => v == null || base.length < 4 ? null : (v - mean(base)) / Math.max(sd(base), floor);

/** Builds one summary per local day. A night belongs to the day it ends on. */
export function summarize(records, profile = defaultProfile, tzOf = localTz) {
  const recs = records.filter(r => r.flags & TIME_SET).sort((a, b) => a.time - b.time); if (!recs.length) return [];
  const max = maxHr(profile), byDay = new Map();
  for (const r of recs) { const k = dayKey(r.time, tzOf(r.time)); (byDay.get(k) ?? byDay.set(k, []).get(k)).push(r); }
  const keys = [...byDay.keys()].sort(), days = []; let lastRest = null;
  const sleeps = new Map(); // detect on rolling two-day windows so a night is never cut at midnight
  keys.forEach((k, i) => { const end = byDay.get(k).at(-1).time, win = [keys[i - 2], keys[i - 1], k].flatMap(x => byDay.get(x) || []).filter(r => r.time > end - 2 * DAY); for (const s of findSleep(win)) if (dayKey(s.end, tzOf(s.end)) === k && s.start > win[0].time - 1) (sleeps.get(k) ?? sleeps.set(k, []).get(k)).push(s); });
  let debt = 0;
  for (const k of keys) {
    const day = byDay.get(k), all = (sleeps.get(k) || []).sort((a, b) => b.asleep - a.asleep), main = all[0]?.asleep >= 120 ? all[0] : null, naps = main ? all.slice(1) : all;
    const past = days.slice(-30), b = f => past.map(f).filter(v => v != null), prev = days.at(-1);
    const rhr = main?.rhr ?? null, rest = rhr ?? lastRest ?? quantile(day.filter(r => r.hr).map(r => r.hr), 0.05) ?? 60; if (rhr) lastRest = rhr;
    const t = trimp(day, rest, max), strain = strainOf(t), cal = calories(day, profile, rest);
    const base = profile.age < 18 ? 540 : profile.age > 64 ? 450 : 465, need = clamp(base + (prev ? prev.strain * 2 : 0) + debt * 0.25, 360, 600);
    const slept = main ? main.asleep : null, napMin = naps.reduce((s, n) => s + n.asleep, 0), perf = slept == null ? null : clamp((slept + napMin) / need, 0, 1);
    if (slept != null) debt = clamp(debt * 0.75 + (need - slept - napMin), 0, 240);
    const hrvs = b(d => d.hrv), zh = main?.hrv ? z(Math.log(main.hrv), hrvs.map(Math.log), 0.08) : null, zr = z(rhr, b(d => d.rhr), 1.5), zq = z(main?.resp, b(d => d.resp), 0.4), zt = z(main?.temp, b(d => d.temp), 0.25);
    let recovery = null;
    if (zh != null && zr != null && perf != null) { const s = 0.75 * zh - 0.4 * zr - 0.15 * Math.max(0, zq ?? 0) + 2.2 * (perf - 0.85) + 0.35; recovery = Math.round(100 / (1 + Math.exp(-1.1 * s))); recovery = clamp(recovery, 1, 99); }
    const mids = b(d => d.sleep?.mid), mid = main ? (((main.start + main.end) / 2 + tzOf(main.end) * 60) / 60 + 720) % 1440 : null; if (main) main.mid = mid;
    const alerts = [];
    if (zr > 2) alerts.push(['Resting heart rate', `${Math.round(rhr)} bpm, above your usual ${Math.round(mean(b(d => d.rhr)))}`]);
    if (zq > 2) alerts.push(['Breathing rate', `${main.resp.toFixed(1)}/min, above your usual ${mean(b(d => d.resp)).toFixed(1)}`]);
    if (zt != null && Math.abs(zt) > 2) alerts.push(['Skin temperature', `${zt > 0 ? '+' : ''}${(main.temp - mean(b(d => d.temp))).toFixed(1)} °C from your usual`]);
    if (zh != null && zh < -2) alerts.push(['Heart rate variability', `${Math.round(main.hrv)} ms, below your usual ${Math.round(mean(hrvs))}`]);
    days.push({ key: k, start: dayStart(k, tzOf(day[0].time)), sleep: main, naps, recovery, nights: hrvs.length, strain, trimp: t, zones: zones(day, rest, max), workouts: workouts(day, rest, max),
      rhr, hrv: main?.hrv ?? null, resp: main?.resp ?? null, spo2: main?.spo2 ?? null, temp: main?.temp ?? null, tempDelta: main?.temp != null && b(d => d.temp).length >= 4 ? main.temp - mean(b(d => d.temp)) : null,
      sleepNeed: need, sleepPerf: perf, sleepDebt: debt, consistency: mids.length >= 3 && mid != null ? clamp(1 - mean(mids.slice(-7).map(m => Math.abs(m - mid))) / 180, 0, 1) : null,
      steps: day.reduce((s, r) => s + r.steps, 0), calories: cal, vo2max: rhr ? 15.3 * max / rhr : null /* Uth 2004 */, rest, stress: stress(day, rest, mean(hrvs.slice(-14)) ?? main?.hrv), alerts, worn: day.filter(r => r.flags & WORN).length });
  }
  return days;
}
export const recoveryBand = v => v == null ? null : v >= 67 ? 'good' : v >= 34 ? 'warning' : 'critical';
