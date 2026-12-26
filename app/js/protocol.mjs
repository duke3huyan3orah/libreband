// Binary formats shared with firmware/algo/algo.h and firmware/src/ble.h. SPDX-License-Identifier: Apache-2.0
const id = n => `4c42${n.toString(16).padStart(4, '0')}-7a3d-4b1e-9c55-1d0f6a2b9e31`;
export const UUID = { service: id(0), status: id(1), control: id(2), records: id(3) };
export const OP = { time: 1, sync: 2, buzz: 3, alarm: 4, stop: 5 };

export function crc8(b, n = b.length) { let c = 0; for (let i = 0; i < n; i++) { c ^= b[i]; for (let k = 0; k < 8; k++) c = c & 128 ? (c << 1 ^ 7) & 255 : c << 1; } return c; }
const bytes = v => v instanceof DataView ? new Uint8Array(v.buffer, v.byteOffset, v.byteLength) : v;

/** Returns 'end', null (damaged) or a record. */
export function parseRecord(data) {
  const b = bytes(data); if (b.length !== 20) return null; if (b.every(x => x === 255)) return 'end'; if (crc8(b, 19) !== b[19]) return null;
  const v = new DataView(b.buffer, b.byteOffset, 20), t = v.getInt16(12, true);
  return { time: v.getUint32(0, true), seq: v.getUint16(4, true), hr: b[6], hrMin: b[7], hrMax: b[8], rmssd: b[9], resp: b[10] / 4, spo2: b[11], temp: t === -32768 ? null : t / 100, steps: v.getUint16(14, true), motion: b[16], battery: b[17], flags: b[18] };
}
export function encodeRecord(r) {
  const b = new Uint8Array(20), v = new DataView(b.buffer); v.setUint32(0, r.time, true); v.setUint16(4, r.seq & 65535, true);
  b.set([r.hr, r.hrMin, r.hrMax, r.rmssd, Math.round(r.resp * 4), r.spo2], 6); v.setInt16(12, r.temp == null ? -32768 : Math.round(r.temp * 100), true); v.setUint16(14, r.steps, true); b.set([r.motion, r.battery, r.flags], 16); b[19] = crc8(b, 19); return b;
}
export function parseStatus(data) { const b = bytes(data); if (b.length < 20) throw Error('Unexpected status length'); const v = new DataView(b.buffer, b.byteOffset); return { version: b[0], battery: b[1], flags: b[2], hr: b[3], time: v.getUint32(4, true), oldest: v.getUint32(8, true), head: v.getUint32(12, true), alarm: v.getUint32(16, true) }; }
export function command(op, value = 0) { const b = new Uint8Array(5); b[0] = op; new DataView(b.buffer).setUint32(1, value, true); return b; }
export function parseHeartRate(v) { const f = v.getUint8(0); let i = f & 1 ? 3 : 2; if (f & 8) i += 2; const rr = []; if (f & 16) for (; i + 1 < v.byteLength; i += 2) rr.push(v.getUint16(i, true) * 1000 / 1024); return { hr: f & 1 ? v.getUint16(1, true) : v.getUint8(1), rr }; }
