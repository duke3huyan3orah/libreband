// Simulated wearer for trying the app without a band. SPDX-License-Identifier: Apache-2.0
export function demoRecords(nights = 30, endTime = Math.floor(Date.now() / 60000) * 60, tz = -new Date().getTimezoneOffset(), opts = {}) {
  let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, g = () => rnd() + rnd() + rnd() - 1.5, out = [];
  const day0 = Math.floor((endTime + tz * 60) / 86400) - nights, plan = [];
  for (let d = 0; d <= nights + 1; d++) { const sick = opts.sickDay != null && d === opts.sickDay; plan.push({ bed: 22.9 + g() * 0.7, wake: 6.7 + g() * 0.6, rhr: 54 + g() * 1.6 + (sick ? 9 : 0), hrv: 62 + g() * 8 - (sick ? 28 : 0), temp: 34.1 + g() * 0.15 + (sick ? 1.3 : 0), resp: 14.4 + g() * 0.3 + (sick ? 2.5 : 0), run: d % 7 !== 0 && d % 2 === 0 ? 17.5 + g() * 0.5 : null, runLen: 0.5 + rnd() * 0.4 }); }
  let hr = 62;
  for (let t = (day0 * 86400) - tz * 60, seq = 0; t < endTime; t += 60, seq++) {
    const lt = t + tz * 60, d = Math.floor(lt / 86400) - day0, h = lt % 86400 / 3600, tonight = plan[d], next = plan[d + 1];
    const asleep = h < tonight.wake || h >= next.bed, p = h >= next.bed ? next : tonight, into = asleep ? (h >= next.bed ? h - next.bed : h + 24 - tonight.bed) : 0;
    const len = p.wake + 24 - p.bed, frac = into / len, cyc = into % 1.55 / 1.55, run = tonight.run != null && h >= tonight.run && h < tonight.run + tonight.runLen, walk = !asleep && !run && (h > 8 && h < 8.4 || h > 12.5 && h < 12.8 || rnd() < 0.06);
    const deep = asleep && cyc > 0.25 && cyc < 0.65 && frac < 0.6, rem = asleep && cyc > 0.78 && frac > 0.15, charging = h > 20.2 && h < 20.7 && d % 5 === 0;
    const target = run ? 152 + g() * 6 : walk ? 96 : asleep ? p.rhr + (deep ? 0 : rem ? 7 + g() * 5 : 4) : p.rhr + 18 + 6 * Math.sin(h);
    hr += (target - hr) * (run ? 0.3 : 0.45); const hv = Math.max(38, Math.round(hr + g())), still = !run && !walk && (asleep ? rnd() > 0.05 : rnd() > 0.5);
    out.push({ time: t, seq: seq & 65535, hr: charging ? 0 : hv, hrMin: charging ? 0 : hv - 3, hrMax: charging ? 0 : hv + 4, rmssd: still && !charging ? Math.max(8, Math.round((asleep ? p.hrv + (deep ? 6 : 0) : p.hrv * 0.62) + g() * 7)) : 0,
      resp: still && asleep ? Math.round((p.resp + g() * 0.6) * 4) / 4 : 0, spo2: still && asleep && seq % 10 === 0 ? Math.round(96.5 + g()) : 0, temp: charging ? 27 : Math.round((asleep ? p.temp : 32.6 + g() * 0.4) * 100) / 100,
      steps: run ? 160 + Math.round(g() * 6) : walk ? 95 + Math.round(g() * 20) : 0, motion: run ? 150 : walk ? 48 : asleep ? (rnd() < 0.03 ? 6 : 0) : Math.round(4 + rnd() * 14), battery: Math.max(20, 100 - Math.round(seq % 7200 / 90)), flags: (charging ? 2 : 1) | 4 | (still ? 8 : 0) });
  }
  return out;
}
