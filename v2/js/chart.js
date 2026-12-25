// Yıllık seri grafiği (SVG): normalden sapma çubukları, 10 yıllık kayan ortalama, Sen eğim çizgileri.
import { niceStep } from './colors.js?v=5';

const INK = '#162e40', WARM0 = '#d6604d', COLD0 = '#4393c3', PART = '#9a4a1a', EGIM = '#a7311d';
const WARM = WARM0, COLD = COLD0; // aylık (termal) grafik bunları kullanır
let kimlik = 0; // SVG kimlikleri belge genelinde tekildir: aynı ad iki grafikte olursa url(#…) ilkine bağlanır
const fmt = (v, d) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

export function createChart(host, { height = 220, compact = false, onHover = () => {}, onPick = () => {} } = {}) {
  host.classList.add('chart-host');
  host.tabIndex = 0;
  const uid = 'g' + (++kimlik);
  let model = null, W = 0, hoverYear = null, cursor = null;
  const M = compact ? { l: 44, r: 10, t: 10, b: 22 } : { l: 46, r: 10, t: 12, b: 22 };

  function draw() {
    if (!model || W < 120) return;
    const { years, values, normal, run, trends, dir, dec, sel } = model;
    const WARM = (model.colors && model.colors.up) || WARM0, COLD = (model.colors && model.colors.down) || COLD0;
    const ex = model.extra || null; // güncel (kısmi) yıl: {year, value, normal (aynı dönem normali), label}
    const top = M.t + (ex ? 13 : 0);
    const n = years.length + (ex ? 1 : 0), pw = W - M.l - M.r, ph = height - top - M.b, lastYear = ex ? ex.year : years[years.length - 1];
    const xs = y => M.l + (y - years[0] + .5) / n * pw;
    let lo = Infinity, hi = -Infinity;
    const take = v => { if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } };
    for (const v of values) take(v);
    take(normal);
    if (ex) { take(ex.value); take(ex.normal); }
    if (!model.zeroFloor) for (const t of trends) { take(t.intercept + t.slope * t.from); take(t.intercept + t.slope * t.to); }
    if (!(hi > lo)) { lo = (Number.isFinite(lo) ? lo : 0) - (model.zeroFloor && lo < 1 ? 0 : 1); hi = lo + 2; }
    const step = niceStep((hi - lo) / 4);
    let y0 = Math.floor((lo - (hi - lo) * .04) / step) * step, y1 = Math.ceil((hi + (hi - lo) * .04) / step) * step;
    if (model.zeroFloor && y0 < 0 && lo >= 0) y0 = 0;
    const ys = v => top + (1 - (v - y0) / (y1 - y0)) * ph;
    const tdec = step >= 1 ? 0 : step >= .1 ? 1 : 2;
    let s = `<svg viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" role="img" aria-label="${(model.aria || '').replace(/"/g, '&quot;')}" focusable="false">`;
    // normal dönemi
    const nx0 = xs(1991) - pw / n / 2, nx1 = xs(2020) + pw / n / 2;
    s += `<defs><pattern id="hW${uid}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#fff"/><line x1="0" y1="0" x2="0" y2="5" stroke="${WARM}" stroke-width="2.4"/></pattern><pattern id="hC${uid}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#fff"/><line x1="0" y1="0" x2="0" y2="5" stroke="${COLD}" stroke-width="2.4"/></pattern></defs>`;
    s += `<rect x="${nx0}" y="${top}" width="${nx1 - nx0}" height="${ph}" fill="#eef2f1"/>`;
    for (let v = y0; v <= y1 + 1e-9; v += step) { const y = ys(v); s += `<line x1="${M.l}" x2="${W - M.r}" y1="${y}" y2="${y}" stroke="#d3dcdf" stroke-width="1"/><text x="${M.l - 6}" y="${y + 4}" text-anchor="end" class="ct">${model.tick ? model.tick(v) : fmt(+v.toFixed(6), tdec)}</text>`; }
    const every = W < 420 ? 20 : 10;
    for (let yr = Math.ceil(years[0] / every) * every; yr <= lastYear; yr += every) s += `<text x="${xs(yr)}" y="${height - 6}" text-anchor="middle" class="ct">${yr}</text><line x1="${xs(yr)}" x2="${xs(yr)}" y1="${top + ph}" y2="${top + ph + 4}" stroke="#4a5f6d"/>`;
    // çubuklar
    const base = Number.isFinite(normal) ? normal : y0, bw = Math.max(1.3, pw / n * .64);
    for (let i = 0; i < years.length; i++) {
      const v = values[i]; if (!Number.isFinite(v)) continue;
      const up = (v - base) * dir >= 0, ya = ys(v), yb = ys(base);
      s += `<rect x="${xs(years[i]) - bw / 2}" y="${Math.min(ya, yb)}" width="${bw}" height="${Math.max(.8, Math.abs(ya - yb))}" fill="${up ? WARM : COLD}" fill-opacity=".62"/>`;
    }
    if (Number.isFinite(normal)) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${ys(normal)}" y2="${ys(normal)}" stroke="${INK}" stroke-width="1"/>`;
    if (ex && Number.isFinite(ex.value)) { // kısmi yıl: taralı, çerçeveli çubuk; tabanı aynı takvim penceresinin normali
      const b0 = Number.isFinite(ex.normal) ? ex.normal : (Number.isFinite(normal) ? normal : y0), up = (ex.value - b0) * dir >= 0, ya = ys(ex.value), yb = ys(b0), bx = xs(ex.year), cw = Math.max(bw * 1.7, 5.5);
      s += `<rect x="${bx - cw / 2}" y="${Math.min(ya, yb)}" width="${cw}" height="${Math.max(1.2, Math.abs(ya - yb))}" fill="url(#${(up ? 'hW' : 'hC') + uid})" stroke="${up ? WARM : COLD}" stroke-width="1.2"/>`;
      if (Number.isFinite(ex.normal)) s += `<line x1="${bx - cw}" x2="${bx + cw}" y1="${yb}" y2="${yb}" stroke="${PART}" stroke-width="1.6"/>`;
      s += `<text x="${W - M.r}" y="${M.t + 7}" text-anchor="end" class="ct" font-weight="600" fill="${PART}" stroke="#fff" stroke-width="3" paint-order="stroke">${ex.label}</text>`;
    }
    // eğimler (çizim alanına kırpılır)
    s += `<clipPath id="cp${uid}"><rect x="${M.l}" y="${top}" width="${pw}" height="${ph}"/></clipPath><g clip-path="url(#cp${uid})">`;
    for (const t of trends) {
      const a = t.intercept + t.slope * t.from, b = t.intercept + t.slope * t.to;
      s += `<line x1="${xs(t.from)}" x2="${xs(t.to)}" y1="${ys(a)}" y2="${ys(b)}" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><line x1="${xs(t.from)}" x2="${xs(t.to)}" y1="${ys(a)}" y2="${ys(b)}" stroke="${EGIM}" stroke-width="2" stroke-dasharray="${t.dash}" stroke-linecap="butt"/>`;
    }
    s += '</g>';
    // kayan ortalama
    let d = ''; run.forEach((v, i) => { if (Number.isFinite(v)) d += (d ? 'L' : 'M') + xs(years[i]).toFixed(1) + ' ' + ys(v).toFixed(1); });
    if (d) s += `<path d="${d}" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`;
    // seçili yıl / imleç
    const mark = (yr, cls) => { const i = yr - years[0]; if (i < 0 || i >= n) return ''; const v = i < years.length ? values[i] : ex.value; let o = `<line x1="${xs(yr)}" x2="${xs(yr)}" y1="${top}" y2="${top + ph}" stroke="${INK}" stroke-width="1" ${cls === 'sel' ? '' : 'stroke-dasharray="2 3"'}/>`; if (Number.isFinite(v)) o += `<circle cx="${xs(yr)}" cy="${ys(v)}" r="3.6" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`; return o; };
    if (sel != null) s += mark(sel, 'sel');
    const cur = hoverYear ?? cursor; if (cur != null && cur !== sel) s += mark(cur, 'hov');
    s += `<rect class="hit" x="${M.l}" y="${M.t}" width="${pw}" height="${ph + (top - M.t)}" fill="transparent"/></svg>`;
    host.innerHTML = s;
    const hit = host.querySelector('.hit'), svg = host.querySelector('svg');
    const yearAt = ev => { const r = svg.getBoundingClientRect(); const x = (ev.clientX - r.left) * (W / r.width); return Math.max(years[0], Math.min(lastYear, Math.round(years[0] + (x - M.l) / pw * n - .5))); };
    hit.addEventListener('pointermove', ev => { hoverYear = yearAt(ev); onHover(hoverYear); draw2(); });
    hit.addEventListener('pointerleave', () => { hoverYear = null; onHover(null); draw2(); });
    hit.addEventListener('click', ev => onPick(yearAt(ev)));
  }
  let pending = 0;
  const draw2 = () => { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; draw(); }); };
  host.addEventListener('keydown', e => {
    if (!model) return;
    const a = model.years[0], b = model.extra ? model.extra.year : model.years[model.years.length - 1];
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

// Aylık çubuk grafiği (termal göstergeler): yıllar yan yana, 12 ay. model: {years:[2025,2026], values:{2025:[12],2026:[12]},
// dec, unit, sel:{y,m}|null, partial:{y,m}|null, refs:[{v,text}], aria}. Aylar tıklanınca onPick({y,m}).
const MON1 = ['O', 'Ş', 'M', 'N', 'M', 'H', 'T', 'A', 'E', 'E', 'K', 'A'];
export function createMonthChart(host, { height = 220, onHover = () => {}, onPick = () => {} } = {}) {
  host.classList.add('chart-host'); host.tabIndex = 0;
  const uid = 'a' + (++kimlik);
  let model = null, W = 0, hover = null, cursor = null;
  const M = { l: 40, r: 6, t: 10, b: 34 }, GAP = 14;
  function draw() {
    if (!model || W < 120) return;
    const { years, values, sel, partial, dec } = model;
    const pw = W - M.l - M.r, ph = height - M.t - M.b, gw = (pw - GAP * (years.length - 1)) / years.length, mw = gw / 12;
    const xm = (yi, m) => M.l + yi * (gw + GAP) + (m + .5) * mw; // m: 0..11
    let lo = 0, hi = -Infinity;
    for (const y of years) for (const v of values[y]) if (Number.isFinite(v)) { if (v > hi) hi = v; if (v < lo) lo = v; }
    if (!(hi > lo)) hi = lo + 1;
    const step = niceStep((hi - lo) / 4), y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step;
    const ys = v => M.t + (1 - (v - y0) / (y1 - y0)) * ph, tdec = step >= 1 ? 0 : 1;
    let s = `<svg viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" role="img" aria-label="${(model.aria || '').replace(/"/g, '&quot;')}" focusable="false">`;
    s += `<defs><pattern id="hT${uid}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="#fff"/><line x1="0" y1="0" x2="0" y2="5" stroke="${WARM}" stroke-width="2.4"/></pattern></defs>`;
    for (let v = y0; v <= y1 + 1e-9; v += step) { const y = ys(v); s += `<line x1="${M.l}" x2="${W - M.r}" y1="${y}" y2="${y}" stroke="#d3dcdf"/><text x="${M.l - 6}" y="${y + 4}" text-anchor="end" class="ct">${fmt(+v.toFixed(6), tdec)}</text>`; }
    for (const r of model.refs || []) if (r.v > y0 && r.v < y1) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${ys(r.v)}" y2="${ys(r.v)}" stroke="${INK}" stroke-dasharray="4 3" stroke-width="1"/><text x="${W - M.r}" y="${ys(r.v) - 3}" text-anchor="end" class="ct" stroke="#fff" stroke-width="3" paint-order="stroke">${r.text}</text>`;
    years.forEach((yr, yi) => {
      const bw = Math.max(3, mw * .66);
      values[yr].forEach((v, m) => {
        const x = xm(yi, m), isSel = sel && sel.y === yr && sel.m === m + 1, isPart = partial && partial.y === yr && partial.m === m + 1;
        if (isSel) s += `<rect x="${x - mw / 2}" y="${M.t}" width="${mw}" height="${ph}" fill="#f3e4dc"/>`;
        if (Number.isFinite(v)) { const a = ys(v), b = ys(0); s += `<rect x="${x - bw / 2}" y="${Math.min(a, b)}" width="${bw}" height="${Math.max(.8, Math.abs(a - b))}" fill="${isPart ? `url(#hT${uid})` : WARM}" ${isPart ? `stroke="${WARM}" stroke-width="1.1"` : 'fill-opacity=".88"'}/>`; }
        else s += `<line x1="${x - bw / 2}" x2="${x + bw / 2}" y1="${ys(0)}" y2="${ys(0)}" stroke="#9aa8b0" stroke-width="1.4" stroke-dasharray="2 2"/>`;
        s += `<text x="${x}" y="${M.t + ph + 13}" text-anchor="middle" class="ct" ${isSel ? 'font-weight="700" fill="#162e40"' : ''}>${MON1[m]}</text>`;
      });
      s += `<text x="${M.l + yi * (gw + GAP) + gw / 2}" y="${height - 5}" text-anchor="middle" class="ct" font-weight="600" fill="${INK}">${yr}${partial && partial.y === yr ? ' (' + model.partial.span + ')' : ''}</text>`;
    });
    s += `<line x1="${M.l}" x2="${W - M.r}" y1="${ys(0)}" y2="${ys(0)}" stroke="${INK}"/>`;
    const cur = hover ?? cursor;
    if (cur && !(sel && cur.y === sel.y && cur.m === sel.m)) { const yi = cur.y - years[0], v = values[cur.y][cur.m - 1]; s += `<line x1="${xm(yi, cur.m - 1)}" x2="${xm(yi, cur.m - 1)}" y1="${M.t}" y2="${M.t + ph}" stroke="${INK}" stroke-dasharray="2 3"/>`; if (Number.isFinite(v)) s += `<circle cx="${xm(yi, cur.m - 1)}" cy="${ys(v)}" r="3.4" fill="#fff" stroke="${INK}" stroke-width="1.8"/>`; }
    s += `<rect class="hit" x="${M.l}" y="${M.t}" width="${pw}" height="${ph + 22}" fill="transparent"/></svg>`;
    host.innerHTML = s;
    const hit = host.querySelector('.hit'), svg = host.querySelector('svg');
    const at = ev => {
      const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) * (W / r.width) - M.l, yi = Math.max(0, Math.min(years.length - 1, Math.floor((x + GAP / 2) / (gw + GAP)))), xx = x - yi * (gw + GAP);
      return { y: years[yi], m: Math.max(1, Math.min(12, Math.floor(xx / mw) + 1)) };
    };
    hit.addEventListener('pointermove', ev => { hover = at(ev); onHover(hover); redraw(); });
    hit.addEventListener('pointerleave', () => { hover = null; onHover(null); redraw(); });
    hit.addEventListener('click', ev => onPick(at(ev)));
  }
  let pending = 0;
  const redraw = () => { if (pending) return; pending = requestAnimationFrame(() => { pending = 0; draw(); }); };
  host.addEventListener('keydown', e => {
    if (!model) return;
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const idx = c => (c.y - model.years[0]) * 12 + c.m - 1, from = i => ({ y: model.years[0] + Math.floor(i / 12), m: i % 12 + 1 });
      const son = model.years.length * 12 - 1; let i = cursor ? idx(cursor) : model.sel ? idx(model.sel) : 0;
      i = e.key === 'Home' ? 0 : e.key === 'End' ? son : Math.max(0, Math.min(son, i + (e.key === 'ArrowRight' ? 1 : -1)));
      cursor = from(i); onHover(cursor); draw();
    } else if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); onPick(cursor); }
  });
  host.addEventListener('blur', () => { cursor = null; onHover(null); draw(); });
  const ro = new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w && w !== W) { W = w; draw(); } }); ro.observe(host);
  return { update(m) { model = m; W = Math.round(host.clientWidth) || W; draw(); } };
}
