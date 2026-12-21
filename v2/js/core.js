// Veri çözme ve istatistik çekirdeği (DOM yok; tarayıcıda ve Node'da aynı kod çalışır).
// Biçimler: veri/indisler/meta.json ve METHODS.md.

export const GRID = { lat0: 42.5, lon0: 25.0, step: 0.1, nlat: 71, nlon: 201 };
export const MISSING = -32768;

export function parseCells(buf) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'IKC1') throw new Error('cells.bin biçimi tanınmadı');
  const N = dv.getUint32(4, true);
  const iy = new Uint8Array(buf, 8, N), ix = new Uint8Array(buf, 8 + N, N), mask = new Uint8Array(buf, 8 + 2 * N, N);
  const lat = new Float32Array(N), lon = new Float32Array(N), grid = new Int32Array(GRID.nlat * GRID.nlon).fill(-1);
  const wgt = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    lat[i] = Math.round((GRID.lat0 - iy[i] * GRID.step) * 10) / 10;
    lon[i] = Math.round((GRID.lon0 + ix[i] * GRID.step) * 10) / 10;
    grid[iy[i] * GRID.nlon + ix[i]] = i;
    wgt[i] = Math.cos(lat[i] * Math.PI / 180);
  }
  return { N, iy, ix, mask, lat, lon, grid, wgt };
}

export function parseProvinces(buf, N) {
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'IKP1' || dv.getUint32(4, true) !== N) throw new Error('province_of_cell.bin biçimi tanınmadı');
  return new Uint8Array(buf, 8, N);
}

export function cellAt(cells, lon, lat) {
  const ix = Math.round((lon - GRID.lon0) / GRID.step), iy = Math.round((GRID.lat0 - lat) / GRID.step);
  if (ix < 0 || ix >= GRID.nlon || iy < 0 || iy >= GRID.nlat) return -1;
  return cells.grid[iy * GRID.nlon + ix];
}

// meta: meta.json'daki bir gösterge kaydı; ab = {data, normal, trend} ArrayBuffer'ları
export function parseIndex(meta, root, ab, N) {
  const nY = root.years.n;
  const data = new Int16Array(ab.data);
  if (data.length !== nY * N) throw new Error('indis dosyası beklenen boyutta değil');
  const normal = new Int16Array(ab.normal);
  const trend = {};
  root.trend_periods.forEach((per, k) => {
    const off = k * 4 * N;
    trend[per] = {
      slope: new Int16Array(ab.trend, off, N),
      p: new Uint8Array(ab.trend, off + 2 * N, N),
      fdr: new Uint8Array(ab.trend, off + 3 * N, N),
    };
  });
  return { meta, scale: meta.scale, slopeScale: meta.slope_scale, nY, y0: root.years.first, N, data, normal, trend };
}

// Güncel yıl (yıl içi, kesin değil): veri/indisler/guncel/. metaCur = meta_cur.json, e = metaCur.indices[kod];
// buf = {data, normal}: int16 [hücre]. data * e.scale = yıl başından bugüne değer, normal * e.normal_scale = 1991–2020'nin
// AYNI takvim penceresindeki ortalaması. Normal, eğilim ve dönem farkı bu dosyayı kullanmaz.
export function parseCur(metaCur, e, buf, N) {
  const data = new Int16Array(buf.data), normal = new Int16Array(buf.normal);
  if (data.length !== N || normal.length !== N) throw new Error('güncel yıl dosyası beklenen boyutta değil');
  return { year: metaCur.year, through: metaCur.through, partial: metaCur.partial, scale: e.scale, nscale: e.normal_scale, data, normal };
}
export const curValueAt = (cu, c) => { const d = cu.data[c]; return d === MISSING ? NaN : d * cu.scale; };
export const curNormalAt = (cu, c) => { const d = cu.normal[c]; return d === MISSING ? NaN : d * cu.nscale; };
export function areaCur(cu, cells, list) { // {value, normal}: cos enlem ağırlıklı, yalnızca geçerli hücreler
  let s = 0, w = 0, sn = 0, wn = 0;
  for (const c of list) {
    const d = cu.data[c]; if (d !== MISSING) { s += d * cells.wgt[c]; w += cells.wgt[c]; }
    const n = cu.normal[c]; if (n !== MISSING) { sn += n * cells.wgt[c]; wn += cells.wgt[c]; }
  }
  return { value: w ? s * cu.scale / w : NaN, normal: wn ? sn * cu.nscale / wn : NaN };
}

export const yearsOf = ix => Array.from({ length: ix.nY }, (_, i) => ix.y0 + i);
export const valueAt = (ix, yi, c) => { const d = ix.data[yi * ix.N + c]; return d === MISSING ? NaN : d * ix.scale; };
export const normalAt = (ix, c) => { const d = ix.normal[c]; return d === MISSING ? NaN : d * ix.scale; };
export const slopeAt = (ix, per, c) => { const d = ix.trend[per].slope[c]; return d === MISSING ? NaN : d * ix.slopeScale; };

export function cellSeries(ix, c) {
  const out = new Float64Array(ix.nY);
  for (let y = 0; y < ix.nY; y++) out[y] = valueAt(ix, y, c);
  return out;
}
// Alan ağırlıklı (cos enlem) ortalama seri; yıl başına yalnızca geçerli hücreler.
export function areaSeries(ix, cells, list) {
  const out = new Float64Array(ix.nY);
  for (let y = 0; y < ix.nY; y++) {
    let s = 0, w = 0;
    for (const c of list) { const d = ix.data[y * ix.N + c]; if (d !== MISSING) { s += d * cells.wgt[c]; w += cells.wgt[c]; } }
    out[y] = w ? s * ix.scale / w : NaN;
  }
  return out;
}
export function areaNormal(ix, cells, list) {
  let s = 0, w = 0;
  for (const c of list) { const d = ix.normal[c]; if (d !== MISSING) { s += d * cells.wgt[c]; w += cells.wgt[c]; } }
  return w ? s * ix.scale / w : NaN;
}
export const maskCells = cells => { const l = []; for (let i = 0; i < cells.N; i++) if (cells.mask[i]) l.push(i); return l; };

// ---------- istatistik ----------
const erf = x => { // Abramowitz-Stegun 7.1.26 yerine yüksek duyarlıklı sürekli kesir/seri
  const s = Math.sign(x); x = Math.abs(x);
  if (x < 3) { let sum = x, term = x, n = 0; do { n++; term *= -x * x / n; sum += term / (2 * n + 1); } while (Math.abs(term) > 1e-16 * Math.abs(sum) && n < 200); return s * 2 / Math.sqrt(Math.PI) * sum; }
  let f = 0; for (let k = 60; k >= 1; k--) f = k / 2 / (x + f); // erfc sürekli kesri
  return s * (1 - Math.exp(-x * x) / Math.sqrt(Math.PI) / (x + f));
};
export const normCdf = z => 0.5 * (1 + erf(z / Math.SQRT2));
export const normInv = p => { // Acklam
  const a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
  const b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
  const c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
  const d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
  const lo = 0.02425; let q, r;
  if (p < lo) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - lo) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
};

function rankAvg(v) {
  const n = v.length, idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => v[a] - v[b]), r = new Float64Array(n);
  for (let i = 0; i < n;) { let j = i; while (j + 1 < n && v[idx[j + 1]] === v[idx[i]]) j++; const m = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k]] = m; i = j + 1; }
  return r;
}
const median = a => { const s = Float64Array.from(a).sort(); const n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const quantileSorted = (s, pos) => { pos = Math.max(0, Math.min(s.length - 1, pos)); const i = Math.floor(pos), f = pos - i; return i + 1 < s.length ? s[i] * (1 - f) + s[i + 1] * f : s[i]; };

// Theil–Sen eğimi (yıl başına), Hamed & Rao (1998) değiştirilmiş Mann–Kendall p değeri, %90 Sen aralığı.
// t: yıllar, x: değerler (NaN atlanır).
export function senMK(t, x, alpha = 0.10) {
  const tt = [], xx = [];
  for (let i = 0; i < x.length; i++) if (Number.isFinite(x[i])) { tt.push(t[i]); xx.push(x[i]); }
  const n = xx.length;
  if (n < 8) return null;
  const sl = []; let S = 0;
  for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) { sl.push((xx[j] - xx[i]) / (tt[j] - tt[i])); S += Math.sign(xx[j] - xx[i]); }
  const slopes = Float64Array.from(sl).sort(), slope = quantileSorted(slopes, (slopes.length - 1) / 2);
  const intercept = median(xx.map((v, i) => v - slope * tt[i]));
  // MK varyansı (bağ düzeltmeli)
  const cnt = new Map(); for (const v of xx) cnt.set(v, (cnt.get(v) || 0) + 1);
  let varS = n * (n - 1) * (2 * n + 5);
  for (const m of cnt.values()) if (m > 1) varS -= m * (m - 1) * (2 * m + 5);
  varS /= 18;
  if (S === 0 && varS === 0) return { slope: 0, intercept, n, p: 1, lo: 0, hi: 0, S, flat: true };
  // Hamed–Rao: eğimden arındırılmış serinin sıralarının özilinti düzeltmesi
  const det = xx.map((v, i) => v - slope * (i + 1)), r = rankAvg(det);
  const mean = r.reduce((a, b) => a + b, 0) / n; let den = 0; for (const v of r) den += (v - mean) ** 2;
  const band = normInv(1 - 0.05 / 2) / Math.sqrt(n); // pymannkendall: ±z/√n
  let sni = 0;
  for (let k = 1; k < n; k++) {
    let num = 0; for (let i = 0; i + k < n; i++) num += (r[i] - mean) * (r[i + k] - mean);
    const rho = num / den;
    if (rho > band || rho < -band) sni += (n - k) * (n - k - 1) * (n - k - 2) * rho;
  }
  let fac = 1 + 2 / (n * (n - 1) * (n - 2)) * sni; if (!(fac > 0)) fac = 1;
  const sd = Math.sqrt(varS * fac);
  const z = S > 0 ? (S - 1) / sd : S < 0 ? (S + 1) / sd : 0;
  const p = 2 * (1 - normCdf(Math.abs(z)));
  const Ncount = slopes.length, C = normInv(1 - alpha / 2) * sd;
  const lo = quantileSorted(slopes, (Ncount - C) / 2 - 1), hi = quantileSorted(slopes, (Ncount + C) / 2);
  return { slope, intercept, n, p, lo, hi, S, sd };
}

export function runningMean(x, w = 10) { // sondaki pencere: [y-w+1, y]; en az 8 geçerli değer
  const out = new Float64Array(x.length).fill(NaN);
  for (let i = w - 1; i < x.length; i++) { let s = 0, m = 0; for (let k = i - w + 1; k <= i; k++) if (Number.isFinite(x[k])) { s += x[k]; m++; } if (m >= Math.ceil(w * .8)) out[i] = s / m; }
  return out;
}
export function windowMean(ix, c, a0, a1) { // [a0,a1] yılları; en az %90 geçerli
  let s = 0, m = 0; const need = Math.ceil((a1 - a0 + 1) * .9);
  for (let y = a0; y <= a1; y++) { const d = ix.data[(y - ix.y0) * ix.N + c]; if (d !== MISSING) { s += d; m++; } }
  return m >= need ? s * ix.scale / m : NaN;
}
// yaklaşık yer: iki nokta arası mesafe (km)
export function distKm(lat1, lon1, lat2, lon2) {
  const R = 6371, rad = Math.PI / 180, dLat = (lat2 - lat1) * rad, dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---------- termal konfor (UTCI) paketi: veri/termal/ ----------
// <k>_monthly.bin: int16 [yıl 2025,2026][ay 1–12][hücre]; <k>_annual.bin: int16 [yıl][hücre]; ölçek: meta.json.
export const TH_Y0 = 2025, TH_NY = 2;
export function parseThermal(cfg, ab, N) {
  const mon = new Int16Array(ab.mon), ann = new Int16Array(ab.ann);
  if (mon.length !== TH_NY * 12 * N || ann.length !== TH_NY * N) throw new Error('termal dosyası beklenen boyutta değil');
  return { cfg, scale: cfg.scale, N, mon, ann };
}
const rawOrNaN = (d, s) => (d === MISSING ? NaN : d * s);
export const thMonth = (t, y, m, c) => rawOrNaN(t.mon[((y - TH_Y0) * 12 + m - 1) * t.N + c], t.scale);
// per: {k:'ay', y, m} | {k:'yil', y} | {k:'jja', y}. dmax_mean: yıllık dosya zaten JJA ortalamasıdır.
export function thValue(t, per, c) {
  if (per.k === 'ay') return thMonth(t, per.y, per.m, c);
  const isDmax = t.cfg.jja === 'file';
  if (per.k === 'yil') return isDmax ? NaN : rawOrNaN(t.ann[(per.y - TH_Y0) * t.N + c], t.scale);
  if (isDmax) return rawOrNaN(t.ann[(per.y - TH_Y0) * t.N + c], t.scale);
  let s = 0, mx = -Infinity;
  for (let m = 6; m <= 8; m++) { const v = thMonth(t, per.y, m, c); if (v !== v) return NaN; s += v; if (v > mx) mx = v; }
  return t.cfg.jja === 'max' ? mx : s;
}
// Alan (cos enlem ağırlıklı) ortalama; yalnızca geçerli hücreler
export function thArea(t, cells, list, fn) {
  let s = 0, w = 0;
  for (const c of list) { const v = fn(c); if (v === v) { s += v * cells.wgt[c]; w += cells.wgt[c]; } }
  return w ? s / w : NaN;
}
