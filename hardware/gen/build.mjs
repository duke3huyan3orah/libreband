// Generates the KiCad project, BOM, placement file and preview SVGs.  Usage: node hardware/gen/build.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOARD, RULES, FP, PARTS, placedPads } from './design.mjs';
import { route } from './route.mjs';

const HW = join(dirname(fileURLToPath(import.meta.url)), '..'), K = join(HW, 'kicad'), F = join(HW, 'fabrication');
[K, F, join(HW, 'preview')].forEach(d => mkdirSync(d, { recursive: true }));
const uid = s => { const h = createHash('sha1').update('libreband:' + s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const f = v => String(+v.toFixed(4)), q = s => `"${String(s).replace(/"/g, '\\"')}"`;
const ROOT = uid('root');

const R = route();
if (R.failed.length) { console.error('Unrouted:', R.failed); process.exit(1); }
const pads = placedPads(), nets = [...new Set(pads.map(p => p.net).filter(Boolean))].sort(), nid = Object.fromEntries(nets.map((n, i) => [n, i + 1]));
// KiCad names single-pin nets for unconnected pads itself; leaving them netless is valid.

// ---------- PCB ----------
const line = (l, a, b, w = 0.1) => `(fp_line (start ${f(a[0])} ${f(a[1])}) (end ${f(b[0])} ${f(b[1])}) (stroke (width ${w}) (type solid)) (layer "${l}"))`;
const box = (l, w, h, t, oy = 0) => { const a = [-w / 2, oy - h / 2], b = [w / 2, oy - h / 2], c = [w / 2, oy + h / 2], d = [-w / 2, oy + h / 2]; return [[a, b], [b, c], [c, d], [d, a]].map(([p, r]) => line(l, p, r, t)).join('\n    '); };
const fps = PARTS.map(p => {
  const fp = FP[p.fp], B = p.side === 'B', S = B ? 'B' : 'F', [x, y, a] = p.at;
  const mine = pads.filter(z => z.part === p), ext = mine.reduce((m, z) => [Math.max(m[0], Math.abs(z.lx) + z.pad.w / 2), Math.max(m[1], Math.abs(z.ly) + z.pad.h / 2)], [fp.body[0] / 2, fp.body[1] / 2]);
  const fx = { effects: `(effects (font (size 0.6 0.6) (thickness 0.1))${B ? ' (justify mirror)' : ''})` };
  const ps = mine.map((z, i) => {
    const at = `(at ${f(z.lx)} ${f(z.ly)}${a ? ' ' + a : ''})`, sz = `(size ${f(z.pad.w)} ${f(z.pad.h)})`;
    if (z.pad.npth) return `(pad "" np_thru_hole circle ${at} ${sz} (drill ${z.pad.npth}) (layers "*.Cu" "*.Mask") (uuid "${uid(p.ref + 'np' + i)}"))`;
    const net = z.net ? ` (net ${nid[z.net]} ${q(z.net)})` : '', fn = ` (pinfunction ${q(p.pins[z.n][0])})`;
    if (z.pad.drill) return `(pad ${q(z.n)} thru_hole oval ${at} ${sz} (drill oval ${z.pad.drill.join(' ')}) (layers "*.Cu" "*.Mask")${net}${fn} (uuid "${uid(p.ref + 'pt' + i)}"))`;
    const lay = fp.bare ? `"${S}.Cu" "${S}.Mask"` : `"${S}.Cu" "${S}.Paste" "${S}.Mask"`;
    return `(pad ${q(z.n)} smd roundrect ${at} ${sz} (layers ${lay}) (roundrect_rratio 0.15)${net}${fn} (uuid "${uid(p.ref + 'p' + i)}"))`;
  });
  const pin1 = mine.find(z => z.n === '1');
  const dot = pin1 && !fp.bare && p.pins[1][0] !== '~' ? `\n    (fp_circle (center ${f(pin1.lx + Math.sign(pin1.lx || 1) * (pin1.pad.w / 2 + 0.25))} ${f(pin1.ly)}) (end ${f(pin1.lx + Math.sign(pin1.lx || 1) * (pin1.pad.w / 2 + 0.25) + 0.1)} ${f(pin1.ly)}) (stroke (width 0.1) (type solid)) (fill solid) (layer "${S}.Fab"))` : '';
  return `  (footprint "LibreBand:${p.fp}" (layer "${S}.Cu") (uuid "${uid('fp' + p.ref)}") (at ${f(x)} ${f(y)}${a ? ' ' + a : ''})
    (property "Reference" ${q(p.ref)} (at 0 0 ${a}) (layer "${S}.Fab") (uuid "${uid('r' + p.ref)}") ${fx.effects})
    (property "Value" ${q(p.val)} (at 0 0.9 ${a}) (layer "${S}.Fab") (hide yes) (uuid "${uid('v' + p.ref)}") ${fx.effects})
    (path "/${uid('sym' + p.ref)}") (sheetname "Root") (sheetfile "libreband.kicad_sch")
    (attr smd${fp.bare ? ' exclude_from_pos_files exclude_from_bom' : ''})
    ${box(S + '.Fab', fp.body[0], fp.body[1], 0.1)}
    ${box(S + '.CrtYd', 2 * ext[0] + 0.1, 2 * ext[1] + 0.1, 0.05)}${dot}
    ${ps.join('\n    ')}
  )`;
});
const W = BOARD.w, H = BOARD.h, r = BOARD.r, k = r * (1 - Math.SQRT1_2);
const edge = [[r, 0, W - r, 0], [W, r, W, H - r], [W - r, H, r, H], [0, H - r, 0, r]].map((e, i) => `  (gr_line (start ${f(e[0])} ${f(e[1])}) (end ${f(e[2])} ${f(e[3])}) (stroke (width 0.1) (type solid)) (layer "Edge.Cuts") (uuid "${uid('e' + i)}"))`)
  .concat([[W - r, 0, W - k, k, W, r], [W, H - r, W - k, H - k, W - r, H], [r, H, k, H - k, 0, H - r], [0, r, k, k, r, 0]].map((e, i) => `  (gr_arc (start ${f(e[0])} ${f(e[1])}) (mid ${f(e[2])} ${f(e[3])}) (end ${f(e[4])} ${f(e[5])}) (stroke (width 0.1) (type solid)) (layer "Edge.Cuts") (uuid "${uid('a' + i)}"))`));
const zone = (net, layer, x0) => `  (zone (net ${nid[net]}) (net_name "${net}") (layer "${layer}") (uuid "${uid('z' + layer)}") (hatch edge 0.5) (connect_pads (clearance ${RULES.clearance})) (min_thickness 0.15) (filled_areas_thickness no)
    (fill yes (thermal_gap 0.2) (thermal_bridge_width 0.2) (island_removal_mode 0))
    (polygon (pts (xy ${x0} 0.3) (xy ${W - 0.3} 0.3) (xy ${W - 0.3} ${H - 0.3}) (xy ${x0} ${H - 0.3}))))`;
const KO = BOARD.antennaKeepout;
const LAY = `(0 "F.Cu" signal) (1 "In1.Cu" power) (2 "In2.Cu" power) (31 "B.Cu" signal) (34 "B.Paste" user) (35 "F.Paste" user) (36 "B.SilkS" user "B.Silkscreen") (37 "F.SilkS" user "F.Silkscreen") (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user) (45 "Margin" user) (46 "B.CrtYd" user "B.Courtyard") (47 "F.CrtYd" user "F.Courtyard") (48 "B.Fab" user) (49 "F.Fab" user)`;
const silk = PARTS.filter(p => FP[p.fp].bare).map(p => { const up = p.fp === 'PAD_TEST'; return `  (gr_text ${q(p.val)} (at ${f(p.at[0])} ${f(up ? 2.75 : p.at[1] + (p.at[1] < 5 ? -1.45 : 1.45))}) (layer "F.SilkS") (uuid "${uid('s' + p.ref)}") (effects (font (size 0.5 0.5) (thickness 0.08))))`; });
writeFileSync(join(K, 'libreband.kicad_pcb'), `(kicad_pcb (version 20240108) (generator "libreband_gen") (generator_version "1.0")
  (general (thickness 0.8) (legacy_teardrops no)) (paper "A4")
  (title_block (title "LibreBand") (rev "A") (comment 1 "CERN-OHL-S-2.0"))
  (layers ${LAY})
  (setup (pad_to_mask_clearance 0.04) (allow_soldermask_bridges_in_footprints yes) (tenting front back))
  (net 0 "")
${nets.map(n => `  (net ${nid[n]} ${q(n)})`).join('\n')}
${fps.join('\n')}
${edge.join('\n')}
${silk.join('\n')}
${R.segs.map((s, i) => `  (segment (start ${f(s.x1)} ${f(s.y1)}) (end ${f(s.x2)} ${f(s.y2)}) (width ${s.w}) (layer "${s.l ? 'B' : 'F'}.Cu") (net ${nid[s.net]}) (uuid "${uid('t' + i)}"))`).join('\n')}
${R.vias.map((v, i) => `  (via (at ${f(v.x)} ${f(v.y)}) (size ${RULES.via}) (drill ${RULES.drill}) (layers "F.Cu" "B.Cu") (net ${nid[v.net]}) (uuid "${uid('vi' + i)}"))`).join('\n')}
${zone('GND', 'In1.Cu', KO.x1)}
${zone('VDD', 'In2.Cu', KO.x1)}
${zone('GND', 'F.Cu', KO.x1)}
${zone('GND', 'B.Cu', KO.x1)}
  (zone (net 0) (net_name "") (layers "F.Cu" "In1.Cu" "In2.Cu" "B.Cu") (uuid "${uid('ko')}") (name "Antenna") (hatch edge 0.5) (connect_pads (clearance 0)) (min_thickness 0.25)
    (keepout (tracks not_allowed) (vias not_allowed) (pads allowed) (copperpour not_allowed) (footprints allowed)) (fill (thermal_gap 0.5) (thermal_bridge_width 0.5))
    (polygon (pts (xy 0 0) (xy ${KO.x1} 0) (xy ${KO.x1} ${H}) (xy 0 ${H}))))
)
`);

// ---------- schematic ----------
const U = 2.54, typ = (p, n) => { const [name, net] = p.pins[n]; if (!net) return name === 'NC' ? 'no_connect' : p.ref === 'J1' ? 'passive' : 'bidirectional'; return p.ref.startsWith('U') && ['GND', 'VDD', 'VBUS', 'VBAT'].includes(net) && name !== 'CSB' && name !== 'SDO' && name !== 'ADD0' ? 'power_in' : 'passive'; };
const symName = p => p.val.replace(/[^\w.+-]/g, '_') + (['R', 'C'].includes(p.ref[0]) ? '_' + p.ref[0] : '');
const geo = p => { const ks = Object.keys(p.pins), un = ks.filter(x => !p.pins[x][1]), used = ks.filter(x => p.pins[x][1]);
  const L = p.ref === 'U1' ? used.concat(un.slice(0, 14)) : ks.slice(0, Math.ceil(ks.length / 2)), Rr = ks.filter(x => !L.includes(x)), rows = Math.max(L.length, Rr.length);
  const hw = ks.length > 2 ? 5 * U : 2 * U, top = Math.floor(rows / 2) * U, pos = {};
  L.forEach((n, i) => pos[n] = [-hw - U, top - i * U, 0]); Rr.forEach((n, i) => pos[n] = [hw + U, top - i * U, 180]);
  return { pos, hw, top: top + U, bot: top - rows * U, rows }; };
const TE = '(effects (font (size 1.27 1.27)))', HE = '(effects (font (size 1.27 1.27)) hide)';
const lib = new Map(), body = [], blocks = [...new Set(PARTS.map(p => p.block))];
const colX = [70, 175, 280, 385]; let bi = 0;
const put = (p, X, Y) => {
  const g = geo(p), nm = symName(p);
  if (!lib.has(nm)) lib.set(nm, `(symbol "LibreBand:${nm}" (pin_names (offset 0.5)) (in_bom yes) (on_board yes)
      (property "Reference" "${p.ref.replace(/\d+$/, '')}" (at 0 ${f(g.top + 1.27)} 0) ${TE}) (property "Value" ${q(p.val)} (at 0 ${f(g.bot - 1.27)} 0) ${TE}) (property "Footprint" "LibreBand:${p.fp}" (at 0 0 0) ${HE}) (property "Datasheet" "" (at 0 0 0) ${HE})
      (symbol "${nm}_0_1" (rectangle (start ${f(-g.hw)} ${f(g.top)}) (end ${f(g.hw)} ${f(g.bot)}) (stroke (width 0.2) (type default)) (fill (type background))))
      (symbol "${nm}_1_1" ${Object.keys(p.pins).map(n => `(pin ${typ(p, n)} line (at ${f(g.pos[n][0])} ${f(g.pos[n][1])} ${g.pos[n][2]}) (length ${U}) (name ${q(p.pins[n][0])} ${TE}) (number ${q(n)} ${TE}))`).join('\n        ')}))`);
  body.push(`(symbol (lib_id "LibreBand:${nm}") (at ${f(X)} ${f(Y)} 0) (unit 1) (exclude_from_sim no) (in_bom ${FP[p.fp].bare ? 'no' : 'yes'}) (on_board yes) (dnp no) (uuid "${uid('sym' + p.ref)}")
    (property "Reference" ${q(p.ref)} (at ${f(X)} ${f(Y - g.top - 1.27)} 0) ${TE}) (property "Value" ${q(p.val)} (at ${f(X)} ${f(Y - g.bot + 1.6)} 0) ${TE}) (property "Footprint" "LibreBand:${p.fp}" (at ${f(X)} ${f(Y)} 0) ${HE}) (property "Datasheet" "" (at ${f(X)} ${f(Y)} 0) ${HE}) (property "Description" ${q(p.desc)} (at ${f(X)} ${f(Y)} 0) ${HE})
    ${Object.keys(p.pins).map(n => `(pin ${q(n)} (uuid "${uid('sp' + p.ref + n)}"))`).join(' ')}
    (instances (project "libreband" (path "/${ROOT}" (reference ${q(p.ref)}) (unit 1)))))`);
  for (const n of Object.keys(p.pins)) { const [px, py, a] = g.pos[n], net = p.pins[n][1], x = X + px, y = Y - py;
    body.push(net ? `(global_label ${q(net)} (shape passive) (at ${f(x)} ${f(y)} ${a === 0 ? 180 : 0}) (effects (font (size 1.27 1.27)) (justify ${a === 0 ? 'right' : 'left'})) (uuid "${uid('gl' + p.ref + n)}"))` : `(no_connect (at ${f(x)} ${f(y)}) (uuid "${uid('nc' + p.ref + n)}"))`); }
};
const snap = v => Math.round(v / U) * U;
for (const b of blocks) { const X = snap(colX[bi]); let y = 30;
  body.push(`(text ${q(b)} (at ${f(X - 25)} 20 0) (effects (font (size 2.5 2.5) (bold yes)) (justify left)) (uuid "${uid('tx' + b)}"))`);
  for (const p of PARTS.filter(p => p.block === b)) { const g = geo(p); put(p, X, snap(y + g.top)); y += g.top - g.bot + 12; } bi++; }
lib.set('PWR_FLAG', `(symbol "LibreBand:PWR_FLAG" (power) (pin_names (offset 0) hide) (in_bom no) (on_board no) (property "Reference" "#FLG" (at 0 2 0) ${HE}) (property "Value" "PWR_FLAG" (at 0 3 0) ${TE}) (property "Footprint" "" (at 0 0 0) ${HE}) (property "Datasheet" "" (at 0 0 0) ${HE})
      (symbol "PWR_FLAG_0_1" (polyline (pts (xy 0 0) (xy 0 1.27) (xy 1 2) (xy 0 2.6) (xy -1 2) (xy 0 1.27)) (stroke (width 0) (type default)) (fill (type none))))
      (symbol "PWR_FLAG_1_1" (pin power_out line (at 0 0 90) (length 0) (name "pwr" ${TE}) (number "1" ${TE}))))`);
['GND', 'VBUS', 'VBAT', 'VDD'].forEach((n, i) => { const x = snap(60 + i * 20), y = snap(270), ref = `#FLG0${i + 1}`;
  body.push(`(symbol (lib_id "LibreBand:PWR_FLAG") (at ${f(x)} ${f(y)} 0) (unit 1) (exclude_from_sim no) (in_bom no) (on_board no) (dnp no) (uuid "${uid(ref)}") (property "Reference" "${ref}" (at ${f(x)} ${f(y)} 0) ${HE}) (property "Value" "PWR_FLAG" (at ${f(x)} ${f(y - 4)} 0) ${TE}) (property "Footprint" "" (at ${f(x)} ${f(y)} 0) ${HE}) (property "Datasheet" "" (at ${f(x)} ${f(y)} 0) ${HE}) (pin "1" (uuid "${uid(ref + 'p')}")) (instances (project "libreband" (path "/${ROOT}" (reference "${ref}") (unit 1)))))`,
    `(global_label "${n}" (shape passive) (at ${f(x)} ${f(y)} 270) (effects (font (size 1.27 1.27)) (justify right)) (uuid "${uid('fl' + n)}"))`); });
writeFileSync(join(K, 'libreband.kicad_sch'), `(kicad_sch (version 20231120) (generator "libreband_gen") (generator_version "1.0") (uuid "${ROOT}") (paper "A2")
  (title_block (title "LibreBand") (rev "A") (comment 1 "CERN-OHL-S-2.0") (comment 2 "Pins sharing a label are connected"))
  (lib_symbols
    ${[...lib.values()].join('\n    ')})
  ${body.join('\n  ')}
  (sheet_instances (path "/" (page "1"))))
`);
// project-local libraries, so the project opens without missing-library warnings
writeFileSync(join(K, 'LibreBand.kicad_sym'), `(kicad_symbol_lib (version 20231120) (generator "libreband_gen") (generator_version "1.0")\n  ${[...lib.values()].map(s => s.replaceAll('"LibreBand:', '"').replace(/"Footprint" "(?!")/, '"Footprint" "LibreBand:')).join('\n  ')})\n`);
writeFileSync(join(K, 'sym-lib-table'), `(sym_lib_table (version 7) (lib (name "LibreBand")(type "KiCad")(uri "\${KIPRJMOD}/LibreBand.kicad_sym")(options "")(descr "")))\n`);
writeFileSync(join(K, 'libreband.kicad_pro'), JSON.stringify({ meta: { filename: 'libreband.kicad_pro', version: 1 }, board: { design_settings: { rules: { min_clearance: RULES.clearance, min_track_width: RULES.track, min_via_diameter: 0.4, min_through_hole_diameter: 0.2, min_via_annular_width: 0.1, min_copper_edge_clearance: 0.2, min_hole_to_hole: 0.25, min_hole_clearance: 0.2, solder_mask_to_copper_clearance: 0 }, rule_severities: { lib_footprint_issues: 'ignore', lib_footprint_mismatch: 'ignore', silk_overlap: 'warning' } } },
  erc: { rule_severities: { footprint_link_issues: 'ignore', lib_symbol_issues: 'ignore' } },
  net_settings: { classes: [{ name: 'Default', clearance: RULES.clearance, track_width: RULES.track, via_diameter: RULES.via, via_drill: RULES.drill, microvia_diameter: 0.3, microvia_drill: 0.1, diff_pair_gap: 0.15, diff_pair_width: 0.15, wire_width: 6, bus_width: 12 }], meta: { version: 3 } }, sheets: [[ROOT, 'Root']] }, null, 2) + '\n');

// ---------- BOM and placement ----------
const real = PARTS.filter(p => !FP[p.fp].bare), grp = {};
real.forEach(p => (grp[[p.val, p.fp].join('|')] ??= []).push(p));
const csv = rows => rows.map(r => r.map(c => /[",]/.test(c) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n') + '\n';
writeFileSync(join(F, 'bom.csv'), csv([['Qty', 'Designator', 'Value', 'Footprint', 'Manufacturer', 'Notes'], ...Object.values(grp).map(g => [g.length, g.map(p => p.ref).join(' '), g[0].val, g[0].fp, g[0].mfr || 'Any', g.map(p => p.desc).join('; ')])]));
// JLCPCB's format, with part numbers looked up on 2026-12-26
const LCSC = { 'MDBT50Q-1MV2': 'C5118826', '10uH': 'C76798', '10uF 10V X5R': 'C19702', 'MCP73832T-2ACI/OT': 'C38066', '4.7uF 10V X5R': 'C19666', '10k': 'C25744', 'TYPE-C-31-M-12': 'C165948', 'USBLC6-2SC6': 'C7519', '5.1k': 'C25905', 27: 'C25100', BMI270: 'C2836813', '100nF 16V X7R': 'C1525', 'MAXM86161EFD+T': 'C1530834', '1uF 10V X5R': 'C52923', TMP117AIDRVR: 'C699536', '4.7k': 'C25900', 'DMG2302UK-7': 'C460977', '100k': 'C25741', BAT54WS: 'C124205' };
writeFileSync(join(F, 'jlcpcb-bom.csv'), csv([['Comment', 'Designator', 'Footprint', 'JLCPCB Part #'], ...Object.values(grp).map(g => { if (!LCSC[g[0].val]) throw Error('no part number for ' + g[0].val); return [g[0].val, g.map(p => p.ref).join(','), g[0].fp, LCSC[g[0].val]]; })]));
writeFileSync(join(F, 'placement.csv'), csv([['Designator', 'Mid X', 'Mid Y', 'Layer', 'Rotation'], ...real.map(p => [p.ref, f(p.at[0]) + 'mm', f(-p.at[1]) + 'mm', p.side === 'B' ? 'Bottom' : 'Top', p.at[2]])]));

// ---------- previews ----------
const svg = side => { const L = side === 'B' ? 1 : 0, mx = x => side === 'B' ? W - x : x, o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-1 -1 ${W + 2} ${H + 2}" width="1080" height="${Math.round(1080 * (H + 2) / (W + 2))}" font-family="sans-serif"><rect width="${W}" height="${H}" rx="${r}" fill="#14532d"/>`);
  R.segs.filter(s => s.l === L).forEach(s => o.push(`<line x1="${f(mx(s.x1))}" y1="${f(s.y1)}" x2="${f(mx(s.x2))}" y2="${f(s.y2)}" stroke="#4ade80" stroke-width="${s.w}" stroke-linecap="round"/>`));
  pads.filter(p => p.layer === side || p.layer === '*').forEach(p => o.push(`<rect x="${f(mx(p.x) - p.w / 2)}" y="${f(p.y - p.h / 2)}" width="${f(p.w)}" height="${f(p.h)}" rx=".06" fill="#e6b450"/>`));
  R.vias.forEach(v => o.push(`<circle cx="${f(mx(v.x))}" cy="${f(v.y)}" r=".225" fill="#cbd5e1"/><circle cx="${f(mx(v.x))}" cy="${f(v.y)}" r=".1" fill="#14532d"/>`));
  PARTS.filter(p => (p.side || 'F') === side).forEach(p => { const s = p.at[2] % 180 ? 1 : 0, b = FP[p.fp].body, w = b[s], h = b[1 - s], z = Math.min(1.1, Math.max(0.55, w / 4));
    if (!FP[p.fp].bare) o.push(`<rect x="${f(mx(p.at[0]) - w / 2)}" y="${f(p.at[1] - h / 2)}" width="${w}" height="${h}" fill="none" stroke="#fff" stroke-width=".08"/>`);
    o.push(`<text x="${f(mx(p.at[0]))}" y="${f(p.at[1] + z / 3)}" font-size="${z}" text-anchor="middle" fill="#fff">${p.ref}</text>`); });
  return o.join('\n') + '\n</svg>\n'; };
writeFileSync(join(HW, 'preview', 'pcb-top.svg'), svg('F')); writeFileSync(join(HW, 'preview', 'pcb-bottom.svg'), svg('B'));
console.log(`${PARTS.length} parts, ${nets.length} nets, ${R.segs.length} segments, ${R.vias.length} vias`);
