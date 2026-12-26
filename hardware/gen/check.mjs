// Independent check: re-reads the generated KiCad files and verifies them without using the router.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const dir = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..', 'kicad');
const parse = t => { const re = /\(|\)|"(?:\\.|[^"\\])*"|[^\s()]+/g, st = [[]]; let m; while ((m = re.exec(t))) { const x = m[0]; if (x === '(') st.push([]); else if (x === ')') { const d = st.pop(); if (!st.length) throw Error('extra )'); st.at(-1).push(d); } else st.at(-1).push(x[0] === '"' ? x.slice(1, -1) : x); } if (st.length !== 1) throw Error('unbalanced ('); return st[0][0]; };
const all = (n, k) => n.filter(c => Array.isArray(c) && c[0] === k), one = (n, k) => all(n, k)[0], num = a => a.slice(1).map(Number);
const pcb = parse(readFileSync(join(dir, 'libreband.kicad_pcb'), 'utf8')), sch = parse(readFileSync(join(dir, 'libreband.kicad_sch'), 'utf8'));
const errs = [], err = (...a) => errs.push(a.join(' '));
const CL = 0.12, EDGE = 0.2, W = 34, H = 21, KX = 3.75;
const names = Object.fromEntries(all(pcb, 'net').map(n => [n[1], n[2]]));

// copper as capsules (segments, vias) and rectangles (pads)
const cu = [], fpPads = {}, holes = [], courts = [];
for (const f of all(pcb, 'footprint')) { const [x, y, a = 0] = num(one(f, 'at')), t = a * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), ref = all(f, 'property').find(p => p[1] === 'Reference')[2], side = one(f, 'layer')[1][0];
  const abs = (lx, ly) => [x + lx * c + ly * s, y - lx * s + ly * c];
  for (const p of all(f, 'pad')) { const [lx, ly, pa = 0] = num(one(p, 'at')), [w, h] = num(one(p, 'size')), [px, py] = abs(lx, ly), sw = Math.round(pa) % 180 !== 0, net = one(p, 'net')?.[2] || null, th = p[2].includes('thru');
    const o = { kind: 'pad', id: `${ref}.${p[1]}`, x: px, y: py, w: sw ? h : w, h: sw ? w : h, layers: th ? ['F.Cu', 'B.Cu', 'In1.Cu', 'In2.Cu'] : [side + '.Cu'], net, np: p[2] === 'np_thru_hole' }; cu.push(o); if (p[1]) (fpPads[ref] ??= {})[p[1]] = net; if (th) { const d = one(p, 'drill').slice(1).filter(v => v !== 'oval').map(Number), a0 = d[0], b0 = d[1] ?? d[0], hw = (sw ? b0 : a0) / 2, hh = (sw ? a0 : b0) / 2, r = Math.min(hw, hh); holes.push({ x: px, y: py, r, sx: hw - r, sy: hh - r }); } }
  const cy = all(f, 'fp_line').filter(l => one(l, 'layer')[1].endsWith('CrtYd')).flatMap(l => [abs(...num(one(l, 'start'))), abs(...num(one(l, 'end')))]);
  courts.push({ ref, side, x0: Math.min(...cy.map(p => p[0])), x1: Math.max(...cy.map(p => p[0])), y0: Math.min(...cy.map(p => p[1])), y1: Math.max(...cy.map(p => p[1])) }); }
for (const s of all(pcb, 'segment')) { const [x1, y1] = num(one(s, 'start')), [x2, y2] = num(one(s, 'end')); cu.push({ kind: 'seg', id: 'track', x1, y1, x2, y2, r: +one(s, 'width')[1] / 2, layers: [one(s, 'layer')[1]], net: names[one(s, 'net')[1]] }); }
for (const v of all(pcb, 'via')) { const [x, y] = num(one(v, 'at')); cu.push({ kind: 'via', id: 'via', x1: x, y1: y, x2: x, y2: y, r: +one(v, 'size')[1] / 2, layers: ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'], net: names[one(v, 'net')[1]] }); holes.push({ x, y, r: +one(v, 'drill')[1] / 2 }); }

const pseg = (x, y, a) => { const dx = a.x2 - a.x1, dy = a.y2 - a.y1, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a.x1) * dx + (y - a.y1) * dy) / l)) : 0; return Math.hypot(x - a.x1 - t * dx, y - a.y1 - t * dy); };
const cross = (a, b) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])), A = [a.x1, a.y1], B = [a.x2, a.y2], C = [b.x1, b.y1], D = [b.x2, b.y2]; return o(A, B, C) * o(A, B, D) < 0 && o(C, D, A) * o(C, D, B) < 0; };
const ss = (a, b) => cross(a, b) ? 0 : Math.min(pseg(a.x1, a.y1, b), pseg(a.x2, a.y2, b), pseg(b.x1, b.y1, a), pseg(b.x2, b.y2, a));
const sides = p => { const [l, r, t, b] = [p.x - p.w / 2, p.x + p.w / 2, p.y - p.h / 2, p.y + p.h / 2]; return [[l, t, r, t], [r, t, r, b], [r, b, l, b], [l, b, l, t]].map(([x1, y1, x2, y2]) => ({ x1, y1, x2, y2 })); };
const inside = (x, y, p) => Math.abs(x - p.x) <= p.w / 2 && Math.abs(y - p.y) <= p.h / 2;
const dist = (a, b) => { if (a.kind === 'pad' && b.kind === 'pad') return Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.w + b.w) / 2), Math.max(0, Math.abs(a.y - b.y) - (a.h + b.h) / 2)); if (a.kind === 'pad') return dist(b, a); if (b.kind === 'pad') return inside(a.x1, a.y1, b) || inside(a.x2, a.y2, b) ? -a.r : Math.min(...sides(b).map(s => ss(a, s))) - a.r; return ss(a, b) - a.r - b.r; };

const par = cu.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i])); let minGap = 9;
for (let i = 0; i < cu.length; i++) { const a = cu[i];
  for (let j = i + 1; j < cu.length; j++) { const b = cu[j]; if (!a.layers.some(l => b.layers.includes(l))) continue; const d = dist(a, b);
    if (a.net && a.net === b.net) { if (d <= 1e-6) par[find(i)] = find(j); }
    else if (!(a.kind === 'pad' && b.kind === 'pad' && a.id.split('.')[0] === b.id.split('.')[0] && a.np !== b.np)) { minGap = Math.min(minGap, d); if (d < CL - 1e-4) err('clearance', a.id, a.net, b.id, b.net, d.toFixed(3)); } }
  if (a.kind !== 'pad') { const lo = Math.min(a.x1, a.x2) - a.r, e = Math.min(lo, W - Math.max(a.x1, a.x2) - a.r, Math.min(a.y1, a.y2) - a.r, H - Math.max(a.y1, a.y2) - a.r); if (e < EDGE - 1e-6) err('edge', a.net, e.toFixed(2)); if (lo < KX - 1e-4) err('antenna keep-out', a.net); }
  if (a.kind === 'via') { for (const p of cu) if (p.kind === 'pad' && inside(a.x1, a.y1, p)) err('via in pad', p.id); }
}
for (let i = 0; i < holes.length; i++) for (let j = 0; j < i; j++) { const a = holes[i], b = holes[j]; if (Math.hypot(Math.max(0, Math.abs(a.x - b.x) - (a.sx || 0) - (b.sx || 0)), Math.max(0, Math.abs(a.y - b.y) - (a.sy || 0) - (b.sy || 0))) - a.r - b.r < 0.25 - 1e-6) err('hole spacing', a.x, a.y, b.x, b.y); }
for (let i = 0; i < courts.length; i++) for (let j = 0; j < i; j++) { const a = courts[i], b = courts[j]; if (a.side === b.side && a.x0 < b.x1 - 1e-3 && b.x0 < a.x1 - 1e-3 && a.y0 < b.y1 - 1e-3 && b.y0 < a.y1 - 1e-3) err('courtyard overlap', a.ref, b.ref); }
// planes join every via of their net
for (const n of ['GND', 'VDD']) { const v = cu.map((c, i) => [c, i]).filter(([c]) => c.net === n && c.layers.includes('In1.Cu')); v.forEach(([, i]) => par[find(i)] = find(v[0][1])); }
for (const n of new Set(Object.values(names).filter(Boolean))) { const g = new Set(cu.map((c, i) => [c, i]).filter(([c]) => c.net === n).map(([, i]) => find(i))); if (g.size !== 1) err('net not fully connected', n, g.size, 'islands'); }

// schematic -> netlist by pin and label coordinates, compared with the board
const libs = Object.fromEntries(all(one(sch, 'lib_symbols'), 'symbol').map(s => [s[1], s])), at = {}; const key = (x, y) => x.toFixed(2) + ',' + y.toFixed(2);
for (const l of all(sch, 'global_label')) { const [x, y] = num(one(l, 'at')); at[key(x, y)] = l[1]; } for (const l of all(sch, 'no_connect')) { const [x, y] = num(one(l, 'at')); at[key(x, y)] = null; }
let pins = 0; const seen = new Set();
for (const s of all(sch, 'symbol')) { const ref = all(s, 'property').find(p => p[1] === 'Reference')[2]; if (ref[0] === '#') continue; seen.add(ref); const [X, Y] = num(one(s, 'at'));
  const L = all(libs[one(s, 'lib_id')[1]], 'symbol').flatMap(u => all(u, 'pin')), got = {}; if (!fpPads[ref]) { err('no footprint for', ref); continue; }
  for (const p of L) { const [x, y] = num(one(p, 'at')), n = one(p, 'number')[1], k = key(X + x, Y - y); pins++; if (!(k in at)) err('floating pin', ref, n); got[n] = 1; if ((at[k] || null) !== (fpPads[ref][n] ?? null)) err('schematic/board mismatch', ref, n, at[k], fpPads[ref][n]); }
  for (const n in fpPads[ref]) if (!got[n]) err('pad missing from schematic', ref, n); }
for (const ref in fpPads) if (!seen.has(ref)) err('footprint missing from schematic', ref);
console.log(`checked ${cu.length} copper items, ${holes.length} holes, ${seen.size} symbols, ${pins} pins; smallest gap ${minGap.toFixed(3)} mm`);
if (errs.length) { console.log(errs.slice(0, 40).join('\n')); console.log(`FAIL: ${errs.length} problem(s)`); process.exit(1); } console.log('PASS');
