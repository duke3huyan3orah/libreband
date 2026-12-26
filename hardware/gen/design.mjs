// LibreBand rev A: single source of truth for parts, pins, nets and placement.
// Units are mm. Board origin is top-left, y points down (KiCad convention).
// Pin tables come from manufacturer documents; see hardware/SOURCES.md.

export const BOARD = { w: 34, h: 21, r: 2.5, antennaKeepout: { x0: 0, y0: 0, x1: 3.75, y1: 21 } };
export const RULES = { clearance: 0.12, track: 0.15, power: 0.25, via: 0.45, drill: 0.2, edge: 0.3 };

const r = (n, x, y, w, h) => ({ n: String(n), x, y, w, h });

// ---------- footprints (top view, local coords) ----------
const two = (dx, w, h) => [r(1, -dx, 0, w, h), r(2, dx, 0, w, h)];

function mdbt50q() {
  const out = [], put = (n, x, y, vertical) =>
    out.push(r(n, x - 5.25, 7.75 - y, vertical ? 0.4 : 0.6, vertical ? 0.6 : 0.4));
  [[1, 11.5], [2, 10.4], [3, 9.6], [4, 8], [6, 7.2], [8, 6.4], [10, 5.6], [12, 4.8], [14, 4]].forEach(([n, y]) => put(n, 0.6, y));
  [[5, 7.6], [7, 6.8], [9, 6], [11, 5.2], [13, 4.4]].forEach(([n, y]) => put(n, 1.5, y));
  [15, 16, 17, 18, 20, 22, 24, 26, 28, 30, 31, 32, 33].forEach((n, i) => put(n, 0.45 + 0.8 * i, 0.6, true));
  [19, 21, 23, 25, 27, 29].forEach((n, i) => put(n, 3.25 + 0.8 * i, 1.5, true));
  [[55, 11.5], [53, 10.4], [51, 9.6], [48, 8], [46, 7.2], [44, 6.4], [41, 4.8], [39, 4], [37, 3.2], [35, 2.4], [34, 1.6]].forEach(([n, y]) => put(n, 9.9, y));
  [[54, 10.8], [52, 10], [50, 9.2], [49, 8.4], [47, 7.6], [45, 6.8], [43, 6], [42, 5.2], [40, 4.4], [38, 3.6], [36, 2.8]].forEach(([n, y]) => put(n, 9, y));
  [56, 57, 58, 59, 60, 61].forEach((n, i) => put(n, 3.25 + 0.8 * i, 7.2, true));
  return out;
}

function bmi270() {
  const out = [];
  [1, 2, 3, 4].forEach((n, i) => out.push(r(n, -1.1625, -0.75 + 0.5 * i, 0.475, 0.25)));
  [5, 6, 7].forEach((n, i) => out.push(r(n, -0.5 + 0.5 * i, 0.9125, 0.25, 0.475)));
  [8, 9, 10, 11].forEach((n, i) => out.push(r(n, 1.1625, 0.75 - 0.5 * i, 0.475, 0.25)));
  [12, 13, 14].forEach((n, i) => out.push(r(n, 0.5 - 0.5 * i, -0.9125, 0.25, 0.475)));
  return out;
}

function maxm86161() { // Maxim land pattern 90-100106
  const out = [];
  for (let i = 0; i < 7; i++) out.push(r(i + 1, -0.95, -1.8 + 0.6 * i, 0.66, 0.4));
  for (let i = 0; i < 7; i++) out.push(r(i + 8, 0.95, 1.8 - 0.6 * i, 0.66, 0.4));
  return out;
}

const sot = (pins) => pins.map(([n, x, y]) => r(n, x, y, 1.325, 0.6));
const usbc = () => [
  ...[['A1', -3.25, 0.6], ['A4', -2.45, 0.6], ['B8', -1.75, 0.3], ['A5', -1.25, 0.3], ['B7', -0.75, 0.3], ['A6', -0.25, 0.3],
    ['A7', 0.25, 0.3], ['B6', 0.75, 0.3], ['A8', 1.25, 0.3], ['B5', 1.75, 0.3], ['A9', 2.45, 0.6], ['A12', 3.25, 0.6]]
    .map(([n, x, w]) => r(n, x, -4.045, w, 1.45)),
  ...[[-4.32, -3.13, 2.1, 1.7], [4.32, -3.13, 2.1, 1.7], [-4.32, 1.05, 1.6, 1.2], [4.32, 1.05, 1.6, 1.2]]
    .map(([x, y, h, dh]) => ({ ...r('SH', x, y, 1, h), drill: [0.6, dh] })),
  { n: '', x: -2.89, y: -2.6, w: 0.65, h: 0.65, npth: 0.65 }, { n: '', x: 2.89, y: -2.6, w: 0.65, h: 0.65, npth: 0.65 },
];

export const FP = {
  MDBT50Q: { pads: mdbt50q(), body: [10.5, 15.5], h: 2.05 },
  BMI270: { pads: bmi270(), body: [3, 2.5], h: 0.83 },
  OLGA14: { pads: maxm86161(), body: [2.9, 4.3], h: 1.5 },
  WSON6: { pads: [1, 2, 3].map((n, i) => r(n, -0.975, -0.65 + 0.65 * i, 0.45, 0.3)).concat([4, 5, 6].map((n, i) => r(n, 0.975, 0.65 - 0.65 * i, 0.45, 0.3))), body: [2, 2], h: 0.8 },
  SOT23_5: { pads: sot([[1, -1.1375, -0.95], [2, -1.1375, 0], [3, -1.1375, 0.95], [4, 1.1375, 0.95], [5, 1.1375, -0.95]]), body: [1.6, 2.9], h: 1.45 },
  SOT23_6: { pads: sot([[1, -1.1375, -0.95], [2, -1.1375, 0], [3, -1.1375, 0.95], [4, 1.1375, 0.95], [5, 1.1375, 0], [6, 1.1375, -0.95]]), body: [1.6, 2.9], h: 1.45 },
  SOT23: { pads: [r(1, -0.9375, -0.95, 1.475, 0.6), r(2, -0.9375, 0.95, 1.475, 0.6), r(3, 0.9375, 0, 1.475, 0.6)], body: [1.3, 2.9], h: 1.1 },
  SOD323: { pads: two(1.05, 0.6, 0.45), body: [1.7, 1.25], h: 1.1 },
  R0402: { pads: two(0.51, 0.54, 0.64), body: [1, 0.5], h: 0.4 },
  C0402: { pads: two(0.48, 0.56, 0.62), body: [1, 0.5], h: 0.55 },
  C0603: { pads: two(0.775, 0.8, 0.95), body: [1.6, 0.8], h: 0.9 },
  L0603: { pads: two(0.775, 0.8, 0.95), body: [1.6, 0.8], h: 0.9 },
  USBC: { pads: usbc(), body: [8.94, 7.3], h: 3.26 },
  PAD_WIRE: { pads: [r(1, 0, 0, 1.6, 2)], body: [1.6, 2], h: 0, bare: true },
  PAD_TEST: { pads: [r(1, 0, 0, 1.2, 1.2)], body: [1.2, 1.2], h: 0, bare: true },
};

// ---------- parts ----------
const U1 = {
  1: ['GND', 'GND'], 2: ['GND', 'GND'], 15: ['GND', 'GND'], 33: ['GND', 'GND'], 55: ['GND', 'GND'],
  28: ['VDD', 'VDD'], 30: ['VDDH', 'VBAT'], 31: ['DCCH', 'DCCH'], 32: ['VBUS', 'VBUS'],
  34: ['D-', 'MOD_DM'], 35: ['D+', 'MOD_DP'], 40: ['P0.18/RESET', 'RESET'], 51: ['SWDIO', 'SWDIO'], 53: ['SWDCLK', 'SWCLK'],
  48: ['P0.24', 'SDA'], 49: ['P0.25', 'SCL'], 44: ['P0.20', 'IMU_INT'], 41: ['P0.17', 'PPG_INT'], 39: ['P0.15', 'MOTOR'], 37: ['P0.13', 'CHG_N'],
  3: ['P1.10'], 4: ['P1.11'], 5: ['P1.12'], 6: ['P1.13'], 7: ['P1.14'], 8: ['P1.15'], 9: ['P0.03'], 10: ['P0.29'], 11: ['P0.02'], 12: ['P0.31'],
  13: ['P0.28'], 14: ['P0.30'], 16: ['P0.27'], 17: ['P0.00'], 18: ['P0.01'], 19: ['P0.26'], 20: ['P0.04'], 21: ['P0.05'], 22: ['P0.06'], 23: ['P0.07'],
  24: ['P0.08'], 25: ['P1.08'], 26: ['P1.09'], 27: ['P0.11'], 29: ['P0.12'], 36: ['P0.14'], 38: ['P0.16'], 42: ['P0.19'], 43: ['P0.21'], 45: ['P0.23'],
  46: ['P0.22'], 47: ['P1.00'], 50: ['P1.02'], 52: ['P0.09'], 54: ['P0.10'], 56: ['P1.04'], 57: ['P1.06'], 58: ['P1.07'], 59: ['P1.05'], 60: ['P1.03'], 61: ['P1.01'],
};
const pas = (a, b) => ({ 1: ['~', a], 2: ['~', b] });

export const PARTS = [
  { ref: 'U1', fp: 'MDBT50Q', val: 'MDBT50Q-1MV2', mfr: 'Raytac', at: [7.75, 15.25, 90], pins: U1, desc: 'nRF52840 Bluetooth LE module with antenna', block: 'Radio and processor' },
  { ref: 'L1', fp: 'L0603', val: '10uH', mfr: 'TDK', mpn: 'MLZ1608M100WT000', at: [17.7, 11.3, 90], pins: pas('VDD', 'DCCH'), desc: 'REG0 DC/DC inductor, must be rated 80 mA or more', block: 'Radio and processor' },
  { ref: 'C1', fp: 'C0603', val: '10uF 10V X5R', at: [17.7, 16.9, 0], pins: pas('VBAT', 'GND'), desc: 'VDDH bypass', block: 'Radio and processor' },
  { ref: 'C2', fp: 'C0603', val: '10uF 10V X5R', at: [17.7, 15.3, 0], pins: pas('VDD', 'GND'), desc: 'VDD bypass', block: 'Radio and processor' },
  { ref: 'U2', fp: 'SOT23_5', val: 'MCP73832T-2ACI/OT', mfr: 'Microchip', at: [21.6, 18.7, 180], pins: { 1: ['STAT', 'CHG_N'], 2: ['VSS', 'GND'], 3: ['VBAT', 'VBAT'], 4: ['VDD', 'VBUS'], 5: ['PROG', 'PROG'] }, desc: 'Li-ion charger, 4.20 V, 100 mA set by R7', block: 'USB and charging' },
  { ref: 'C3', fp: 'C0603', val: '4.7uF 10V X5R', at: [17.7, 18.5, 180], pins: pas('VBUS', 'GND'), desc: 'Charger input', block: 'USB and charging' },
  { ref: 'C4', fp: 'C0603', val: '4.7uF 10V X5R', at: [24.95, 20, 0], pins: pas('VBAT', 'GND'), desc: 'Charger output', block: 'USB and charging' },
  { ref: 'R7', fp: 'R0402', val: '10k', at: [18, 19.9, 180], pins: pas('PROG', 'GND'), desc: 'Charge current 100 mA (1000 V / R)', block: 'USB and charging' },
  { ref: 'J1', fp: 'USBC', val: 'TYPE-C-31-M-12', mfr: 'Korean Hroparts', at: [30.35, 14.6, 90], pins: { A1: ['GND', 'GND'], A4: ['VBUS', 'VBUS'], A5: ['CC1', 'CC1'], A6: ['D+', 'USB_DP'], A7: ['D-', 'USB_DM'], A8: ['SBU1'], A9: ['VBUS', 'VBUS'], A12: ['GND', 'GND'], B5: ['CC2', 'CC2'], B6: ['D+', 'USB_DP'], B7: ['D-', 'USB_DM'], B8: ['SBU2'], SH: ['SHIELD', 'GND'] }, desc: 'USB-C receptacle, 16 pin', block: 'USB and charging' },
  { ref: 'U6', fp: 'SOT23_6', val: 'USBLC6-2SC6', mfr: 'STMicroelectronics', at: [22.4, 14, 0], pins: { 1: ['IO1', 'USB_DP'], 2: ['GND', 'GND'], 3: ['IO2', 'USB_DM'], 4: ['IO2', 'USB_DM'], 5: ['VBUS', 'VBUS'], 6: ['IO1', 'USB_DP'] }, desc: 'USB ESD protection', block: 'USB and charging' },
  { ref: 'R1', fp: 'R0402', val: '5.1k', at: [23.4, 16.6, 0], pins: pas('GND', 'CC1'), desc: 'USB-C sink pulldown', block: 'USB and charging' },
  { ref: 'R2', fp: 'R0402', val: '5.1k', at: [23.4, 11.3, 0], pins: pas('GND', 'CC2'), desc: 'USB-C sink pulldown', block: 'USB and charging' },
  { ref: 'R3', fp: 'R0402', val: '27', at: [18.2, 9.2, 0], pins: pas('MOD_DP', 'USB_DP'), desc: 'USB series', block: 'USB and charging' },
  { ref: 'R4', fp: 'R0402', val: '27', at: [18.2, 8.1, 0], pins: pas('MOD_DM', 'USB_DM'), desc: 'USB series', block: 'USB and charging' },
  { ref: 'U3', fp: 'BMI270', val: 'BMI270', mfr: 'Bosch Sensortec', at: [13.2, 5.6, 0], pins: { 1: ['SDO', 'GND'], 2: ['ASDx'], 3: ['ASCx'], 4: ['INT1', 'IMU_INT'], 5: ['VDDIO', 'VDD'], 6: ['GNDIO', 'GND'], 7: ['GND', 'GND'], 8: ['VDD', 'VDD'], 9: ['INT2'], 10: ['OCSB'], 11: ['OSDO'], 12: ['CSB', 'VDD'], 13: ['SCx', 'SCL'], 14: ['SDx', 'SDA'] }, desc: '6-axis accelerometer and gyroscope, I2C 0x68', block: 'Sensors' },
  { ref: 'C5', fp: 'C0402', val: '100nF 16V X7R', at: [11.6, 8, 180], pins: pas('VDD', 'GND'), desc: 'BMI270 VDDIO bypass', block: 'Sensors' },
  { ref: 'C6', fp: 'C0402', val: '100nF 16V X7R', at: [16, 6.6, 0], pins: pas('VDD', 'GND'), desc: 'BMI270 VDD bypass', block: 'Sensors' },
  { ref: 'U4', fp: 'OLGA14', side: 'B', val: 'MAXM86161EFD+T', mfr: 'Analog Devices', at: [18, 10.5, 0], pins: { 1: ['SDA', 'SDA'], 2: ['SCL', 'SCL'], 3: ['LDO_EN', 'PPG_EN'], 4: ['VLDO', 'VLDO'], 5: ['VLED', 'VBAT'], 6: ['NC'], 7: ['NC'], 8: ['NC'], 9: ['PGND', 'GND'], 10: ['GND_DIG', 'GND'], 11: ['GND_ANA', 'GND'], 12: ['VREF', 'VREF'], 13: ['GPIO'], 14: ['INTB', 'PPG_INT'] }, desc: 'Green, red and IR optical sensor, I2C 0x62', block: 'Sensors' },
  { ref: 'C8', fp: 'C0603', side: 'B', val: '10uF 10V X5R', at: [21.6, 12.6, 0], pins: pas('GND', 'VBAT'), desc: 'VLED bypass', block: 'Sensors' },
  { ref: 'C9', fp: 'C0402', side: 'B', val: '1uF 10V X5R', at: [14.6, 9.9, 0], pins: pas('VREF', 'GND'), desc: 'VREF bypass', block: 'Sensors' },
  { ref: 'C10', fp: 'C0402', side: 'B', val: '1uF 10V X5R', at: [21.6, 10.8, 0], pins: pas('GND', 'VLDO'), desc: 'VLDO bypass', block: 'Sensors' },
  { ref: 'R8', fp: 'R0402', side: 'B', val: '10k', at: [21.6, 9.6, 0], pins: pas('VBAT', 'PPG_EN'), desc: 'Enables the sensor internal LDO', block: 'Sensors' },
  { ref: 'U5', fp: 'WSON6', side: 'B', val: 'TMP117AIDRVR', mfr: 'Texas Instruments', at: [18, 4.3, 0], pins: { 1: ['SCL', 'SCL'], 2: ['GND', 'GND'], 3: ['ALERT'], 4: ['ADD0', 'GND'], 5: ['V+', 'VDD'], 6: ['SDA', 'SDA'] }, desc: 'Skin temperature, +/-0.1 C, I2C 0x48', block: 'Sensors' },
  { ref: 'C7', fp: 'C0402', side: 'B', val: '100nF 16V X7R', at: [14.8, 4.3, 90], pins: pas('VDD', 'GND'), desc: 'TMP117 bypass', block: 'Sensors' },
  { ref: 'R5', fp: 'R0402', val: '4.7k', at: [8.6, 5, 90], pins: pas('VDD', 'SDA'), desc: 'I2C pull-up', block: 'Sensors' },
  { ref: 'R6', fp: 'R0402', val: '4.7k', at: [9.8, 5, 90], pins: pas('VDD', 'SCL'), desc: 'I2C pull-up', block: 'Sensors' },
  { ref: 'Q1', fp: 'SOT23', val: 'DMG2302UK-7', mfr: 'Diodes Inc.', at: [23.2, 4.6, 0], pins: { 1: ['G', 'MOTOR'], 2: ['S', 'GND'], 3: ['D', 'MOTOR_N'] }, desc: 'Vibration motor switch', block: 'Haptics and wiring pads' },
  { ref: 'R9', fp: 'R0402', val: '100k', at: [20.2, 5.6, 90], pins: pas('GND', 'MOTOR'), desc: 'Keeps the motor off at reset', block: 'Haptics and wiring pads' },
  { ref: 'D1', fp: 'SOD323', val: 'BAT54WS', mfr: 'Various', at: [27, 4.6, 270], pins: { 1: ['K', 'VBAT'], 2: ['A', 'MOTOR_N'] }, desc: 'Motor flyback clamp', block: 'Haptics and wiring pads' },
  { ref: 'MP', fp: 'PAD_WIRE', val: 'MOTOR+', at: [29.6, 2.2, 0], pins: { 1: ['P', 'VBAT'] }, desc: 'Solder pad', block: 'Haptics and wiring pads' },
  { ref: 'MN', fp: 'PAD_WIRE', val: 'MOTOR-', at: [32, 3.2, 0], pins: { 1: ['P', 'MOTOR_N'] }, desc: 'Solder pad', block: 'Haptics and wiring pads' },
  { ref: 'BP', fp: 'PAD_WIRE', val: 'BATT+', at: [29.6, 6.9, 0], pins: { 1: ['P', 'VBAT'] }, desc: 'Solder pad', block: 'Haptics and wiring pads' },
  { ref: 'BN', fp: 'PAD_WIRE', val: 'BATT-', at: [32.4, 6.9, 0], pins: { 1: ['P', 'GND'] }, desc: 'Solder pad', block: 'Haptics and wiring pads' },
  { ref: 'TP1', fp: 'PAD_TEST', val: 'SWDIO', at: [6.4, 1.6, 0], pins: { 1: ['P', 'SWDIO'] }, desc: 'Programming pad', block: 'Haptics and wiring pads' },
  { ref: 'TP2', fp: 'PAD_TEST', val: 'SWCLK', at: [8.6, 1.6, 0], pins: { 1: ['P', 'SWCLK'] }, desc: 'Programming pad', block: 'Haptics and wiring pads' },
  { ref: 'TP3', fp: 'PAD_TEST', val: 'RESET', at: [10.8, 1.6, 0], pins: { 1: ['P', 'RESET'] }, desc: 'Programming pad', block: 'Haptics and wiring pads' },
  { ref: 'TP4', fp: 'PAD_TEST', val: 'VDD', at: [13, 1.6, 0], pins: { 1: ['P', 'VDD'] }, desc: 'Programming reference', block: 'Haptics and wiring pads' },
  { ref: 'TP5', fp: 'PAD_TEST', val: 'GND', at: [15.2, 1.6, 0], pins: { 1: ['P', 'GND'] }, desc: 'Programming ground', block: 'Haptics and wiring pads' },
];

export const PLANES = { GND: 'In1.Cu', VDD: 'In2.Cu' };
export const POWER = new Set(['VBAT', 'VBUS', 'MOTOR_N']);

// Absolute pads. Bottom parts are mirrored in x, as seen through the board.
export function placedPads() {
  const out = [];
  for (const p of PARTS) {
    const [cx, cy, deg] = p.at, a = deg * Math.PI / 180, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
    for (const pad of FP[p.fp].pads) {
      const lx = p.side === 'B' ? -pad.x : pad.x, ly = pad.y, swap = deg % 180 !== 0;
      out.push({ part: p, pad, lx, ly, n: pad.n, x: cx + lx * c + ly * s, y: cy - lx * s + ly * c,
        w: swap ? pad.h : pad.w, h: swap ? pad.w : pad.h, layer: pad.drill || pad.npth ? '*' : p.side === 'B' ? 'B' : 'F',
        net: pad.n ? p.pins[pad.n]?.[1] || null : null });
    }
  }
  return out;
}
