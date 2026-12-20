// Yıllık seri grafiği (SVG): normalden sapma çubukları, 10 yıllık kayan ortalama, Sen eğim çizgileri.
import { niceStep } from './colors.js';

const INK = '#162e40', WARM = '#d6604d', COLD = '#4393c3';
const fmt = (v, d) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

export function createChart(host, { height = 220, compact = false, onHover = () => {}, onPick = () => {} } = {}) {
  host.classList.add('chart-host');
  host.tabIndex = 0;
  let model = null, W = 0, hoverYear = null, cursor = null;
  const M = compact ? { l: 44, r: 10, t: 10, b: 22 } : { l: 46, r: 10, t: 12, b: 22 };

  function draw() {
    if (!model || !W) return;
    const { years, values, normal, run, trends, dir, dec, sel } = model;
    const n = years.length, pw = W - M.l - M.r, ph = height - M.t - M.b;
    const xs = y => M.l + (y - years[0] + .5) / n * pw;
    let lo = Infinity, hi = -Infinity;
    const take = v => { if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
    for (const v of values) take(v);
    take(normal);
    if (!model.zeroFloor) for (const t of trends) { take(t.intercept + t.slope * t.from); take(t.intercept + t.slope * t.to); }
    if (!(hi > lo)) { lo = (Number.isFinite(lo) ? lo : 0) - 1; hi = lo + 2; }
    const step = niceStep((hi - lo) / 4);
    let y0 = Math.floor((lo - (hi - lo) * .04) / step) * step, y1 = Math.ceil((hi + (hi - lo) * .04) / step) * step;
    if (model.zeroFloor && y0 < 0 && lo >= 0) y0 = 0;
    const ys = v => M.t + (1 - (v - y0) / (y1 - y0)) * ph;
    const tdec = step >= 1 ? 0 : step >= .1 ? 1 : 2;
    let s = `<svg viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" role="img" aria-label="${(model.aria || '').replace(/"/g, '&quot;')}" focusable="false">`;
    // normal dönemi
    const nx0 = xs(1991) - pw / n / 2, nx1 = xs(2020) + pw / n / 2;
    s += `<rect x="${nx0}" y="${M.t}" width="${nx1 - nx0}" height="${ph}" fill="#eef2f1"/>`;
    for (let v = y0; v <= y1 + 1e-9; v += step) { const y = ys(v); s += `<line x1="${M.l}" x2="${W - M.r}" y1="${y}" y2="${y}" stroke="#d3dcdf" stroke-width="1"/><text x="${M.l - 6}" y="${y + 4}" text-anchor="end" class="ct">${fmt(+v.toFixed(6), tdec)}</text>`; }
    const every = W < 420 ? 20 : 10;
    for (let yr = Math.ceil(years[0] / every) * every; yr <= years[n - 1]; yr += every) s += `<text x="${xs(yr)}" y="${height - 6}" text-anchor="middle" class="ct">${yr}</text><line x1="${xs(yr)}" x2="${xs(yr)}" y1="${M.t + ph}" y2="${M.t + ph + 4}" stroke="#4a5f6d"/>`;
    // çubuklar
    const base = Number.isFinite(normal) ? normal : y0, bw = Math.max(1.3, pw / n * .64);
    for (let i = 0; i < n; i++) {
      const v = values[i]; if (!Number.isFinite(v)) continue;
      const up = (v - base) * dir >= 0, ya = ys(v), yb = ys(base);
      s += `<rect x="${xs(years[i]) - bw / 2}" y="${Math.min(ya, yb)}" width="${bw}" height="${Math.max(.8, Math.abs(ya - yb))}" fill="${up ? WARM : COLD}" fill-opacity=".8"/>`;
    }
    if (Number.isFinite(normal)) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${ys(normal)}" y2="${ys(normal)}" stroke="${INK}" stroke-width="1"/>`;
    // kayan ortalama
    let d = ''; run.forEach((v, i) => { if (Number.isFinite(v)) d += (d ? 'L' : 'M') + xs(years[i]).toFixed(1) + ' ' + ys(v).toFixed(1); });
    if (d) s += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    // eğimler (çizim alanına kırpılır)
    s += `<clipPath id="cp"><rect x="${M.l}" y="${M.t}" width="${pw}" height="${ph}"/></clipPath><g clip-path="url(#cp)">`;
    for (const t of trends) {
      const a = t.intercept + t.slope * t.from, b = t.intercept + t.slope * t.to;
      s += `<line x1="${xs(t.from)}" x2="${xs(t.to)}" y1="${ys(a)}" y2="${ys(b)}" stroke="#fff" stroke-width="4.2" stroke-linecap="round"/><line x1="${xs(t.from)}" x2="${xs(t.to)}" y1="${ys(a)}" y2="${ys(b)}" stroke="${INK}" stroke-width="1.5" stroke-dasharray="${t.dash}" stroke-linecap="butt"/>`;
    }
    s += '</g>';
    // seçili yıl / imleç
    const mark = (yr, cls) => { const i = yr - years[0]; if (i < 0 || i >= n) return ''; const v = values[i]; let o = `<line x1="${xs(yr)}" x2="${xs(yr)}" y1="${M.t}" y2="${M.t + ph}" stroke="${cls === 'sel' ? '#a7311d' : INK}" stroke-width="1" ${cls === 'sel' ? '' : 'stroke-dasharray="2 3"'}/>`; if (Number.isFinite(v)) o += `<circle cx="${xs(yr)}" cy="${ys(v)}" r="3.6" fill="#fff" stroke="${cls === 'sel' ? '#a7311d' : INK}" stroke-width="1.8"/>`; return o; };
    if (sel != null) s += mark(sel, 'sel');
    const cur = hoverYear ?? cursor; if (cur != null && cur !== sel) s += mark(cur, 'hov');
    s += `<rect class="hit" x="${M.l}" y="${M.t}" width="${pw}" height="${ph}" fill="transparent"/></svg>`;
    host.innerHTML = s;
    const hit = host.querySelector('.hit'), svg = host.querySelector('svg');
    const yearAt = ev => { const r = svg.getBoundingClientRect(); const x = (ev.clientX - r.left) * (W / r.width); return Math.max(years[0], Math.min(years[n - 1], Math.round(years[0] + (x - M.l) / pw * n - .5))); };
    hit.addEventListener('pointermove', ev => { hoverYear = yearAt(ev); onHover(hoverYear); draw2(); });
    hit.addEventListener('pointerleave', () => { hoverYear = null; onHover(null); draw2(); });
    hit.addEventListener('click', ev => onPick(yearAt(ev)));
  }
  let pending = 0;
  const draw2 = () => { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; draw(); }); };
  host.addEventListener('keydown', e => {
    if (!model) return;
    const a = model.years[0], b = model.years[model.years.length - 1];
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault(); let c = cursor ?? model.sel ?? b;
      c = e.key === 'Home' ? a : e.key === 'End' ? b : Math.max(a, Math.min(b, c + (e.key === 'ArrowRight' ? 1 : -1)));
      cursor = c; onHover(c); draw();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor != null) { e.preventDefault(); onPick(cursor); }
  });
  host.addEventListener('blur', () => { cursor = null; onHover(null); draw(); });
  const ro = new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w && w !== W) { W = w; draw(); } }); ro.observe(host);
  return { update(m) { model = m; W = Math.round(host.clientWidth) || W; draw(); } };
}
