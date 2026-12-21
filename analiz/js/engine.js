// Kişiye özel analiz: DOM'suz hesap çekirdeği (tarayıcıda, Web Worker'da ve Node'da aynı kod).
// Hücre çözme, Hamed–Rao MK, Sen eğimi ve cos(enlem) ağırlıklı alan ortalaması v2/js/core.js'ten gelir; burada tekrar yazılmaz.
import * as core from '../../v2/js/core.js';
export { core };

// ---------- biçimleme ----------
export const fmt = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const sgn = (v, d = 1) => { const r = +v.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), d); };
export const fmtP = p => (p < 0.001 ? 'p < 0,001' : p < 0.01 ? 'p < 0,01' : 'p = ' + fmt(p, p < 0.1 ? 3 : 2));
export const slug = s => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[âî]/g, m => (m === 'â' ? 'a' : 'i')).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
export const lcTr = s => s.charAt(0).toLocaleLowerCase('tr') + s.slice(1);

// ---------- iller: plaka kodu <-> province_of_cell.bin değeri ----------
const PLATE_NAMES = 'Adana,Adıyaman,Afyonkarahisar,Ağrı,Amasya,Ankara,Antalya,Artvin,Aydın,Balıkesir,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkari,Hatay,Isparta,Mersin,İstanbul,İzmir,Kars,Kastamonu,Kayseri,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Kahramanmaraş,Mardin,Muğla,Muş,Nevşehir,Niğde,Ordu,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Tekirdağ,Tokat,Trabzon,Tunceli,Şanlıurfa,Uşak,Van,Yozgat,Zonguldak,Aksaray,Bayburt,Karaman,Kırıkkale,Batman,Şırnak,Bartın,Ardahan,Iğdır,Yalova,Karabük,Kilis,Osmaniye,Düzce'.split(',');
const PLATE_BY_SLUG = new Map(PLATE_NAMES.map((n, i) => [slug(n), i + 1]));
export function provTables(iller) { // iller.json sırası = province_of_cell.bin değeri
  const plateOfIdx = iller.map(r => PLATE_BY_SLUG.get(slug(r.ad)) || 0), idxOfPlate = new Map(plateOfIdx.map((p, i) => [p, i]));
  return { plateOfIdx, idxOfPlate, names: iller.map(r => r.ad) };
}

// ---------- alan seçimi ----------
export function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// area: {type:'il', codes:[plaka…]} | {type:'dd', b:[batı,güney,doğu,kuzey]} | {type:'cg', pts:[[lon,lat]…]} | {type:'nk', lat, lon, km} | {type:'tr'}
export function selectCells(cells, provOf, tabs, area) {
  const out = [];
  if (!area) return out;
  let set = null;
  if (area.type === 'il') { set = new Set(area.codes.map(p => tabs.idxOfPlate.get(p)).filter(v => v !== undefined)); }
  for (let c = 0; c < cells.N; c++) {
    if (!cells.mask[c]) continue;
    const lo = cells.lon[c], la = cells.lat[c];
    let ok = false;
    switch (area.type) {
      case 'tr': ok = true; break;
      case 'il': ok = set.has(provOf[c]); break;
      case 'dd': ok = lo >= area.b[0] && lo <= area.b[2] && la >= area.b[1] && la <= area.b[3]; break;
      case 'cg': ok = area.pts.length >= 3 && pointInPoly(lo, la, area.pts); break;
      case 'nk': ok = core.distKm(area.lat, area.lon, la, lo) <= area.km; break;
    }
    if (ok) out.push(c);
  }
  return out;
}
export function cellAreaKm2(lat) { const s = 111.195 * core.GRID.step; return s * s * Math.cos(lat * Math.PI / 180); }
export function areaInfo(cells, list) {
  let km2 = 0, la0 = 99, la1 = -99, lo0 = 99, lo1 = -99;
  for (const c of list) { km2 += cellAreaKm2(cells.lat[c]); la0 = Math.min(la0, cells.lat[c]); la1 = Math.max(la1, cells.lat[c]); lo0 = Math.min(lo0, cells.lon[c]); lo1 = Math.max(lo1, cells.lon[c]); }
  return { n: list.length, km2, bbox: list.length ? [lo0, la0, lo1, la1] : null };
}
export function describeArea(area, tabs) {
  if (!area) return 'Alan seçilmedi';
  switch (area.type) {
    case 'tr': return 'Türkiye';
    case 'il': {
      const nm = area.codes.map(p => tabs.names[tabs.idxOfPlate.get(p)]).filter(Boolean);
      if (!nm.length) return 'İl seçilmedi';
      if (nm.length <= 3) return nm.join(', ');
      return nm.length + ' il (' + nm.slice(0, 3).join(', ') + ' ve diğerleri)';
    }
    case 'dd': return 'Dikdörtgen alan (' + fmt(area.b[1], 2) + '–' + fmt(area.b[3], 2) + '° K, ' + fmt(area.b[0], 2) + '–' + fmt(area.b[2], 2) + '° D)';
    case 'cg': return 'Çizilen çokgen (' + area.pts.length + ' köşe)';
    case 'nk': return fmt(area.lat, 2) + '° K, ' + fmt(area.lon, 2) + '° D noktası çevresinde ' + fmt(area.km, 0) + ' km yarıçap';
  }
  return '';
}

// ---------- istatistik ----------
function rankAvg(v) {
  const n = v.length, idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => v[a] - v[b]), r = new Float64Array(n);
  for (let i = 0; i < n;) { let j = i; while (j + 1 < n && v[idx[j + 1]] === v[idx[i]]) j++; const m = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k]] = m; i = j + 1; }
  return r;
}
// Mann–Whitney U (iki yönlü), normal yaklaşım, bağ ve süreklilik düzeltmeli. Döner {U, z, p, n1, n2}
export function mannWhitney(a, b) {
  a = Array.from(a).filter(Number.isFinite); b = Array.from(b).filter(Number.isFinite);
  const n1 = a.length, n2 = b.length;
  if (n1 < 5 || n2 < 5) return null;
  const all = a.concat(b), r = rankAvg(all), N = n1 + n2;
  let R1 = 0; for (let i = 0; i < n1; i++) R1 += r[i];
  const U1 = R1 - n1 * (n1 + 1) / 2, mu = n1 * n2 / 2;
  const cnt = new Map(); for (const v of all) cnt.set(v, (cnt.get(v) || 0) + 1);
  let tie = 0; for (const t of cnt.values()) tie += t ** 3 - t;
  const sigma2 = n1 * n2 / 12 * ((N + 1) - tie / (N * (N - 1)));
  if (!(sigma2 > 0)) return { U: U1, z: 0, p: 1, n1, n2 };
  const z = (Math.abs(U1 - mu) - 0.5) / Math.sqrt(sigma2);
  return { U: U1, z, p: Math.max(0, Math.min(1, 2 * (1 - core.normCdf(Math.max(0, z))))), n1, n2 };
}
const mean = a => { let s = 0, m = 0; for (const v of a) if (Number.isFinite(v)) { s += v; m++; } return m ? s / m : NaN; };

// Bir göstergenin seçili alandaki çözümlemesi.
// ix: parseIndex benzeri {data, normal, scale, N, nY, y0}; o: {from, to, A:[a0,a1], B:[b0,b1] | null, cur: {…} | null}
export function analyze(ix, cells, list, o) {
  const years = core.yearsOf(ix), series = core.areaSeries(ix, cells, list), normal = core.areaNormal(ix, cells, list);
  const run = core.runningMean(series, 10);
  const lo = new Float64Array(ix.nY).fill(NaN), hi = new Float64Array(ix.nY).fill(NaN);
  for (let y = 0; y < ix.nY; y++) {
    let a = Infinity, b = -Infinity;
    for (const c of list) { const d = ix.data[y * ix.N + c]; if (d !== core.MISSING) { if (d < a) a = d; if (d > b) b = d; } }
    if (a <= b) { lo[y] = a * ix.scale; hi[y] = b * ix.scale; }
  }
  const inR = y => y >= o.from && y <= o.to;
  const ry = [], rv = [];
  years.forEach((y, i) => { if (inR(y) && Number.isFinite(series[i])) { ry.push(y); rv.push(series[i]); } });
  const tr = core.senMK(ry, rv, 0.10);
  const trend = tr && { perDecade: tr.slope * 10, loDecade: tr.lo * 10, hiDecade: tr.hi * 10, p: tr.p, n: tr.n, slope: tr.slope, intercept: tr.intercept };
  const res = { years, series, normal, run, band: { lo, hi }, from: o.from, to: o.to, trend, n: rv.length };
  // anahtar sayılar
  if (rv.length) {
    let imax = 0, imin = 0; rv.forEach((v, i) => { if (v > rv[imax]) imax = i; if (v < rv[imin]) imin = i; });
    const lastY = ry[ry.length - 1], lastV = rv[rv.length - 1];
    const rank = 1 + rv.filter(v => v > lastV).length;
    res.keys = { mean: mean(rv), normal, last: { year: lastY, value: lastV, anom: lastV - normal, rank, of: rv.length }, max: { year: ry[imax], value: rv[imax] }, min: { year: ry[imin], value: rv[imin] } };
    // hücreler arası aralık: seçili aralığın ortalaması ve son yıl
    let cmin = null, cmax = null, lmin = null, lmax = null;
    const yl = lastY - ix.y0;
    for (const c of list) {
      const wm = core.windowMean(ix, c, o.from, o.to); const lv = core.valueAt(ix, yl, c);
      if (Number.isFinite(wm)) { if (!cmin || wm < cmin.v) cmin = { c, v: wm }; if (!cmax || wm > cmax.v) cmax = { c, v: wm }; }
      if (Number.isFinite(lv)) { if (!lmin || lv < lmin.v) lmin = { c, v: lv }; if (!lmax || lv > lmax.v) lmax = { c, v: lv }; }
    }
    res.keys.cellRange = { cmin, cmax, lmin, lmax };
  }
  // dönem karşılaştırması
  if (o.A && o.B) {
    const pick = ([a0, a1]) => years.map((y, i) => (y >= a0 && y <= a1 ? series[i] : NaN)).filter(Number.isFinite);
    const a = pick(o.A), b = pick(o.B), mw = mannWhitney(a, b);
    res.cmp = { A: { range: o.A, mean: mean(a), n: a.length }, B: { range: o.B, mean: mean(b), n: b.length }, diff: mean(b) - mean(a), test: mw, overlap: Math.max(o.A[0], o.B[0]) <= Math.min(o.A[1], o.B[1]) };
  }
  if (o.cur) res.cur = core.areaCur(o.cur, cells, list);
  return res;
}

export const trendWords = p => (p < 0.01 ? 'istatistiksel olarak anlamlı' : p < 0.05 ? 'istatistiksel olarak anlamlı (%5 düzeyinde)' : p < 0.10 ? 'yalnızca zayıf kanıt (%10 düzeyinde)' : 'istatistiksel olarak anlamlı değil');
export const trendClass = p => (p < 0.05 ? 'anlamli' : p < 0.10 ? 'zayif' : 'degil');

// Hücre başına Sen + Hamed–Rao (worker da bunu çağırır). series: Float64Array [hücre*n + i]
export function cellTrendsRaw(series, ncell, years) {
  const n = years.length, slope = new Float32Array(ncell).fill(NaN), p = new Float32Array(ncell).fill(NaN), x = new Float64Array(n);
  for (let k = 0; k < ncell; k++) {
    for (let i = 0; i < n; i++) x[i] = series[k * n + i];
    const r = core.senMK(years, x, 0.10);
    if (r) { slope[k] = r.slope * 10; p[k] = r.p; }
  }
  return { slope, p };
}
export function cellSeriesBlock(ix, list, from, to) {
  const years = []; for (let y = from; y <= to; y++) years.push(y);
  const out = new Float64Array(list.length * years.length);
  list.forEach((c, k) => years.forEach((y, i) => { out[k * years.length + i] = core.valueAt(ix, y - ix.y0, c); }));
  return { years, data: out };
}
export function cellDiffs(ix, list, A, B) {
  const out = new Float32Array(list.length);
  list.forEach((c, k) => { out[k] = core.windowMean(ix, c, B[0], B[1]) - core.windowMean(ix, c, A[0], A[1]); });
  return out;
}

// ---------- Türkçe özet (yalnızca şablon + hesaplanan sayılar) ----------
const dirWord = v => (v > 0 ? 'artmış' : v < 0 ? 'azalmış' : 'değişmemiş');
export const decOf = unit => (unit === '°C' || unit === 'mm/gün' ? 2 : unit === '°C gün' || unit === 'mm' ? 0 : 1);
export const slopeDec = unit => (unit === '°C' ? 2 : unit === 'mm/gün' ? 3 : 1);
export function buildSummary({ areaText, cellInfo, items }) {
  const out = [`${areaText}: ${fmt(cellInfo.n, 0)} hücre, yaklaşık ${fmt(Math.round(cellInfo.km2 / 10) * 10, 0)} km².`];
  items.forEach(it => {
    const { name, unit, r, season } = it, u = unit ? ' ' + unit : '', d = decOf(unit), sd = slopeDec(unit), nm = `“${name}${season ? ' (' + season + ')' : ''}”`;
    const parts = [];
    if (r.trend) {
      const t = r.trend;
      parts.push(`Seçilen alanda ${nm} göstergesi ${r.from}–${r.to} arasında on yılda ${sgn(t.perDecade, sd)}${u} ${dirWord(t.perDecade)} (%90 aralığı ${sgn(t.loDecade, sd)} ile ${sgn(t.hiDecade, sd)}${u}); bu eğilim ${trendWords(t.p)} (${fmtP(t.p)}).`);
    } else parts.push(`${nm} için ${r.from}–${r.to} aralığında eğilim hesaplamaya yetecek (en az 8) yıllık değer yok.`);
    if (r.cmp && Number.isFinite(r.cmp.diff)) {
      const c = r.cmp, tst = c.test;
      const sig = tst ? (tst.p < 0.05 ? `fark istatistiksel olarak anlamlı (Mann–Whitney ${fmtP(tst.p)})` : `fark istatistiksel olarak anlamlı değil (Mann–Whitney ${fmtP(tst.p)})`) : 'yıl sayısı azlığından farkın anlamlılığı sınanamadı';
      parts.push(`${c.B.range[0]}–${c.B.range[1]} ortalaması (${fmt(c.B.mean, d)}${u}), ${c.A.range[0]}–${c.A.range[1]} ortalamasından (${fmt(c.A.mean, d)}${u}) ${fmt(Math.abs(c.diff), sd)}${u} ${c.diff >= 0 ? 'yüksek' : 'düşük'}; ${sig}.`);
    }
    if (r.keys) {
      const l = r.keys.last, a = l.anom;
      if (Number.isFinite(a)) parts.push(`${l.year} değeri (${fmt(l.value, d)}${u}), 1991–2020 normalinin ${fmt(Math.abs(a), d)}${u} ${a >= 0 ? 'üstünde' : 'altında'}; seçilen aralıktaki ${l.of} yıl içinde yüksekten ${l.rank}. sırada.`);
    }
    out.push(parts.join(' '));
  });
  return out;
}

export const CAVEATS = [
  'Değerler ERA5-Land yeniden analizinin 0,1° (yaklaşık 9 × 11 km) hücreleridir; istasyon gözlemi değildir. Tek bir yer için istasyon verisiyle karşılaştırın.',
  'Alan değeri, seçilen hücrelerin cos(enlem) ağırlıklı ortalamasıdır; ağırlıklar eşit alan değil hücre merkezine göredir.',
  '1979 öncesi dönem, yeniden analizin uydu öncesi gözlem ağına dayandığı için daha belirsizdir; 1950–1978 eğilimleri dikkatle yorumlanmalıdır.',
  'Eğilim: Theil–Sen eğimi; anlamlılık: Hamed–Rao (1998) otokorelasyon düzeltmeli Mann–Kendall. Dönem farkı: yıllık alan ortalamalarında Mann–Whitney (yıllar arası özilinti nedeniyle p değeri iyimser olabilir).',
  'Çok sayıda gösterge veya alan denerseniz bazı sonuçlar yalnızca şans eseri anlamlı çıkabilir; p değerleri çoklu karşılaştırma için düzeltilmemiştir.',
];

// ---------- CSV ----------
export function buildCsv({ areaText, cellInfo, url, items, years, stamp }) {
  const L = [];
  L.push('# İklimAnaliz, Kişiye özel analiz');
  L.push('# Alan: ' + areaText);
  L.push(`# Hücre sayısı: ${cellInfo.n}; yaklaşık alan: ${Math.round(cellInfo.km2)} km2`);
  L.push('# Değerler: seçilen Türkiye-maskesi hücrelerinin cos(enlem) ağırlıklı yıllık ortalaması (ERA5-Land, 0,1 derece hücre değerleri; istasyon verisi değildir)');
  L.push('# Normal dönem: 1991-2020');
  for (const it of items) L.push(`# ${it.code}: ${it.name}${it.season ? ' (' + it.season + ')' : ''}; birim: ${it.unit}; alan normali: ${Number.isFinite(it.r.normal) ? it.r.normal.toFixed(3) : ''}${it.r.trend ? `; eğilim ${it.r.from}-${it.r.to}: ${it.r.trend.perDecade.toFixed(4)} /10 yıl, p=${it.r.trend.p.toPrecision(3)}` : ''}`);
  L.push('# Oluşturulma: ' + stamp);
  L.push('# Bağlantı: ' + url);
  L.push(['yil', ...items.map(i => i.code)].join(','));
  years.forEach((y, k) => L.push([y, ...items.map(i => (Number.isFinite(i.r.series[k]) ? +i.r.series[k].toFixed(4) : ''))].join(',')));
  return L.join('\n') + '\n';
}

// ---------- bağlantı (URL) durumu ----------
const zz = n => (n < 0 ? -2 * n - 1 : 2 * n), unzz = n => (n % 2 ? -(n + 1) / 2 : n / 2);
export function simplifyPoly(pts, maxPts = 48) {
  const dp = (P, eps) => {
    if (P.length < 3) return P;
    const [x1, y1] = P[0], [x2, y2] = P[P.length - 1], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    let dm = 0, im = 0;
    for (let i = 1; i < P.length - 1; i++) { const d = Math.abs(dy * (P[i][0] - x1) - dx * (P[i][1] - y1)) / L; if (d > dm) { dm = d; im = i; } }
    if (dm <= eps) return [P[0], P[P.length - 1]];
    return dp(P.slice(0, im + 1), eps).slice(0, -1).concat(dp(P.slice(im), eps));
  };
  let eps = 0.01, out = pts;
  for (let k = 0; k < 20; k++) { out = dp(pts, eps); if (out.length <= maxPts) break; eps *= 1.6; }
  if (out.length < 3) out = pts.slice(0, 3);
  return out;
}
export function encodePoly(pts) {
  const q = pts.map(([x, y]) => [Math.round(x * 100), Math.round(y * 100)]), nums = [];
  q.forEach(([x, y], i) => { nums.push(i ? x - q[i - 1][0] : x, i ? y - q[i - 1][1] : y); });
  return nums.map(n => zz(n).toString(36)).join('_');
}
export function decodePoly(s) {
  const n = s.split('_').map(v => unzz(parseInt(v, 36))), pts = []; let x = 0, y = 0;
  for (let i = 0; i + 1 < n.length; i += 2) { x += n[i]; y += n[i + 1]; pts.push([x / 100, y / 100]); }
  return pts;
}
const r2 = v => String(+v.toFixed(2));
export function encodeState(s) {
  const q = new URLSearchParams(), a = s.area;
  if (a) {
    if (a.type === 'il') q.set('a', 'il:' + a.codes.join(','));
    else if (a.type === 'dd') q.set('a', 'dd:' + a.b.map(r2).join(','));
    else if (a.type === 'cg') q.set('a', 'cg:' + encodePoly(simplifyPoly(a.pts)));
    else if (a.type === 'nk') q.set('a', 'nk:' + [r2(a.lat), r2(a.lon), r2(a.km)].join(','));
    else if (a.type === 'tr') q.set('a', 'tr');
  }
  if (s.ind.length) q.set('g', s.ind.join(','));
  q.set('y', s.from + '-' + s.to);
  if (s.cmp) q.set('k', s.A.join('-') + ',' + s.B.join('-'));
  if (s.season && s.season !== 'yil') q.set('m', s.season);
  if (s.y26) q.set('c', '1');
  if (s.mapMode && s.mapMode !== 'egilim') q.set('h', s.mapMode);
  if (s.mapInd) q.set('hi', String(s.mapInd));
  return q.toString().replace(/%2C/gi, ',').replace(/%3A/gi, ':');
}
export function decodeState(str, base) {
  const q = new URLSearchParams(str), s = { ...base };
  const a = q.get('a');
  if (a) {
    const [t, v = ''] = [a.split(':')[0], a.slice(a.indexOf(':') + 1)];
    if (t === 'il') s.area = { type: 'il', codes: v.split(',').map(Number).filter(n => n >= 1 && n <= 81) };
    else if (t === 'dd') { const b = v.split(',').map(Number); if (b.length === 4 && b.every(Number.isFinite)) s.area = { type: 'dd', b }; }
    else if (t === 'cg') { const pts = decodePoly(v); if (pts.length >= 3) s.area = { type: 'cg', pts }; }
    else if (t === 'nk') { const [lat, lon, km] = v.split(',').map(Number); if ([lat, lon, km].every(Number.isFinite)) s.area = { type: 'nk', lat, lon, km }; }
    else if (t === 'tr') s.area = { type: 'tr' };
  }
  if (q.get('g')) s.ind = q.get('g').split(',').filter(Boolean).slice(0, 4);
  const y = (q.get('y') || '').match(/^(\d{4})-(\d{4})$/); if (y) { s.from = +y[1]; s.to = +y[2]; }
  if (q.has('k')) { const m = q.get('k').match(/^(\d{4})-(\d{4}),(\d{4})-(\d{4})$/); if (m) { s.cmp = true; s.A = [+m[1], +m[2]]; s.B = [+m[3], +m[4]]; } } else if (q.has('y')) s.cmp = false;
  if (q.get('m')) s.season = q.get('m');
  if (q.has('y')) s.y26 = q.get('c') === '1';
  if (q.get('h')) s.mapMode = q.get('h');
  if (q.get('hi')) s.mapInd = +q.get('hi') || 0;
  return s;
}
