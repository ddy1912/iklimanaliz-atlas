// Yıllık seri grafiği (SVG): hücre aralığı bandı, yıllık değerler, 10 yıllık kayan ortalama, normal, Sen eğimi, A/B dönemleri.
import { niceStep } from '../../v2/js/colors.js';
import { fmt, sgn } from './engine.js';

const INK = '#162e40', MUTED = '#4a5f6d', RED = '#a7311d', GRID = '#d3dcdf', BAND = '#e4ebed', ACOL = '#dbe6ee', BCOL = '#f2e2da';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function drawChart(host, readout, m) {
  const { r, unit, dec, name } = m, W = Math.max(280, host.clientWidth || 600), H = W < 480 ? 230 : 280;
  const M = { l: 48, r: 12, t: 12, b: 26 }, pw = W - M.l - M.r, ph = H - M.t - M.b;
  const { years, series, run, band } = r, from = r.from, to = r.to, cur = m.cur;
  const idx = []; years.forEach((y, i) => { if (y >= from && y <= to) idx.push(i); });
  const nSlot = idx.length + (cur ? 1.6 : 0), xs = y => M.l + (y - from + .5) / nSlot * pw;
  let lo = Infinity, hi = -Infinity; const take = v => { if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
  for (const i of idx) take(series[i]);
  take(r.normal);
  if (r.trend) { take(r.trend.intercept + r.trend.slope * from); take(r.trend.intercept + r.trend.slope * to); }
  if (cur) { take(cur.value); take(cur.normal); }
  if (!(hi > lo)) { lo -= 1; hi = lo + 2; }
  const step = niceStep((hi - lo) / 4);
  let y0 = Math.floor((lo - (hi - lo) * .03) / step) * step, y1 = Math.ceil((hi + (hi - lo) * .03) / step) * step;
  if (lo >= 0 && y0 < 0) y0 = 0;
  const ys = v => M.t + (1 - (v - y0) / (y1 - y0)) * ph, tdec = step >= 1 ? 0 : step >= .1 ? 1 : 2;
  const slot = pw / nSlot;
  let s = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(m.aria)}" focusable="false">`;
  // karşılaştırma dönemleri
  const band2 = (rg, col, tag) => { const a = Math.max(rg[0], from), b = Math.min(rg[1], to); if (a > b) return ''; const x0 = xs(a) - slot / 2, x1 = xs(b) + slot / 2; return `<rect x="${x0}" y="${M.t}" width="${x1 - x0}" height="${ph}" fill="${col}"/><text x="${x0 + 4}" y="${M.t + 11}" class="ct b">${tag}</text>`; };
  if (m.A) s += band2(m.A, ACOL, 'A') + band2(m.B, BCOL, 'B');
  for (let v = y0; v <= y1 + 1e-9; v += step) { const y = ys(v); s += `<line x1="${M.l}" x2="${W - M.r}" y1="${y}" y2="${y}" stroke="${GRID}"/><text x="${M.l - 6}" y="${y + 4}" text-anchor="end" class="ct">${fmt(+v.toFixed(6), tdec)}</text>`; }
  const every = (to - from) > 45 ? 10 : (to - from) > 20 ? 5 : 2, every2 = W < 420 ? every * 2 : every;
  for (let yr = Math.ceil(from / every2) * every2; yr <= to; yr += every2) s += `<line x1="${xs(yr)}" x2="${xs(yr)}" y1="${M.t + ph}" y2="${M.t + ph + 4}" stroke="${MUTED}"/><text x="${xs(yr)}" y="${H - 7}" text-anchor="middle" class="ct">${yr}</text>`;
  // hücre aralığı bandı
  const up = [], dn = [];
  for (const i of idx) if (Number.isFinite(band.hi[i])) { up.push(`${xs(years[i]).toFixed(1)},${ys(band.hi[i]).toFixed(1)}`); dn.unshift(`${xs(years[i]).toFixed(1)},${ys(band.lo[i]).toFixed(1)}`); }
  if (up.length > 1) s += `<clipPath id="cp${m.uid}"><rect x="${M.l}" y="${M.t}" width="${pw}" height="${ph}"/></clipPath><polygon clip-path="url(#cp${m.uid})" points="${up.join(' ')} ${dn.join(' ')}" fill="${BAND}" opacity=".9"/>`;
  // normal
  if (Number.isFinite(r.normal)) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${ys(r.normal)}" y2="${ys(r.normal)}" stroke="${MUTED}" stroke-width="1.2" stroke-dasharray="5 4"/>`;
  // yıllık çizgi + noktalar
  const pts = idx.filter(i => Number.isFinite(series[i])).map(i => `${xs(years[i]).toFixed(1)},${ys(series[i]).toFixed(1)}`);
  s += `<polyline points="${pts.join(' ')}" fill="none" stroke="${MUTED}" stroke-width="1" stroke-linejoin="round"/>`;
  if (idx.length <= 80) for (const i of idx) if (Number.isFinite(series[i])) s += `<circle cx="${xs(years[i]).toFixed(1)}" cy="${ys(series[i]).toFixed(1)}" r="${idx.length > 50 ? 1.7 : 2.3}" fill="${INK}"/>`;
  const rp = idx.filter(i => Number.isFinite(run[i])).map(i => `${xs(years[i]).toFixed(1)},${ys(run[i]).toFixed(1)}`);
  if (rp.length > 1) s += `<polyline points="${rp.join(' ')}" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (r.trend) s += `<line x1="${xs(from)}" x2="${xs(to)}" y1="${ys(r.trend.intercept + r.trend.slope * from)}" y2="${ys(r.trend.intercept + r.trend.slope * to)}" stroke="${RED}" stroke-width="2" stroke-dasharray="${r.trend.p < 0.10 ? '0' : '2 4'}"/>`;
  if (cur) { const x = M.l + (idx.length + .8) / nSlot * pw; s += `<circle cx="${x}" cy="${ys(cur.value)}" r="5" fill="#fff" stroke="${RED}" stroke-width="2"/><text x="${x}" y="${H - 7}" text-anchor="middle" class="ct">${cur.year}</text>`; if (Number.isFinite(cur.normal)) s += `<line x1="${x - 8}" x2="${x + 8}" y1="${ys(cur.normal)}" y2="${ys(cur.normal)}" stroke="${MUTED}" stroke-width="2"/>`; }
  s += `<line class="cur" x1="0" x2="0" y1="${M.t}" y2="${M.t + ph}" stroke="${RED}" stroke-width="1" visibility="hidden"/><circle class="curdot" r="4.5" fill="${RED}" visibility="hidden"/></svg>`;
  host.innerHTML = s;
  host.setAttribute('tabindex', '0');
  const svg = host.firstElementChild, line = svg.querySelector('.cur'), dot = svg.querySelector('.curdot'), valid = idx.filter(i => Number.isFinite(series[i]));
  let at = -1;
  const showAt = k => {
    if (!valid.length) return; at = Math.max(0, Math.min(valid.length - 1, k)); const i = valid[at], x = xs(years[i]);
    line.setAttribute('x1', x); line.setAttribute('x2', x); line.setAttribute('visibility', 'visible'); dot.setAttribute('cx', x); dot.setAttribute('cy', ys(series[i])); dot.setAttribute('visibility', 'visible');
    const d = series[i] - r.normal, u = unit ? ' ' + unit : '';
    readout.textContent = `${years[i]}: ${fmt(series[i], dec)}${u}` + (Number.isFinite(d) ? `, normale göre ${sgn(d, dec)}${u}` : '') + (Number.isFinite(band.lo[i]) ? `; hücre aralığı ${fmt(band.lo[i], dec)} ile ${fmt(band.hi[i], dec)}${u}` : '');
  };
  svg.addEventListener('pointermove', e => { const rc = svg.getBoundingClientRect(), x = (e.clientX - rc.left) * (W / rc.width), yr = Math.round((x - M.l) / pw * nSlot + from - .5); let b = 0, bd = 1e9; valid.forEach((i, k) => { const d = Math.abs(years[i] - yr); if (d < bd) { bd = d; b = k; } }); showAt(b); });
  svg.addEventListener('pointerleave', () => { if (document.activeElement !== host) { line.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); readout.textContent = m.hint; } });
  host.onkeydown = e => { const k = { ArrowLeft: at < 0 ? valid.length - 1 : at - 1, ArrowRight: at + 1, Home: 0, End: valid.length - 1 }[e.key]; if (k !== undefined) { e.preventDefault(); showAt(k); } };
  host.onfocus = () => { if (at < 0) showAt(valid.length - 1); };
  readout.textContent = m.hint;
}
export function legendHTML(hasCur) {
  return `<ul class="lgd"><li><i class="l-dot"></i>Yıllık alan ortalaması</li><li><i class="l-run"></i>10 yıllık kayan ortalama</li><li><i class="l-sen"></i>Sen eğimi (düz çizgi: p < 0,10; noktalı: anlamlı değil)</li><li><i class="l-nrm"></i>1991–2020 normali</li><li><i class="l-band"></i>Hücreler arası aralık (taşan kısım kesilir)</li>${hasCur ? '<li><i class="l-cur"></i>Güncel yıl, kesin değil</li>' : ''}</ul>`;
}
