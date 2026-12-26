// Plants faults in copies of the board and confirms check.mjs reports each one.
import { test } from 'node:test'; import assert from 'node:assert';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), src = join(here, '..', 'kicad');
const run = (file, edit) => { const d = mkdtempSync(join(tmpdir(), 'lb-')); try { cpSync(src, d, { recursive: true }); if (file) { const p = join(d, file), a = readFileSync(p, 'utf8'), b = edit(a); assert.notEqual(a, b, 'mutation had no effect'); writeFileSync(p, b); } const r = spawnSync(process.execPath, [join(here, 'check.mjs'), d], { encoding: 'utf8' }); return r.stdout + r.stderr; } finally { rmSync(d, { recursive: true }); } };
test('the real board passes', () => assert.match(run(), /\nPASS/));
const PCB = 'libreband.kicad_pcb', SCH = 'libreband.kicad_sch';
test('a missing track is caught', () => assert.match(run(PCB, t => t.split('\n').filter(l => !(l.includes('(segment') && l.includes('"F.Cu"') && l.includes('(width 0.25)'))).join('\n')), /not fully connected/));
test('a short is caught', () => assert.match(run(PCB, t => t.replace('  (via ', '  (segment (start 5 10) (end 30 10) (width 0.15) (layer "F.Cu") (net 1))\n  (via ')), /clearance/));
test('copper under the antenna is caught', () => assert.match(run(PCB, t => t.replace('  (via ', '  (segment (start 1 10) (end 2 10) (width 0.15) (layer "B.Cu") (net 1))\n  (via ')), /antenna/));
test('swapped SDA and SCL in the schematic is caught', () => assert.match(run(SCH, t => t.replace('(global_label "SDA"', '(global_label "SCL"')), /mismatch/));
