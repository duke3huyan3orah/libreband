// Builds the printable case (base + lid) around the real board data and checks that everything fits.
// Usage: npm install && npm run build
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Module from 'manifold-3d';
import { BOARD, FP, PARTS } from '../hardware/gen/design.mjs';

const wasm = await Module(); wasm.setup();
const { Manifold, CrossSection } = wasm;
const here = dirname(fileURLToPath(import.meta.url));
mkdirSync(join(here, 'stl'), { recursive: true }); mkdirSync(join(here, 'preview'), { recursive: true });

// ---------- parameters (mm) ----------
const P = {
  wall: 1.6, gap: 0.3, floor: 1.2, ledge: 1.0, ledgeW: 1.2, pcb: 0.8, top: 1.2,
  battery: { x: 0.7, y: 0.5, l: 25, w: 20, h: 5 },   // 502025 protected cell
  motor: { x: 29.8, y: 4.8, d: 8, h: 2.7 },          // 8 mm coin motor
  strap: { width: 20.6, slot: 2.6, bar: 2.4, h: 3.2 },
  lip: 1.6, lipW: 0.6, lipGap: 0.12,
  corner: 1,                                         // cavity corner; the radio module has square corners
};
const W = BOARD.w, D = BOARD.h, m = P.wall + P.gap;
const zPcb = P.floor + P.ledge, zTop = zPcb + P.pcb, zBat = zTop + 2.05 + 0.25;
const H = +(zBat + P.battery.h + 0.3 + P.top).toFixed(2), zSplit = H - P.top;
const Y = y => D - y; // board y points down, model y points up

const rounded = (x0, y0, x1, y1, r) => CrossSection.square([x1 - x0 - 2 * r, y1 - y0 - 2 * r]).offset(r, 'Round', 2, 64).translate([x0 + r, y0 + r]);
const slab = (cs, z0, z1) => cs.extrude(z1 - z0).translate([0, 0, z0]);
const block = (x0, y0, z0, x1, y1, z1) => Manifold.cube([x1 - x0, y1 - y0, z1 - z0]).translate([x0, y0, z0]);
const part = ref => PARTS.find(p => p.ref === ref);
const board = (o, r) => rounded(-o, -o, W + o, D + o, r);

// ---------- base ----------
let base = slab(board(m, BOARD.r + m), 0, zSplit);
base = base.subtract(slab(board(P.gap, P.corner), zPcb, zSplit + 1));
base = base.subtract(slab(rounded(P.ledgeW, P.ledgeW, W - P.ledgeW, D - P.ledgeW, 1.5), P.floor, zPcb + 0.01));
const [ox, oy] = part('U4').at, oyM = Y(oy);
base = base.subtract(block(ox - 1.75, oyM - 2.45, -1, ox + 1.75, oyM + 2.45, P.floor + 0.1)); // optical opening
base = base.subtract(slab(rounded(ox - 3, oyM - 3.7, ox + 3, oyM + 3.7, 0.8), -1, 0.5));       // seat for a 0.5 mm clear window
const [tx, ty] = part('U5').at;
base = base.subtract(Manifold.cylinder(P.floor + 2, 1.5, 1.5, 48).translate([tx, Y(ty), -1]));  // thermal opening
const jy = Y(part('J1').at[1]), jz = zTop + 3.26 / 2;
const plug = (w, h, x0, x1) => slab(rounded(-w / 2, -h / 2, w / 2, h / 2, h / 2 - 0.05), 0, x1 - x0).rotate([90, 0, 90]).translate([x0, jy, jz]);
base = base.subtract(plug(9.6, 3.8, W - 0.5, W + m + 1)).subtract(plug(12.4, 6.9, W + P.gap + 0.5, W + m + 1));
for (const s of [-1, 1]) { // strap loops on the long sides
  const cx = W / 2, S = P.strap, reach = S.slot + S.bar, y0 = s > 0 ? D + m - 0.6 : -m - reach, y1 = s > 0 ? D + m + reach : -m + 0.6;
  const loop = slab(rounded(cx - S.width / 2 - 2.4, y0, cx + S.width / 2 + 2.4, y1, 1.5), 0, S.h);
  const sy0 = s > 0 ? D + m : -m - S.slot, slot = block(cx - S.width / 2, sy0, -1, cx + S.width / 2, sy0 + S.slot, S.h + 1);
  base = base.add(loop.subtract(slot));
}

// ---------- lid ----------
let lid = slab(board(m, BOARD.r + m), zSplit, H);
const lo = P.gap - P.lipGap; // lip slides inside the cavity
lid = lid.add(slab(board(lo, P.corner).subtract(board(lo - P.lipW, 0.4)), zSplit - P.lip, zSplit + 0.1));

// ---------- fit check against component volumes ----------
const solids = [['PCB', slab(board(0, BOARD.r), zPcb, zTop)]];
for (const p of PARTS) { const f = FP[p.fp]; if (!f.h) continue;
  const [x, y, a] = p.at, s = a % 180 ? 1 : 0, w = f.body[s], h = f.body[1 - s], B = p.side === 'B';
  solids.push([p.ref, block(x - w / 2, Y(y) - h / 2, B ? zPcb - f.h : zTop, x + w / 2, Y(y) + h / 2, B ? zPcb : zTop + f.h)]); }
const b = P.battery, mo = P.motor;
solids.push(['battery', block(b.x, Y(b.y + b.w), zBat, b.x + b.l, Y(b.y), zBat + b.h)]);
solids.push(['motor', Manifold.cylinder(mo.h, mo.d / 2, mo.d / 2, 48).translate([mo.x, Y(mo.y), zTop + 1.4])]);
const bad = [], hit = (n1, a, n2, c) => { const v = a.intersect(c).volume(); if (v > 0.02) bad.push(`${n1} collides with ${n2}: ${v.toFixed(2)} mm3`); };
hit('base', base, 'lid', lid);
solids.forEach(([n, s], i) => { hit(n, s, 'base', base); hit(n, s, 'lid', lid); if (n !== 'PCB') solids.slice(i + 1).forEach(([n2, s2]) => hit(n, s, n2, s2)); });
for (const [n, s] of [['base', base], ['lid', lid]]) if (s.isEmpty() || s.decompose().length !== 1) bad.push(`${n} is not a single solid`);

// ---------- output ----------
const tris = s => { const g = s.getMesh(), v = i => [0, 1, 2].map(k => g.vertProperties[i * g.numProp + k]); return Array.from({ length: g.numTri }, (_, t) => [0, 1, 2].map(k => v(g.triVerts[3 * t + k]))); };
const sub = (a, c) => a.map((q, i) => q - c[i]), crossp = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];
const norm = t => { const n = crossp(sub(t[1], t[0]), sub(t[2], t[0])), l = Math.hypot(...n) || 1; return n.map(q => q / l); };
const stl = (name, s) => { const T = tris(s), buf = Buffer.alloc(84 + 50 * T.length); buf.write('LibreBand ' + name); buf.writeUInt32LE(T.length, 80); T.forEach((t, i) => [norm(t), ...t].flat().forEach((q, k) => buf.writeFloatLE(q, 84 + 50 * i + 4 * k))); writeFileSync(join(here, 'stl', name + '.stl'), buf); return T.length; };
stl('base', base); stl('lid', lid.rotate([180, 0, 0]).translate([0, 0, H])); // lid prints flat side down

const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const chunk = (t, d) => { const u = Buffer.concat([Buffer.from(t), d]); let c = ~0 >>> 0; for (const v of u) c = crcT[(c ^ v) & 255] ^ (c >>> 8); const o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length); u.copy(o, 4); o.writeUInt32BE(~c >>> 0, d.length + 8); return o; };
function render(file, items, view) { // z-buffer renderer, 2x supersampled, PNG out
  const [az, el] = view.map(q => q * Math.PI / 180), F = [], L = [0.35, -0.5, 0.79], SS = 2;
  const pr = p => { const x = p[0] * Math.cos(az) - p[1] * Math.sin(az), y = p[0] * Math.sin(az) + p[1] * Math.cos(az); return [x, -(y * Math.sin(el) + p[2] * Math.cos(el)), -y * Math.cos(el) + p[2] * Math.sin(el)]; };
  for (const [s, c] of items) for (const t of tris(s)) { const n = norm(t), k = 0.5 + 0.5 * Math.max(0, n[0] * L[0] + n[1] * L[1] + n[2] * L[2]); F.push([t.map(pr), c.map(v => v * k)]); }
  const A = F.flatMap(f => f[0]), mm = k => A.reduce((r, p) => [Math.min(r[0], p[k]), Math.max(r[1], p[k])], [1e9, -1e9]), [x0, x1] = mm(0), [y0, y1] = mm(1);
  const S = SS * 960 / (x1 - x0 + 4), w = SS * 960, h = SS * Math.ceil(S * (y1 - y0 + 4) / SS), z = new Float32Array(w * h).fill(-1e9), px = new Float32Array(w * h * 3).fill(255);
  for (const [q, c] of F) { const [a, b, d] = q.map(p => [(p[0] - x0 + 2) * S, (p[1] - y0 + 2) * S, p[2]]), ar = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]); if (Math.abs(ar) < 1e-9) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(a[1], b[1], d[1]))); j <= Math.min(h - 1, Math.max(a[1], b[1], d[1])); j++) for (let i = Math.max(0, Math.ceil(Math.min(a[0], b[0], d[0]))); i <= Math.min(w - 1, Math.max(a[0], b[0], d[0])); i++) {
      const u = ((b[0] - i) * (d[1] - j) - (b[1] - j) * (d[0] - i)) / ar, v = ((d[0] - i) * (a[1] - j) - (d[1] - j) * (a[0] - i)) / ar, t = 1 - u - v; if (u < 0 || v < 0 || t < 0) continue;
      const Z = u * a[2] + v * b[2] + t * d[2], k = j * w + i; if (Z > z[k]) { z[k] = Z; px[3 * k] = c[0]; px[3 * k + 1] = c[1]; px[3 * k + 2] = c[2]; } } }
  const ow = w / SS, oh = h / SS, raw = Buffer.alloc(oh * (1 + 3 * ow));
  for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) for (let c = 0; c < 3; c++) { let v = 0; for (let a = 0; a < SS; a++) for (let b = 0; b < SS; b++) v += px[3 * ((j * SS + a) * w + i * SS + b) + c]; raw[j * (1 + 3 * ow) + 1 + 3 * i + c] = v / SS / SS; }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(ow); ih.writeUInt32BE(oh, 4); ih[8] = 8; ih[9] = 2;
  writeFileSync(join(here, 'preview', file), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const GREY = [96, 104, 116], up = 14, col = n => n === 'PCB' ? [40, 130, 80] : n === 'battery' ? [205, 170, 80] : n === 'motor' ? [190, 195, 205] : n === 'J1' ? [205, 210, 218] : [70, 74, 84];
const inner = solids.filter(([n]) => n !== 'battery').map(([n, s]) => [s.translate([0, 0, up]), col(n)]);
render('exploded.png', [[base, GREY], ...inner, [solids.find(([n]) => n === 'battery')[1].translate([0, 0, up * 1.7]), col('battery')], [lid.translate([0, 0, up * 2.6]), GREY]], [-28, 32]);
render('assembled.png', [[base, GREY], [lid, [80, 88, 100]]], [-28, 32]);
render('skin-side.png', [[base.rotate([180, 0, 0]), GREY]], [-20, 60]);
console.log(`case ${(W + 2 * m).toFixed(1)} x ${(D + 2 * m).toFixed(1)} x ${H} mm (${(D + 2 * m + 2 * (P.strap.slot + P.strap.bar)).toFixed(1)} mm across the strap loops), plastic ${((base.volume() + lid.volume()) / 1000).toFixed(1)} cm3`);
if (bad.length) { console.log(bad.join('\n') + '\nFAIL'); process.exit(1); } console.log(`fit check: ${solids.length} components, no collisions\nPASS`);
