// Small SVG charts with hover details. SPDX-License-Identifier: Apache-2.0
const NS = 'http://www.w3.org/2000/svg';
export const h = (tag, props = {}, ...kids) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (v === true) e.setAttribute(k, ''); else if (v != null && v !== false) e.setAttribute(k, v); e.append(...kids.flat().filter(x => x != null && x !== false)); return e; };
const s = (tag, a = {}, text) => { const e = document.createElementNS(NS, tag); for (const k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; };
const nice = (lo, hi, n = 4) => { const raw = (hi - lo || 1) / n, p = 10 ** Math.floor(Math.log10(raw)), st = [1, 2, 2.5, 5, 10].map(m => m * p).find(v => v >= raw), out = []; for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-6; v += st) out.push(+v.toFixed(6)); return out; };

/** type: 'line' | 'bar'. points: [{ x, y (null = gap), label, color? }]. */
export function chart({ title, points, type = 'line', color = 'var(--c1)', min, max, unit = '', height = 170, xTicks = [], format = v => Math.round(v), names }) {
  const vals = points.filter(p => p.y != null).map(p => p.y), fig = h('figure', { class: 'chart' }, h('figcaption', {}, title));
  if (!vals.length) { fig.append(h('p', { class: 'muted' }, 'No readings for this period.')); return fig; }
  const box = h('div', { class: 'plot' }), tip = h('div', { class: 'tip', role: 'status', hidden: true }); box.append(tip); fig.append(box);
  const table = h('details', {}, h('summary', {}, 'Show as table')); fig.append(table);
  table.addEventListener('toggle', () => { if (table.open && !table.querySelector('table')) table.append(h('div', { class: 'scroll' }, h('table', {}, h('tbody', {}, points.filter(p => p.y != null).map(p => h('tr', {}, h('th', { scope: 'row' }, p.label), h('td', {}, names ? names[p.y] : `${format(p.y)}${unit}`))))))); });
  const draw = () => {
    const W = Math.max(260, box.clientWidth), H = height, L = 46, R = 8, T = 8, B = 22; box.querySelector('svg')?.remove();
    let lo = min ?? Math.min(...vals), hi = max ?? Math.max(...vals); if (min == null) lo -= (hi - lo || 2) * 0.12; if (max == null) hi += (hi - lo || 2) * 0.08;
    const x0 = points[0].x, x1 = points.at(-1).x, bw = (W - L - R) / points.length, X = type === 'bar' ? (p, i) => L + bw * (i + 0.5) : p => L + (W - L - R) * (p.x - x0) / (x1 - x0 || 1), Y = v => H - B - (H - T - B) * (v - lo) / (hi - lo);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': `${title}. ${names ? '' : `Range ${format(Math.min(...vals))} to ${format(Math.max(...vals))}${unit}.`}` });
    for (const v of names ? names.map((_, i) => i) : nice(lo, hi)) { svg.append(s('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v), class: 'grid' }), s('text', { x: L - 6, y: Y(v) + 4, class: 'tick', 'text-anchor': 'end' }, names ? names[v] : format(v))); }
    for (const t of xTicks) { const i = points.findIndex(p => p.x >= t.x); if (i >= 0) svg.append(s('text', { x: X(points[i], i), y: H - 6, class: 'tick', 'text-anchor': 'middle' }, t.label)); }
    if (type === 'bar') points.forEach((p, i) => { if (p.y == null) return; const w = Math.min(24, Math.max(2, bw - 2)), y = Y(p.y), hh = Math.max(1, Y(lo) - y), r = Math.min(4, w / 2, hh), x = X(p, i) - w / 2; svg.append(s('path', { d: `M${x} ${y + hh}V${y + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${y + hh}Z`, fill: p.color || color })); });
    else { let d = '', pen = false, last = null; points.forEach((p, i) => { if (p.y == null) { pen = false; return; } if (names && pen) d += `H${X(p, i).toFixed(1)}V${Y(p.y).toFixed(1)}`; else d += `${pen ? 'L' : 'M'}${X(p, i).toFixed(1)} ${Y(p.y).toFixed(1)}`; pen = true; last = p; }); svg.append(s('path', { d, fill: 'none', stroke: color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' })); if (last && !names && points.length < 60) svg.append(s('circle', { cx: X(last, points.length - 1), cy: Y(last.y), r: 4, fill: color, stroke: 'var(--card)', 'stroke-width': 2 })); }
    const cross = s('line', { y1: T, y2: H - B, class: 'cross', visibility: 'hidden' }); svg.append(cross);
    const show = i => { const p = points[i]; if (!p || p.y == null) return hide(); const x = X(p, i); cross.setAttribute('x1', x); cross.setAttribute('x2', x); cross.setAttribute('visibility', 'visible'); tip.hidden = false; tip.replaceChildren(h('strong', {}, names ? names[p.y] : `${format(p.y)}${unit}`), ` ${p.label}`); tip.style.left = `${Math.min(W - tip.offsetWidth - 4, Math.max(0, x - tip.offsetWidth / 2))}px`; };
    const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
    svg.addEventListener('pointermove', e => { const mx = e.clientX - svg.getBoundingClientRect().left; if (type === 'bar') return show(Math.floor((mx - L) / bw)); let b = -1, bd = 24; points.forEach((p, i) => { if (p.y == null) return; const d = Math.abs(X(p, i) - mx); if (d < bd) { bd = d; b = i; } }); show(b); }); svg.addEventListener('pointerleave', hide); box.prepend(svg);
  };
  new ResizeObserver(draw).observe(box); return fig;
}
