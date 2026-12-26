// Two-signal-layer grid router. GND and VDD drop straight to inner planes.
import { BOARD, RULES, PLANES, POWER, placedPads } from './design.mjs';

const G = 0.05, NX = Math.round(BOARD.w / G) + 1, NY = Math.round(BOARD.h / G) + 1, N = NX * NY;
const MULTI = 65535;
const pads = placedPads();
const nets = [...new Set(pads.map(p => p.net).filter(Boolean))];
const id = Object.fromEntries(nets.map((n, i) => [n, i + 1]));
const widthOf = n => POWER.has(n) ? RULES.power : RULES.track;
const rectDist = (px, py, r) => Math.hypot(Math.max(0, Math.abs(px - r.x) - r.w / 2), Math.max(0, Math.abs(py - r.y) - r.h / 2));

function segDist(px, py, a) {
  const dx = a.x2 - a.x1, dy = a.y2 - a.y1, l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((px - a.x1) * dx + (py - a.y1) * dy) / l)) : 0;
  return Math.hypot(px - a.x1 - t * dx, py - a.y1 - t * dy);
}

class Maps {
  constructor() {
    this.trk = [RULES.track, RULES.power].map(() => [new Uint16Array(N), new Uint16Array(N)]);
    this.via = new Uint16Array(N);
    const e = RULES.edge, K = BOARD.antennaKeepout;
    for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
      const x = i * G, y = j * G, k = j * NX + i, R = BOARD.r;
      let d = Math.min(x, y, BOARD.w - x, BOARD.h - y);
      const qx = Math.min(x, BOARD.w - x), qy = Math.min(y, BOARD.h - y);
      if (qx < R && qy < R) d = R - Math.hypot(R - qx, R - qy);
      const ko = x < K.x1 ? 0 : x - K.x1;
      [RULES.track, RULES.power].forEach((w, c) => { if (d < e + w / 2 || ko < w / 2) this.trk[c][0][k] = this.trk[c][1][k] = MULTI; });
      if (d < e + RULES.via / 2 || ko < RULES.via / 2) this.via[k] = MULTI;
    }
    for (const p of pads) this.pad(p);
  }
  stamp(arr, net, box, m, dist) {
    const i0 = Math.max(0, Math.ceil((box[0] - m) / G)), i1 = Math.min(NX - 1, Math.floor((box[2] + m) / G));
    const j0 = Math.max(0, Math.ceil((box[1] - m) / G)), j1 = Math.min(NY - 1, Math.floor((box[3] + m) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (dist(i * G, j * G) < m - 1e-6) {
      const k = j * NX + i; arr[k] = arr[k] === 0 || arr[k] === net ? net : MULTI;
    }
  }
  all(net, layers, box, dist, extra = 0) {
    [RULES.track, RULES.power].forEach((w, c) => layers.forEach(l => this.stamp(this.trk[c][l], net, box, RULES.clearance + w / 2 + extra, dist)));
    this.stamp(this.via, net, box, RULES.clearance + RULES.via / 2 + extra, dist);
  }
  pad(p) {
    const net = p.net ? id[p.net] : MULTI, box = [p.x - p.w / 2, p.y - p.h / 2, p.x + p.w / 2, p.y + p.h / 2];
    const layers = p.layer === '*' ? [0, 1] : [p.layer === 'B' ? 1 : 0], d = (x, y) => rectDist(x, y, p);
    this.all(net, layers, box, d, p.pad.npth ? 0.1 : 0);
    this.stamp(this.via, MULTI, box, p.pad.drill ? 0.3 : RULES.via / 2 + 0.03, d); // no via in pad
  }
  seg(s) { this.all(id[s.net], [s.l], [Math.min(s.x1, s.x2), Math.min(s.y1, s.y2), Math.max(s.x1, s.x2), Math.max(s.y1, s.y2)], (x, y) => segDist(x, y, s), s.w / 2); }
  viaAt(v) { const b = [v.x, v.y, v.x, v.y], d = (x, y) => Math.hypot(x - v.x, y - v.y);
    this.all(id[v.net], [0, 1], b, d, RULES.via / 2); this.stamp(this.via, MULTI, b, RULES.drill + 0.25, d); } // hole-to-hole 0.25
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(k, v) { let i = this.k.length; this.k.push(k); this.v.push(v); while (i) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; } this.k[i] = k; this.v[i] = v; }
  pop() { const r = this.v[0], k = this.k.pop(), v = this.v.pop(), n = this.k.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; } this.k[i] = k; this.v[i] = v; } return r; }
}

const cost = new Float32Array(2 * N), from = new Int32Array(2 * N), seen = new Uint32Array(2 * N), done = new Uint32Array(2 * N);
let stampNo = 0;
const DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

// Dijkstra from a set of cells to a goal mask; plane=true also accepts any legal via site.
function search(M, net, starts, goal, plane) {
  const n = id[net], c = POWER.has(net) ? 1 : 0, T = M.trk[c], heap = new Heap(); stampNo++;
  const ok = (l, k) => T[l][k] === 0 || T[l][k] === n;
  const vok = k => (M.via[k] === 0 || M.via[k] === n) && ok(0, k) && ok(1, k);
  for (const s of starts) { cost[s] = 0; from[s] = -1; seen[s] = stampNo; heap.push(0, s); }
  while (heap.k.length) {
    const u = heap.pop(); if (done[u] === stampNo) continue; done[u] = stampNo;
    const l = u >= N ? 1 : 0, k = u - l * N;
    const viaHere = vok(k);
    if (goal[u] || (plane && viaHere)) { const path = []; for (let q = u; q !== -1; q = from[q]) path.push(q); return { path: path.reverse(), drop: !goal[u] }; }
    const i = k % NX, j = (k / NX) | 0;
    for (const [dx, dy, w] of DIRS) {
      const a = i + dx, b = j + dy; if (a < 0 || b < 0 || a >= NX || b >= NY) continue;
      const kk = b * NX + a, v = kk + l * N; if (!ok(l, kk) || done[v] === stampNo) continue;
      const cc = cost[u] + w; if (seen[v] !== stampNo || cc < cost[v]) { seen[v] = stampNo; cost[v] = cc; from[v] = u; heap.push(cc, v); }
    }
    if (viaHere) { const v = k + (1 - l) * N, cc = cost[u] + 30; if (done[v] !== stampNo && (seen[v] !== stampNo || cc < cost[v])) { seen[v] = stampNo; cost[v] = cc; from[v] = u; heap.push(cc, v); } }
  }
  return null;
}

const inPad = p => { const out = [], ls = p.layer === '*' ? [0, 1] : [p.layer === 'B' ? 1 : 0], m = 0.06;
  for (let j = Math.ceil((p.y - p.h / 2 + m) / G); j * G <= p.y + p.h / 2 - m; j++) for (let i = Math.ceil((p.x - p.w / 2 + m) / G); i * G <= p.x + p.w / 2 - m; i++) ls.forEach(l => out.push(l * N + j * NX + i)); return out; };

function routeNet(M, net, segs, vias) {
  const terms = pads.filter(p => p.net === net).map(p => ({ p, cells: inPad(p) })), plane = net in PLANES, w = widthOf(net);
  const goal = new Uint8Array(2 * N); let tree = [], pending = terms.slice(), fails = 0;
  const grow = cells => { for (const c of cells) if (!goal[c]) { goal[c] = 1; tree.push(c); } };
  if (!plane) grow(pending.shift().cells);
  while (pending.length) {
    pending.sort((a, b) => 0);
    let t = pending.shift();
    if (t.cells.some(c => goal[c])) { grow(t.cells); continue; }
    const res = search(M, net, t.cells, goal, plane);
    if (!res) { fails++; continue; }
    const P = res.path, pt = c => { const l = c >= N ? 1 : 0, k = c - l * N; return [l, (k % NX) * G, ((k / NX) | 0) * G]; };
    let a = 0; const newSegs = [], newVias = [];
    for (let i = 1; i < P.length; i++) {
      const [l0, x0, y0] = pt(P[i - 1]), [l1, x1, y1] = pt(P[i]);
      if (l0 !== l1) { newVias.push({ x: x1, y: y1, net }); a = i; continue; }
      const nx = i + 1 < P.length ? pt(P[i + 1]) : null, turn = !nx || nx[0] !== l1 || Math.abs((nx[1] - x1) - (x1 - x0)) > 1e-6 || Math.abs((nx[2] - y1) - (y1 - y0)) > 1e-6;
      if (turn) { const s = pt(P[a]); newSegs.push({ x1: s[1], y1: s[2], x2: x1, y2: y1, l: l1, w, net }); a = i; }
    }
    if (res.drop) { const e = pt(P[P.length - 1]); newVias.push({ x: e[1], y: e[2], net }); const k = P[P.length - 1] % N; grow([k, k + N]); }
    newSegs.forEach(s => { segs.push(s); M.seg(s); }); newVias.forEach(v => { vias.push(v); M.viaAt(v); });
    grow(P); grow(t.cells);
  }
  return fails;
}

export function route(limitMs = 45000, log = console.error) {
  const t0 = Date.now(), pri = {}; nets.forEach(n => pri[n] = 0);
  const span = n => { const q = pads.filter(p => p.net === n); return Math.max(...q.map(p => p.x)) - Math.min(...q.map(p => p.x)) + Math.max(...q.map(p => p.y)) - Math.min(...q.map(p => p.y)); };
  let best = null;
  for (let it = 0; Date.now() - t0 < limitMs; it++) {
    const M = new Maps(), segs = [], vias = [], failed = [];
    const order = nets.slice().sort((a, b) => pri[b] - pri[a] || ((a in PLANES) ? 1 : 0) - ((b in PLANES) ? 1 : 0) || span(a) - span(b));
    for (const n of order) { const f = routeNet(M, n, segs, vias); if (f) { failed.push(n + ':' + f); pri[n] += 1 + it * 0.1; } }
    if (!best || failed.length < best.failed.length) best = { segs, vias, failed };
    log(`pass ${it}: ${segs.length} segments, ${vias.length} vias, unrouted ${failed.join(' ') || 'none'} (${Date.now() - t0} ms)`);
    if (!failed.length) break;
  }
  return best;
}
if (process.argv[1]?.endsWith('route.mjs')) route();
