// Web Bluetooth connection to the band. SPDX-License-Identifier: Apache-2.0
import { UUID, OP, command, parseRecord, parseStatus, parseHeartRate } from './protocol.mjs';

export const supported = () => 'bluetooth' in navigator;

/** The band counts from zero after a flat battery. Shift those minutes onto real time;
 *  anything from an earlier boot has no recoverable time and is dropped. */
export function fixTimes(recs, offset) {
  let cut = recs.length; const loose = r => !(r.flags & 4);
  while (cut > 0 && (!loose(recs[cut - 1]) || cut === recs.length || !loose(recs[cut]) || recs[cut - 1].time < recs[cut].time)) cut--;
  return recs.flatMap((r, i) => !loose(r) ? [r] : i >= cut && offset ? [{ ...r, time: Math.round((r.time + offset) / 60) * 60, flags: r.flags | 4 }] : []);
}

export class Band extends EventTarget {
  async connect() {
    this.device = await navigator.bluetooth.requestDevice({ filters: [{ services: [UUID.service] }], optionalServices: ['heart_rate', 'battery_service'] });
    this.device.addEventListener('gattserverdisconnected', () => this.dispatchEvent(new Event('disconnect')));
    const g = await this.device.gatt.connect(), s = await g.getPrimaryService(UUID.service);
    [this.status, this.control, this.records] = await Promise.all([UUID.status, UUID.control, UUID.records].map(u => s.getCharacteristic(u)));
    const hr = await (await g.getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
    this.info = parseStatus(await this.status.readValue()); // triggers pairing
    const now = Math.floor(Date.now() / 1000); this.offset = this.info.flags & 4 ? 0 : now - this.info.time;
    await this.send(OP.time, now);
    hr.addEventListener('characteristicvaluechanged', e => this.dispatchEvent(new CustomEvent('hr', { detail: parseHeartRate(e.target.value) }))); await hr.startNotifications();
    return this.info;
  }
  disconnect() { this.device?.gatt.disconnect(); }
  send(op, v) { return this.control.writeValueWithResponse(command(op, v)); }
  buzz() { return this.send(OP.buzz, 2); }
  alarm(t) { return this.send(OP.alarm, t); }
  /** Downloads everything after `cursor`. Resolves with { recs, cursor }. */
  async sync(cursor, progress = () => {}) {
    const st = parseStatus(await this.status.readValue()), from = cursor > st.head || cursor < st.oldest ? st.oldest : cursor, recs = []; let timer, on;
    try {
      await new Promise((ok, no) => {
        const arm = () => { clearTimeout(timer); timer = setTimeout(() => no(Error('The band stopped responding. Keep it close and sync again.')), 10000); };
        on = e => { arm(); const r = parseRecord(e.target.value); if (r === 'end') ok(); else if (r) { recs.push(r); if (recs.length % 50 === 0) progress(recs.length / Math.max(1, st.head - from)); } };
        this.records.addEventListener('characteristicvaluechanged', on); this.addEventListener('disconnect', () => no(Error('The band disconnected during sync.')), { once: true });
        arm(); this.records.startNotifications().then(() => this.send(OP.sync, from)).catch(no);
      });
    } finally { clearTimeout(timer); this.records.removeEventListener('characteristicvaluechanged', on); }
    return { recs: fixTimes(recs, this.offset), cursor: st.head };
  }
}
