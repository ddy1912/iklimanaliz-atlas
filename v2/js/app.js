import * as core from './core.js?v=5';
import { INDICES, GROUPS, MODES, THERMAL, THERMAL_STRESS } from './indices.js?v=5';
import { RAMPS, sequentialEdges, divergingEdges, classify, decimalsFor } from './colors.js?v=5';
import { createMap } from './map.js?v=5';
import { createChart, createMonthChart } from './chart.js?v=6';
import { supported as paketVar, loadPacked } from './paket.js?v=2';

const HERE = new URL('../', import.meta.url); // v2/ klasörü; sayfa kökten de yüklenebilir
const BASE = new URL('../veri/indisler/', HERE).href;
const TBASE = new URL('../veri/termal/', HERE).href;
const PBASE = new URL('../veri/yagis/', HERE).href;
const PCT_MIN = 10; // normalin yüzdesi: normali bu değerin (mm) altında olan hücreler boş bırakılır
const $ = id => document.getElementById(id);
const fmt = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v, d = 1) => { const r = +v.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), d); };
const fmtP = p => (p < 0.001 ? 'p < 0,001' : 'p = ' + fmt(p, p < 0.01 ? 4 : 3));
const slug = s => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[âî]/g, m => (m === 'â' ? 'a' : 'i')).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
const UNIT_ASCII = { 'saat': 'saat', 'gece': 'gece', 'gün': 'gun', '°C': 'C', '% gün': 'yuzde', '°C gün': 'C_gun', 'mm': 'mm', 'mm/gün': 'mm_gun', '%': 'yuzde' };
const PRIORITY = ['İstanbul', 'Ankara', 'İzmir', 'Diyarbakır', 'Samsun', 'Antalya', 'Erzurum', 'Van', 'Adana', 'Trabzon', 'Kırşehir', 'Bursa', 'Şanlıurfa', 'Muğla', 'Mersin', 'Konya', 'Sivas', 'Kayseri', 'Edirne', 'Eskişehir', 'Malatya', 'Kars', 'Gaziantep', 'Çanakkale'];
const PERIODS = ['1950-2025', '1981-2025'];
const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const dayTr = iso => { const [, m, d] = iso.split('-').map(Number); return d + ' ' + AY[m - 1]; };
// Türkçe ek: “14 Ara’a kadar” gibi kaynaştırma yapmamak için ek kullanılmaz: “1 Oca–14 Ara”

async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
async function getBuf(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }
// Yıllık dizi: önce sıkıştırılmış kopya (paket/<KOD>.ikz, bayt bayt aynı); tarayıcı desteklemiyorsa, dosya yoksa ya da sağlama tutmazsa özgün .bin
// Aylık kip: v2/js/aylik.js ve veri/aylik/ yalnız “Aylık” seçilince yüklenir; burada yalnız hangi göstergede olduğu bilinir.
const AY_KOD = new Set(['TMEAN', 'TXMEAN', 'TNMEAN', 'DTR', 'TR', 'TX30', 'TX35', 'FD', 'HDWN', 'PTOT', 'PRCPTOT', 'R1mm', 'R10mm', 'R20mm', 'Rx1day']);
const ayYok = k => /^(JJA|DJF|MAM|SON)_/.test(k) ? 'bu gösterge zaten mevsimlik.'
  : /^(TX|TN)[19]0p$|^R9/.test(k) ? 'persantil göstergeleri yalnız yıllık hesaplanır.'
    : /^(WSDI|CSDI|CWD|P_CDD|Rx5day)$/.test(k) ? 'ardışık gün serileri ay sınırında bölünür.'
      : k === 'SDII' ? 'kurak aylarda ıslak gün sayısı, ortalama şiddet için çok azdır.'
        : 'aylık dizi bu gösterge için henüz üretilmedi.';
const PAKET_V = 1;
async function getYearly(B, code, file) {
  if (paketVar()) { try { return await loadPacked(B + 'paket/' + code + '.ikz?v=' + PAKET_V); } catch (e) { console.warn('sıkıştırılmış dosya kullanılamadı, .bin yükleniyor:', code, e); } }
  return getBuf(B + file);
}

(async function main() {
  let meta, cells, provOf, geo, iller;
  try {
    let cb, pb;
    [meta, cb, pb, geo, iller] = await Promise.all([getJSON(BASE + 'meta.json'), getBuf(BASE + 'cells.bin'), getBuf(BASE + 'province_of_cell.bin'), getJSON(new URL('data/geo.json', HERE).href), getJSON(new URL('data/iller.json', HERE).href)]);
    cells = core.parseCells(cb); provOf = core.parseProvinces(pb, cells.N);
  } catch (e) { console.error(e); $('bildirim').textContent = 'Veri dosyaları açılamadı. Sayfayı yenileyin; sorun sürerse güncel atlasa gidin.'; return; }
  let tmeta = null;
  try { tmeta = await getJSON(TBASE + 'meta.json'); } catch (e) { console.warn('termal meta yok', e); }
  let pmeta = null; // yağış paketi (veri/yagis/): yoksa ya da uyumsuzsa yağış göstergeleri gizlenir
  try { pmeta = await getJSON(PBASE + 'meta.json'); if (pmeta.ncells !== cells.N || pmeta.years.n !== meta.years.n || pmeta.years.first !== meta.years.first) { console.warn('yağış paketi uyumsuz'); pmeta = null; } } catch (e) { console.warn('yağış meta yok', e); }
  const kodu = k => (INDICES[k].kod || k); // gösterilen ETCCDI kodu (P_CDD → CDD)
  const metaOf = k => (INDICES[k] && INDICES[k].yagis ? pmeta && pmeta.indices[k] : meta.indices[k]);
  const rootOf = k => (INDICES[k].yagis ? pmeta : meta);
  const N = cells.N, Y0 = meta.years.first, Y1 = meta.years.last, NY = meta.years.n;
  // ---- güncel yıl (yıl içi, kesin değil): günlük işlem hattı veri/indisler/guncel/ altına yazar; yoksa atlas 1950–2025 çalışır
  let mcur = null;
  try {
    const r = await fetch(BASE + 'guncel/meta_cur.json', { cache: 'no-cache' });
    if (r.ok) { const j = await r.json(); if (j.year === Y1 + 1 && j.ncells === N && j.through) mcur = j; }
  } catch (e) { /* güncel yıl yok */ }
  const YC = mcur ? mcur.year : 0, YMAX = mcur ? YC : Y1;
  const curSpan = mcur ? '1 Oca–' + dayTr(mcur.through) : '';
  const curShort = mcur ? YC + ' · ' + curSpan + (mcur.partial ? ', kesin değil' : '') : '';
  const maskList = core.maskCells(cells);
  const provCells = iller.map(() => []);
  for (const c of maskList) provCells[provOf[c]].push(c);
  const provSlug = iller.map(i => slug(i.ad));

  // ---- durum + adres ----
  const q = new URLSearchParams(location.search);
  const st = {
    g: (THERMAL[q.get('g')] || (INDICES[q.get('g')] && metaOf(q.get('g')))) ? q.get('g') : 'TMEAN',
    pc: q.get('pc') === '1',
    tp: 'ay', tl: 6, ty: 2025,
    m: MODES.some(m => m.id === q.get('m')) ? q.get('m') : 'anomali',
    y: Math.max(Y0, Math.min(Y1 + 1, +q.get('y') || Y1)),
    d: PERIODS.includes(q.get('d')) ? q.get('d') : '1981-2025',
    a: Math.max(Y0, Math.min(Y1 - 29, +q.get('a') || 1961)), b: Math.max(Y0, Math.min(Y1 - 29, +q.get('b') || 1996)),
    nb: q.get('nb') === '1', cell: -1, il: -1,
    ay: +q.get('ay') >= 1 && +q.get('ay') <= 12 ? Math.floor(+q.get('ay')) : 0, // 0 = yıllık, 1–12 = takvim ayı
  };
  { // termal dönem: t=2025-07 (ay) | 2025-yil | 2025-jja
    const mt = /^(2025|2026)-(\d\d|yil|jja)$/.exec(q.get('t') || '');
    if (mt) { st.ty = +mt[1]; if (mt[2] === 'yil' || mt[2] === 'jja') st.tp = mt[2]; else if (+mt[2] >= 1 && +mt[2] <= 12) st.tl = (st.ty - 2025) * 12 + +mt[2] - 1; }
  }
  if (q.get('il') && provSlug.includes(q.get('il'))) st.il = provSlug.indexOf(q.get('il'));
  else if (q.get('h') != null && +q.get('h') >= 0 && +q.get('h') < N) st.cell = +q.get('h');
  else st.cell = core.cellAt(cells, 32.9, 39.9); // Ankara
  const isTh = () => !!THERMAL[st.g];
  const isP = () => !!INDICES[st.g].yagis;
  let A = null, acur = null; // aylık modül (aylik.js) ve varsa güncel yılın tamamlanmış ayları
  const isAy = () => st.ay > 0 && AY_KOD.has(st.g);
  const IN = () => (isAy() && A ? A.IND[st.g] : INDICES[st.g]); // geçerli kipin gösterge tanımı
  const yc = () => (isAy() ? (acur ? acur.year : 0) : YC);
  const pcOn = () => st.pc && st.m === 'anomali' && isP() && IN().toplam;
  const yMaxNow = () => (isAy() ? (acur && acur.months[isP() ? 'yagis' : 'indisler'].includes(st.ay) ? acur.year : Y1) : isP() ? Y1 : YMAX);
  const yT = y => (isAy() ? AYLAR[st.ay - 1] + ' ' + y : String(y)); // “2025” ya da “Temmuz 2025”
  const curT = () => (isAy() ? yT(yc()) + ', kesin değil' : curShort);
  const tdecN = () => (isP() ? IN().tdec : 2);
  const pctTxt = (v, n) => (isP() && IN().toplam && n >= PCT_MIN && Number.isFinite(v) ? ' · normale oranı %' + fmt(v / n * 100, 0) : '');
  const thMY = L => ({ y: core.TH_Y0 + Math.floor(L / 12), m: L % 12 + 1 });
  const thPer = () => (st.tp === 'ay' ? { k: 'ay', ...thMY(st.tl) } : { k: st.tp, y: st.ty });
  const thThrough = (tmeta && tmeta.data_through_local_date) || '2026-12-14';
  const thPart = per => per.y === +thThrough.slice(0, 4) && (per.k === 'yil' || (per.k === 'ay' && per.m === +thThrough.slice(5, 7)));
  const thPartTxt = '1–' + dayTr(thThrough) + ', kesin değil';
  const thName = per => per.k === 'ay' ? AYLAR[per.m - 1] + ' ' + per.y : per.k === 'yil' ? per.y + ' yıllık' : per.y + ' yazı (HAZ–AĞU)';
  const thNameP = per => thName(per) + (thPart(per) ? ' (' + thPartTxt + ')' : '');
  const thUnit = () => THERMAL[st.g].birim;
  const thDec = areaMode => (THERMAL[st.g].birim === '°C' || areaMode ? 1 : 0);
  function normTh() { if (THERMAL[st.g] && THERMAL[st.g].jja === 'file' && st.tp === 'yil') st.tp = 'jja'; }
  function syncUrl() {
    const p = new URLSearchParams({ g: st.g });
    if (isTh()) { normTh(); p.set('t', st.tp === 'ay' ? thPer().y + '-' + String(thPer().m).padStart(2, '0') : st.ty + '-' + st.tp); }
    else p.set('m', st.m);
    if (isAy()) p.set('ay', st.ay);
    if (isTh()) { /* mod yok */ } else if (st.m === 'yil' || st.m === 'anomali') p.set('y', st.y);
    if (pcOn()) p.set('pc', 1);
    if (st.m === 'egilim') p.set('d', st.d);
    if (st.m === 'fark') { p.set('a', st.a); p.set('b', st.b); }
    if (st.nb) p.set('nb', 1);
    if (st.il >= 0) p.set('il', provSlug[st.il]); else if (st.cell >= 0) p.set('h', st.cell);
    history.replaceState(null, '', '?' + p);
  }

  // ---- gösterge verisi (tembel) ----
  const cache = new Map();
  const getCur = code => { // güncel yıl dosyaları isteğe bağlıdır: hata olursa atlas 1950–2025 ile çalışır
    const e = mcur && mcur.indices[code]; if (!e) return Promise.resolve(null);
    const v = '?v=' + encodeURIComponent(mcur.generated_utc || mcur.through);
    return Promise.all([getBuf(BASE + 'guncel/' + code + '_cur.bin' + v), getBuf(BASE + 'guncel/' + code + '_cur_normal.bin' + v)])
      .then(([data, normal]) => core.parseCur(mcur, e, { data, normal }, N)).catch(err => { console.warn('güncel yıl dosyası yok', code, err); return null; });
  };
  const getIndex = code => {
    if (!cache.has(code)) {
      const e = metaOf(code), B = INDICES[code].yagis ? PBASE : BASE;
      cache.set(code, Promise.all([getYearly(B, code, e.file), getBuf(B + e.normal_file), getBuf(B + e.trend_file), getCur(code)])
        .then(([data, normal, trend, cu]) => { const ix = core.parseIndex(e, rootOf(code), { data, normal, trend }, N); ix.cur = cu; return ix; })
        .catch(err => { cache.delete(code); throw err; }));
    }
    return cache.get(code);
  };

  const ayCache = new Map();
  const getAylik = async (code, ay) => {
    if (!A) A = await import('./aylik.js?v=1');
    acur = (await A.getMeta()).cur;
    const k = code + '|' + ay;
    if (!ayCache.has(k)) {
      if (ayCache.size > 24) ayCache.delete(ayCache.keys().next().value); // telefon belleği: en çok 25 dosya (≈ 1,7 MB)
      ayCache.set(k, A.getAy(code, ay, cells).catch(err => { ayCache.delete(k); throw err; }));
    }
    return ayCache.get(k);
  };

  // ---- denetimleri kur ----
  const selG = $('gosterge');
  for (const g of GROUPS) {
    const og = document.createElement('optgroup'); og.label = g.ad;
    for (const k of g.kodlar) { if (!metaOf(k) && !THERMAL[k]) continue; const o = new Option(INDICES[k].ad + (THERMAL[k] ? '' : ' (' + kodu(k).replace('_', ' ') + ')') + ' · ' + INDICES[k].birim, k); og.append(o); }
    if (og.children.length) selG.append(og);
  }
  selG.value = st.g;
  $('termAy').max = 23;
  AYLAR.forEach((a, i) => $('ay').append(new Option(a, i + 1)));
  $('modlar').innerHTML = MODES.map(m => `<button type="button" data-m="${m.id}" aria-pressed="false">${m.ad}</button>`).join('');
  const yrOpts = Array.from({ length: Y1 - 29 - Y0 + 1 }, (_, i) => Y0 + i);
  for (const [id, v] of [['donemA', st.a], ['donemB', st.b]]) { const s = $(id); for (const y of yrOpts) s.append(new Option(y + '–' + (y + 29), y)); s.value = v; }
  const ilSel = $('ilSec'); ilSel.append(new Option('İl seçin…', ''));
  iller.forEach((il, i) => ilSel.append(new Option(il.ad, i)));
  $('itme').innerHTML = [['K', 'Kuzeye', 'M7 2l5 6H2z'], ['G', 'Güneye', 'M7 12L2 6h10z'], ['B', 'Batıya', 'M2 7l6-5v10z'], ['D', 'Doğuya', 'M12 7L6 2v10z']].map(([k, a, d]) => `<button type="button" data-k="${k}" aria-label="${a} bir hücre"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg></button>`).join('');
  $('uyari1').textContent = 'Yeniden analiz hücresi, istasyon ölçümü değildir.';
  $('yil').max = YMAX;
  if (mcur) {
    $('curBilgi').hidden = isTh();
    $('curBilgi').innerHTML = `<b>${YC}</b> yılın <b>${curSpan}</b> dönemini kapsar${mcur.partial ? ' ve her gün güncellenir; yıl bitmediği için kesin değildir' : ''}. Yıl ve Anomali görünümlerinin son basamağıdır; anomali, 1991–2020’nin <b>aynı takvim penceresindeki</b> ortalamasına göredir. Normal, eğilim ve dönem farkı yalnızca 1950–2025 verisinden hesaplanır.`;
  }
  const isCur = y => (isAy() ? y > Y1 : mcur != null && y === YC && !isP());

  // ---- harita ----
  const labels = iller.map(i => ({ name: i.ad, lon: i.lon, lat: i.lat, rank: PRIORITY.indexOf(i.ad) + 1 || 99 }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'tr'));
  let cur = null; // geçerli katman: {vals, sig, edges, dec, palette}
  const mapApi = createMap($('map'), {
    geo, cells, labels, reliefUrl: new URL('assets/relief.webp?v=1', HERE).href,
    tipText: c => {
      const place = cells.mask[c] ? iller[provOf[c]].ad : 'Türkiye dışı';
      return place + ' · ' + latlon(c) + ' · ' + (cur ? valueText(c) : '');
    },
    onPick: c => { selectCell(c); },
    onMiss: () => { $('bildirim').textContent = 'Bu konumda veri yok. Türkiye içinde bir kara hücresi seçin.'; },
  });
  const latlon = c => fmt(cells.lat[c], 1) + '° K ' + fmt(cells.lon[c], 1) + '° D';
  function valueText(c) {
    const v = cur.vals[c], ind = IN(); if (v !== v) return isAy() && st.m === 'egilim' ? 'eğilim tanımsız' : 'veri yok';
    if (isTh()) return fmt(v, cur.dec) + ' ' + ind.birim;
    if (st.m === 'egilim') return sgn(v, cur.dec) + ' ' + ind.birim + ' / 10 yıl' + (cur.sig[c] === 1 ? '' : ' (anlamlı değil)');
    if (st.m === 'anomali' && pcOn()) return sgn(v, cur.dec) + ' % (normale göre)';
    if (st.m === 'anomali' || st.m === 'fark') return sgn(v, cur.dec) + ' ' + ind.birim;
    return fmt(v, cur.dec) + ' ' + ind.birim;
  }

  // ---- alan hesabı ----
  const edgeCache = new Map();
  function field(ix) {
    const v = new Float32Array(N); let sig = null;
    const y = st.y - Y0, cu = isCur(st.y) ? ix.cur : null;
    if ((st.m === 'yil' || st.m === 'anomali') && isCur(st.y)) {
      for (let c = 0; c < N; c++) v[c] = cu ? (st.m === 'yil' ? core.curValueAt(cu, c) : core.curValueAt(cu, c) - core.curNormalAt(cu, c)) : NaN;
    }
    else if (st.m === 'yil') for (let c = 0; c < N; c++) v[c] = core.valueAt(ix, y, c);
    else if (st.m === 'anomali') for (let c = 0; c < N; c++) { const n = core.normalAt(ix, c), x = core.valueAt(ix, y, c); v[c] = pcOn() ? (n >= PCT_MIN ? (x - n) / n * 100 : NaN) : x - n; }
    else if (st.m === 'normal') for (let c = 0; c < N; c++) v[c] = core.normalAt(ix, c);
    else if (st.m === 'egilim') { const t = ix.trend[st.d]; sig = t.fdr; for (let c = 0; c < N; c++) v[c] = core.slopeAt(ix, st.d, c); }
    else for (let c = 0; c < N; c++) v[c] = core.windowMean(ix, c, st.b, st.b + 29) - core.windowMean(ix, c, st.a, st.a + 29);
    return { v, sig };
  }
  function pooled(ix) { // renk sınırları için: yıllar boyunca (her 3. yıl) Türkiye hücreleri
    const out = [];
    const add = f => { for (const c of maskList) { const x = f(c); if (x === x) out.push(x); } };
    if (st.m === 'yil') for (let y = 0; y < NY; y += 3) add(c => core.valueAt(ix, y, c));
    else if (st.m === 'anomali') for (let y = 0; y < NY; y += 3) add(c => { const n = core.normalAt(ix, c), x = core.valueAt(ix, y, c); return pcOn() ? (n >= PCT_MIN ? (x - n) / n * 100 : NaN) : x - n; });
    return out;
  }
  function layerFor(ix) {
    const { v, sig } = field(ix), ind = IN(), diverging = st.m === 'anomali' || st.m === 'egilim' || st.m === 'fark';
    const key = [st.g, st.m, st.d, st.a, st.b, pcOn()].join('|');
    let edges = isAy() ? A.sinirlar(st.g, st.m, pcOn()) : edgeCache.get(key); // aylıkta sınırlar sabit: 12 ayda aynı renk aynı değer
    if (!edges) {
      let vals = pooled(ix); if (!vals.length) { vals = []; for (const c of maskList) if (v[c] === v[c]) vals.push(v[c]); }
      edges = vals.length ? (diverging ? divergingEdges(vals) : sequentialEdges(vals, ind.birim === 'gün')) : [0];
      edgeCache.set(key, edges);
    }
    const edec = decimalsFor(edges), dec = isAy() ? Math.max(edec, st.m === 'egilim' ? 2 : pcOn() || (st.m === 'yil' && ind.birim === 'gün') ? 0 : 1) : edec, cls = new Uint8Array(N); classify(v, edges, cls);
    let pal;
    if (diverging) { pal = [...(isP() ? RAMPS.divP : RAMPS.div)]; if (ind.dir < 0) pal.reverse(); }
    else { const r = RAMPS[ind.ramp], k = edges.length + 1; pal = Array.from({ length: k }, (_, i) => r[Math.round(i * (r.length - 1) / Math.max(1, k - 1))]); }
    return { vals: v, sig, cls, edges, dec, edec, palette: pal, diverging };
  }

  // ---- yazılar ----
  const modeTitle = () => {
    const ind = IN(), u = ind.birim, yon = isP() ? 'Mavi-yeşil normalden ıslak, kahverengi normalden kurak yöndür.' : 'Kırmızı her zaman ısınma yönüdür.';
    if (isTh()) { const per = thPer(); return [ind.ad + ', ' + thName(per), u + ' · ' + ind.tanim + (thPart(per) ? ' Dönem ' + thPartTxt + '; yalnızca eldeki günleri sayar.' : '')]; }
    if (isAy()) {
      const ay = AYLAR[st.ay - 1], cu = isCur(st.y);
      switch (st.m) {
        case 'yil': return [ind.ad + ', ' + yT(st.y), u + ' · aylık değer' + (cu ? '; ön veri, kesin değil' : '') + ' · renk sınırları 12 ayda aynı'];
        case 'anomali': return pcOn() ? [ind.ad + ', ' + yT(st.y) + ' anomalisi (normalin yüzdesi)', '% · (ay − normal) / normal · 1991–2020 ' + ay + ' normali ' + PCT_MIN + ' mm’nin altındaki hücreler boş. ' + yon]
          : [ind.ad + ', ' + yT(st.y) + ' anomalisi', u + ' · 1991–2020 ' + ay + ' normalinden fark' + (cu ? '; ön veri, kesin değil' : '') + '. ' + yon];
        case 'normal': return [ind.ad + ', ' + ay + ', 1991–2020 normali', u + ' · otuz ' + ay + ' ayının ortalaması · renk sınırları 12 ayda aynı'];
        case 'egilim': return [ind.ad + ', ' + ay + ' eğilimi, ' + st.d.replace('-', '–'), u + ' / 10 yıl · Sen eğimi. Soluk ve noktalı hücrelerde eğilim anlamlı değil (FDR).'];
        default: return [ind.ad + ', ' + ay + ', ' + st.b + '–' + (st.b + 29) + ' eksi ' + st.a + '–' + (st.a + 29), u + ' · iki otuz yıllık ortalamanın farkı. ' + yon];
      }
    }
    switch (st.m) {
      case 'yil': return isCur(st.y) ? [ind.ad + ', ' + curShort, u + ' · yıl başından bugüne değer; kesin değil, yıllık değerlerle doğrudan karşılaştırılamaz'] : [ind.ad + ', ' + st.y, u + ' · yıllık değer'];
      case 'anomali': if (pcOn()) return [ind.ad + ', ' + st.y + ' anomalisi (normalin yüzdesi)', '% · (yıl − normal) / normal · 1991–2020 normali ' + PCT_MIN + ' mm’nin altındaki hücreler boş. ' + yon];
        return isCur(st.y) ? [ind.ad + ', ' + curShort + ' anomalisi', u + ' · 1991–2020’nin aynı takvim penceresindeki ortalamasından fark. Kırmızı her zaman ısınma yönüdür.'] : [ind.ad + ', ' + st.y + ' anomalisi', u + ' · 1991–2020 normalinden fark. ' + yon];
      case 'normal': return [ind.ad + ', 1991–2020 normali', u + ' · otuz yıllık ortalama'];
      case 'egilim': return [ind.ad + ', eğilim ' + st.d.replace('-', '–'), u + ' / 10 yıl · Sen eğimi. Soluk ve noktalı hücrelerde eğilim anlamlı değil (FDR).'];
      default: return [ind.ad + ', ' + st.b + '–' + (st.b + 29) + ' eksi ' + st.a + '–' + (st.a + 29), u + ' · iki otuz yıllık ortalamanın farkı. ' + yon];
    }
  };
  function renderLegend() {
    const L = cur, [t, s] = modeTitle(), n = L.palette.length;
    let h = `<div class="lg-title"><b>${t}</b><span>${s}</span></div><div class="lg-bar" style="grid-template-columns:repeat(${n},1fr)">` + L.palette.map(c => `<i style="background:${c}"></i>`).join('') + '</div><div class="lg-ticks">';
    $('legend').innerHTML = h + '</div>'; // çubuğun gerçek genişliği ölçülür (masaüstünde şeridin sağ sütunu)
    const skip = $('legend').querySelector('.lg-bar').clientWidth / n < 40 ? 2 : 1;
    L.edges.forEach((e, k) => { if (k % skip === 0 || skip === 1) h += `<span style="left:${(k + 1) / n * 100}%">${fmtEdge(e, L)}</span>`; });
    h += '</div>';
    let extra = '<span class="lg-x"><i class="miss"></i>' + (isAy() && st.m === 'egilim' ? 'Eğilim tanımsız: 10’dan az yıl farklı' : 'Veri yok') + '</span>';
    if (st.m === 'egilim' && !isTh()) extra += '<span class="lg-x"><i class="weak"></i>Eğilim anlamlı değil (FDR, α = 0,10)</span>';
    if (st.nb) extra += '<span class="lg-x">Komşu ülkeler soluk</span>';
    $('legend').innerHTML = h + '<div class="lg-extra">' + extra + '</div>';
  }
  const fmtEdge = (e, L) => { const d = L.edec ?? L.dec; return L.diverging ? sgn(e, d) : fmt(e, d); };

  // ---- seçim ve panel ----
  const model = () => {
    const ind = IN();
    return st.il >= 0 ? { kind: 'il', list: provCells[st.il] } : { kind: 'cell', c: st.cell, ind };
  };
  const nearestCap = c => { let b = 0, bd = 1e9; iller.forEach((il, i) => { const d = core.distKm(cells.lat[c], cells.lon[c], il.lat, il.lon); if (d < bd) { bd = d; b = i; } }); return { i: b, km: bd }; };

  const chartSel = createChart($('grafik'), { height: 230, onHover: y => hoverReadout(y, 'sel'), onPick: y => pickYear(y) });
  const chartTr = createChart($('sGrafik'), { height: 230, compact: true, onHover: y => hoverReadout(y, 'tr'), onPick: y => pickYear(y) });
  const store = { sel: null, tr: null };

  function pickYear(y) { if (st.m === 'yil' || st.m === 'anomali') { st.y = y; $('yil').value = y; refresh(); } }
  function hoverReadout(y, which) {
    const o = store[which]; if (!o) return;
    const yy = y ?? ((st.m === 'yil' || st.m === 'anomali') ? st.y : null), el = $(which === 'sel' ? 'okuma' : 'sOkuma');
    if (yy == null) { el.textContent = o.idle; return; }
    const ind = IN();
    if (isCur(yy)) {
      const c = o.cur;
      el.textContent = c && Number.isFinite(c.value) ? curT() + ': ' + fmt(c.value, o.dec) + ' ' + ind.birim + (Number.isFinite(c.normal) ? ' · aynı dönemin normalinden ' + sgn(c.value - c.normal, o.decN) : '') : curT() + ': veri yok';
      return;
    }
    const v = o.values[yy - Y0];
    el.textContent = Number.isFinite(v) ? yT(yy) + ': ' + fmt(v, o.dec) + ' ' + ind.birim + (Number.isFinite(o.normal) ? ' · normalden ' + sgn(v - o.normal, o.decN) : '') : yT(yy) + ': veri yok';
  }

  const seyrek = xs => { const d = decFor(IN(), true), m = new Map(); let n = 0, k = 0; for (const x of xs) if (Number.isFinite(x)) { const t = x.toFixed(d); n++; m.set(t, (m.get(t) || 0) + 1); k = Math.max(k, m.get(t)); } return n - k < 10; };
  function trendInfo(series, ix, cellId, areaMode) {
    const years = core.yearsOf(ix), out = [];
    for (const per of PERIODS) {
      const [a, b] = per.split('-').map(Number), ts = [], xs = [];
      years.forEach((y, i) => { if (y >= a && y <= b) { ts.push(y); xs.push(series[i]); } });
      // aylık: dönemde en sık değerden farklı 10'dan az yıl varsa eğilim tanımsızdır (dosyadaki kuralla aynı; alan ortalamasında gösterim basamağında)
      if (isAy() && (areaMode ? seyrek(xs) : ix.trend[per].p[cellId] === 255)) { out.push({ per, a, b, none: true, seyrek: true }); continue; }
      const r = core.senMK(ts, xs);
      if (!r) { out.push({ per, a, b, none: true }); continue; }
      const o = { per, a, b, slope: r.slope, intercept: r.intercept, lo: r.lo, hi: r.hi, p: r.p, from: ts[0], to: ts[ts.length - 1] };
      if (!areaMode) { // hücre: dosyadaki Sen eğimi, p ve FDR işareti
        const t = ix.trend[per]; o.slope10 = core.slopeAt(ix, per, cellId); o.p = t.p[cellId] === 255 ? NaN : t.p[cellId] / 254; o.fdr = t.fdr[cellId];
      } else o.slope10 = r.slope * 10;
      o.lo10 = r.lo * 10; o.hi10 = r.hi * 10;
      out.push(o);
    }
    return out;
  }
  function trendHTML(tr, ind, areaMode) {
    const dec = tdecN(), u = ind.birim + ' / 10 yıl';
    return tr.map(t => {
      if (t.seyrek) return `<p><b>${t.per.replace('-', '–')}</b> Eğilim tanımsız: ${AYLAR[st.ay - 1]} ayında değer yılların neredeyse hepsinde aynı.</p>`;
      if (t.none) return `<p><b>${t.per.replace('-', '–')}</b> Eğilim hesaplanamadı (yeterli veri yok).</p>`;
      const dir = t.slope10 > 0 ? 'artış' : t.slope10 < 0 || !isAy() ? 'azalış' : 'değişim'; let w;
      if (!areaMode) {
        if (t.fdr === 1) w = `Anlamlı ${dir}. Alan anlamlılığı sınaması (FDR, α = 0,10) geçildi.` + (isAy() && t.slope10 === 0 ? ' Yılların çoğunda değer aynı olduğu için Sen eğimi sıfırdır.' : '');
        else if (t.fdr === 0) w = `Anlamlı değil (${fmtP(t.p)}).`;
        else w = 'Sınanamadı: seri neredeyse sabit.';
      } else w = t.p < 0.05 ? `Anlamlı ${dir} (${fmtP(t.p)}).` : `Anlamlı değil (${fmtP(t.p)}).`;
      return `<p><b>${t.per.replace('-', '–')}</b> <span class="sl">${sgn(t.slope10, dec)} ${u}</span> <span class="ci">%90 aralığı ${sgn(t.lo10, dec)} … ${sgn(t.hi10, dec)}</span>${w}</p>`;
    }).join('');
  }
  function buildModel(ix, series, normal, tr, dec, areaMode, cur) {
    const ind = IN(), years = core.yearsOf(ix);
    const vals = Array.from(series).filter(Number.isFinite);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const yHi = years[Array.from(series).indexOf(hi)], yLo = years[Array.from(series).indexOf(lo)];
    const sel = (st.m === 'yil' || st.m === 'anomali') ? st.y : null;
    const extra = cur ? { year: yc(), value: cur.value, normal: cur.normal, label: curT() } : null;
    const aria = `${ind.ad}, ${Y0}–${Y1} ${isAy() ? AYLAR[st.ay - 1] + ' serisi' : 'yıllık seri'}. En düşük ${fmt(lo, dec)} ${ind.birim} (${yLo}), en yüksek ${fmt(hi, dec)} ${ind.birim} (${yHi}).` + tr.filter(t => !t.none).map(t => ` ${t.per.replace('-', '–')} eğilimi ${sgn(t.slope10, tdecN())} ${ind.birim} / 10 yıl.`).join('') + (extra && Number.isFinite(extra.value) ? ` Son çubuk ${curT()}: ${fmt(extra.value, dec)} ${ind.birim}.` : '');
    return {
      colors: isP() ? { up: '#35978f', down: '#a6611a' } : null, zeroFloor: ind.birim !== '°C', years, values: series, extra, normal, run: core.runningMean(series, 10), dir: ind.dir, dec, sel, aria,
      trends: tr.filter(t => !t.none).map((t, i) => ({ from: t.from, to: t.to, slope: t.slope, intercept: t.intercept, dash: i ? '' : '7 4' })),
      idle: sel != null ? '' : 'Grafikte bir yılın üzerine gelin.', stats: { lo, hi, yLo, yHi },
    };
  }
  const decNFor = (ind, areaMode, dec) => (isAy() && ind.birim !== '°C' ? Math.max(1, dec) : dec); // aylık normal ve fark: küçük sayılar yuvarlanınca kaybolmasın
  const decFor = (ind, areaMode) => ind.yagis ? (areaMode ? ind.decA : ind.dec) : ind.birim === '°C gün' ? 0 : ind.birim === 'gün' ? (areaMode ? 1 : 0) : 1;

  function renderPanel(ix) {
    const ind = IN(), m = model();
    let series, normal, areaMode = m.kind === 'il', tr, title, sub;
    if (m.kind === 'il') {
      series = core.areaSeries(ix, cells, m.list); normal = core.areaNormal(ix, cells, m.list);
      title = iller[st.il].ad + ' (il ortalaması)'; sub = `${m.list.length} hücrenin enlem (cos) ağırlıklı ortalaması · il çokgenine düşen Türkiye hücreleri`;
    } else {
      const c = m.c; series = core.cellSeries(ix, c); normal = core.normalAt(ix, c);
      const cap = nearestCap(c);
      title = 'Hücre ' + latlon(c);
      sub = (cells.mask[c] ? iller[provOf[c]].ad + ' ili' : 'Türkiye dışı hücre') + ' · en yakın il merkezi ' + iller[cap.i].ad + ', ' + fmt(cap.km, 0) + ' km';
    }
    const dec = decFor(ind, areaMode), decN = decNFor(ind, areaMode, dec);
    tr = trendInfo(series, ix, m.c, areaMode);
    let curP = null;
    if (ix.cur) curP = m.kind === 'il' ? core.areaCur(ix.cur, cells, m.list) : { value: core.curValueAt(ix.cur, m.c), normal: core.curNormalAt(ix.cur, m.c) };
    const md = buildModel(ix, series, normal, tr, dec, areaMode, curP);
    $('pBaslik').textContent = title; $('pAlt').textContent = sub; $('pGovde').hidden = false;
    const yi = st.y - Y0, cs = isCur(st.y), vSel = cs ? (curP ? curP.value : NaN) : series[yi], nSel = cs ? (curP ? curP.normal : NaN) : normal;
    const { lo, hi, yLo, yHi } = md.stats;
    $('anahtar').innerHTML = row((isAy() ? AYLAR[st.ay - 1] + ' normali' : 'Normal') + ' 1991–2020', Number.isFinite(normal) ? fmt(normal, decN) + ' ' + ind.birim : 'yok')
      + (cs ? row(curT(), Number.isFinite(vSel) ? fmt(vSel, dec) + ' ' + ind.birim + (Number.isFinite(nSel) ? `<small>aynı dönemin normali ${fmt(nSel, decN)}; fark ${sgn(vSel - nSel, decN)}</small>` : '') : 'veri yok')
        : row(isAy() ? yT(st.y) : st.y + ' değeri', Number.isFinite(vSel) ? fmt(vSel, dec) + ' ' + ind.birim + (Number.isFinite(nSel) ? `<small>normalden ${sgn(vSel - nSel, decN)}${pctTxt(vSel, nSel)}</small>` : '') : 'veri yok'))
      + row('En yüksek', fmt(hi, dec) + ' ' + ind.birim + `<small>${yHi}${mcur ? ' · 1950–2025' : ''}</small>`) + row('En düşük', fmt(lo, dec) + ' ' + ind.birim + `<small>${yLo}${mcur ? ' · 1950–2025' : ''}</small>`);
    store.sel = { values: series, normal, dec, decN, cur: curP, idle: (md.sel != null ? '' : md.idle) };
    chartSel.update(md);
    hoverReadout(null, 'sel');
    $('grafikAnahtar').innerHTML = chartKey(ind, !!curP);
    $('egilimler').innerHTML = trendHTML(tr, ind, areaMode);
    $('csv').onclick = () => downloadCsv(ix, series, normal, m, curP);
    const btn = $('ilBtn');
    if (m.kind === 'cell' && cells.mask[m.c]) { btn.hidden = false; btn.textContent = iller[provOf[m.c]].ad + ' il özetini göster'; btn.onclick = () => selectProvince(provOf[m.c]); }
    else if (m.kind === 'il') { btn.hidden = false; btn.textContent = 'Hücre seçimine dön'; btn.onclick = () => { selectCell(core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) >= 0 ? core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) : provCells[st.il][0]); }; }
    else btn.hidden = true;
    $('itme').hidden = m.kind !== 'cell';
    $('uyari1').textContent = m.kind === 'il' ? 'İl ortalaması, il çokgenine düşen yeniden analiz hücrelerinin ağırlıklı ortalamasıdır; istasyon ölçümü değildir.' : 'Yeniden analiz hücresi, istasyon ölçümü değildir.';
  }
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const chartKey = (ind, part) => ind.yagis ? [['k-norm', 'normal 1991–2020'], ['k-wet', ind.dir > 0 ? 'normalin üstü (daha ıslak)' : 'normalin altı (daha ıslak)'], ['k-dry', ind.dir > 0 ? 'normalin altı (daha kurak)' : 'normalin üstü (daha kurak)'], ['k-run', '10 yıllık ortalama'], ['k-t1', 'Sen eğimi 1950–2025'], ['k-t2', 'Sen eğimi 1981–2025']].map(([c, t]) => `<span class="ki"><span class="k ${c}"></span>${t}</span>`).join('') : [['k-norm', 'normal 1991–2020'], ['k-warm', ind.dir > 0 ? 'normalin üstü' : 'normalin üstü (daha soğuk)'], ['k-cold', ind.dir > 0 ? 'normalin altı' : 'normalin altı (daha sıcak)'], ['k-run', '10 yıllık ortalama'], ['k-t1', 'Sen eğimi 1950–2025'], ['k-t2', 'Sen eğimi 1981–2025']].concat(part ? [['k-part', isAy() ? 'taralı: ' + curT() : 'taralı: yıl içi (taban: aynı dönemin normali)']] : []).map(([c, t]) => `<span class="ki"><span class="k ${c}"></span>${t}</span>`).join('');

  function renderStrip(ix) {
    const ind = IN(), dec = decFor(ind, true), decN = decNFor(ind, true, dec);
    const series = core.areaSeries(ix, cells, maskList), normal = core.areaNormal(ix, cells, maskList);
    const curA = ix.cur ? core.areaCur(ix.cur, cells, maskList) : null;
    const tr = trendInfo(series, ix, -1, true), md = buildModel(ix, series, normal, tr, dec, true, curA);
    store.tr = { values: series, normal, dec, decN, cur: curA, idle: md.sel != null ? '' : md.idle };
    chartTr.update(md); hoverReadout(null, 'tr');
    $('sBaslik').textContent = 'Türkiye ortalaması: ' + ind.ad + (isAy() ? ', ' + AYLAR[st.ay - 1] : '');
    $('sAlt').textContent = `${fmt(maskList.length, 0).replace(/,/g, '.')} hücrenin enlem ağırlıklı ortalaması · ${ind.birim}`;
    const yi = st.y - Y0, cs = isCur(st.y), v = cs ? (curA ? curA.value : NaN) : series[yi], nv = cs ? (curA ? curA.normal : NaN) : normal;
    let h = row((isAy() ? AYLAR[st.ay - 1] + ' normali' : 'Normal') + ' 1991–2020', fmt(normal, decN) + ' ' + ind.birim)
      + (cs ? row(curT(), Number.isFinite(v) ? fmt(v, dec) + ' ' + ind.birim + `<small>aynı dönemin normali ${fmt(nv, decN)}; fark ${sgn(v - nv, decN)}</small>` : 'veri yok')
        : row(isAy() ? yT(st.y) : st.y + ' değeri', Number.isFinite(v) ? fmt(v, dec) + ' ' + ind.birim + `<small>normalden ${sgn(v - nv, decN)}${pctTxt(v, nv)}</small>` : 'veri yok'));
    for (const t of tr.slice().reverse()) {
      if (t.seyrek) h += row('Eğilim ' + t.per.replace('-', '–'), 'tanımsız<small>değer yılların neredeyse hepsinde aynı</small>');
      if (t.none && !t.seyrek) continue;
      const tt = ix.trend[t.per]; let tested = 0, sig = 0, up = 0, down = 0;
      for (const c of maskList) { const f = tt.fdr[c]; if (f !== 255) tested++; if (f === 1) { sig++; if (tt.slope[c] > 0) up++; else if (tt.slope[c] < 0) down++; } }
      if (!t.none) h += row('Eğilim ' + t.per.replace('-', '–'), `${sgn(t.slope10, tdecN())} ${ind.birim} / 10 yıl<small>%90 aralığı ${sgn(t.lo10, tdecN())} … ${sgn(t.hi10, tdecN())} · ${fmtP(t.p)}</small>`);
      h += row('Anlamlı hücre ' + t.per.replace('-', '–'), tested ? `${fmt(sig * 100 / tested, 0)}% (${fmt(sig, 0).replace(/,/g, '.')} / ${fmt(tested, 0).replace(/,/g, '.')})<small>${fmt(up, 0).replace(/,/g, '.')} artış, ${fmt(down, 0).replace(/,/g, '.')} azalış${sig - up - down ? ', ' + fmt(sig - up - down, 0).replace(/,/g, '.') + ' hücrede eğim sıfıra yuvarlanıyor (çoğu yıl değer ' + (isAy() ? 'aynı)' : 'sıfır)') : ''} · FDR α = 0,10</small>` : 'sınanabilen hücre yok');
    }
    $('sAnahtar').innerHTML = h;
  }

  function downloadCsv(ix, series, normal, m, curP) {
    const ind = IN(), u = UNIT_ASCII[ind.birim] || 'birim', years = core.yearsOf(ix);
    const ayS = isAy(), nD = ayS ? 2 : 3; // aylık normal 0,01 basamaklı saklanır
    let s = `yil,${ayS ? 'ay,' : ''}${kodu(st.g)}_${u},normal_1991_2020,anomali,not\n`;
    years.forEach((y, i) => { const v = series[i]; s += `${y},${ayS ? st.ay + ',' : ''}${Number.isFinite(v) ? +v.toFixed(3) : ''},${Number.isFinite(normal) ? +normal.toFixed(nD) : ''},${Number.isFinite(v) && Number.isFinite(normal) ? +(v - normal).toFixed(nD) : ''},\n`; });
    if (curP && ayS) {
      const f = x => (Number.isFinite(x) ? +x.toFixed(3) : '');
      s += `${yc()},${st.ay},${f(curP.value)},${f(curP.normal)},${f(curP.value - curP.normal)},"kesin degil"\n`;
    } else if (curP && mcur) { // güncel yıl: normal sütunu aynı takvim penceresinin normalidir
      const f = x => (Number.isFinite(x) ? +x.toFixed(3) : '');
      s += `${YC},${f(curP.value)},${f(curP.normal)},${Number.isFinite(curP.value) && Number.isFinite(curP.normal) ? f(curP.value - curP.normal) : ''},"kesin degil; ${mcur.first} - ${mcur.through}; normal = 1991-2020 ayni takvim penceresi"\n`;
    }
    const name = m.kind === 'il' ? 'il_' + provSlug[st.il] : `hucre_${cells.lat[m.c].toFixed(1)}N_${cells.lon[m.c].toFixed(1)}E`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' })); a.download = `iklimanaliz_${kodu(st.g)}_${ayS ? 'ay' + String(st.ay).padStart(2, '0') + '_' : ''}${name}.csv`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ---- seçim ----
  function selectCell(c) {
    st.cell = c; st.il = -1; ilSel.value = ''; $('bildirim').textContent = '';
    refresh(false);
  }
  function selectProvince(i) {
    st.il = i; st.cell = -1; ilSel.value = i; $('bildirim').textContent = '';
    refresh(false);
  }
  ilSel.addEventListener('change', () => { if (ilSel.value !== '') selectProvince(+ilSel.value); });
  $('itme').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || st.cell < 0) return;
    const dx = { D: 1, B: -1 }[b.dataset.k] || 0, dy = { G: 1, K: -1 }[b.dataset.k] || 0;
    const c = cells.grid[(cells.iy[st.cell] + dy) * core.GRID.nlon + cells.ix[st.cell] + dx];
    if (c >= 0 && c !== undefined && (cells.mask[c] || st.nb)) selectCell(c); else $('bildirim').textContent = 'Bu yönde seçilebilir hücre yok.';
  });

  // ---- yenileme ----
  let token = 0, ixNow = null;
  async function refresh(loadAgain = true) {
    const my = ++token;
    if (isTh()) return refreshTh(my);
    let uyar = '';
    if (isAy() && !paketVar()) { st.ay = 0; uyar = 'Tarayıcınız aylık verilerin sıkıştırma biçimini (DecompressionStream) desteklemiyor. Aylık görünüm için tarayıcınızı güncelleyin; yıllık görünüm çalışır.'; }
    const ay = isAy() ? st.ay : 0, key = st.g + '|' + ay;
    let ix = ixNow && ixNow.code === key ? ixNow : null;
    if (!ix) {
      $('legend').innerHTML = '<div class="lg-title"><b>Yükleniyor…</b><span>' + INDICES[st.g].ad + '</span></div>';
      document.body.setAttribute('aria-busy', 'true');
      try { ix = await (ay ? getAylik(st.g, ay) : getIndex(st.g)); ix.code = key; } catch (e) { console.error(e); if (my === token) { syncControls(); $('legend').innerHTML = '<div class="lg-title"><b>Yüklenemedi</b><span>' + INDICES[st.g].ad + '</span></div>'; $('bildirim').textContent = (ay ? 'Aylık dosya' : 'Gösterge dosyası') + ' yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.'; document.body.removeAttribute('aria-busy'); } return; }
      if (my !== token) return;
      document.body.removeAttribute('aria-busy'); ixNow = ix;
    }
    if (st.y > yMaxNow()) st.y = yMaxNow();
    cur = layerFor(ix);
    const none = !cur.cls.some(v => v !== 255);
    mapApi.setLayer({ cls: cur.cls, palette: cur.palette, sig: cur.sig });
    mapApi.setSelected(st.il >= 0 ? -1 : st.cell, st.il);
    renderLegend();
    $('bildirim').textContent = uyar || (none ? isAy() ? (st.m === 'egilim' ? 'Bu ayda eğilim hiçbir hücrede tanımlı değil: değer yılların neredeyse hepsinde aynı.' : 'Bu görünüm için veri yok.') : (isCur(st.y) ? 'Bu gösterge için güncel yıl verisi yok.' : st.y === Y0 && (st.m === 'yil' || st.m === 'anomali') ? INDICES[st.g].ad + ' için ' + Y0 + ' değeri yok (kış göstergeleri 1951’de başlar).' : 'Bu görünüm için veri yok.') : $('bildirim').textContent);
    renderPanel(ix); renderStrip(ix); syncControls(); syncUrl();
  }
  function syncControls() {
    const th = isTh();
    document.querySelectorAll('#modlar button').forEach(b => {
      b.setAttribute('aria-pressed', th ? b.dataset.m === 'yil' : b.dataset.m === st.m);
      // disabled yerine aria-disabled: düğme odaklanabilir kalır, üzerine gelince nedeni (title) görünür; tıklama aşağıda yok sayılır
      const off = th && b.dataset.m !== 'yil';
      if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.title = off ? 'Termal göstergeler yalnız 2025–2026 için; ' + b.textContent.replace(' 1991–2020', '').toLocaleLowerCase('tr') + ' hesaplanmaz, çünkü termal kayıt 2025’te başlıyor.' : '';
      if (b.dataset.m === 'yil') b.textContent = th ? 'Değer' : 'Yıl';
    });
    $('altTermal').hidden = !th; $('termNot').hidden = !th; $('modNot').hidden = !th; $('grafik').hidden = th; $('grafikT').hidden = !th; $('egilimler').hidden = th;
    $('sGrafik').hidden = th; $('sGrafikT').hidden = !th; $('termalBilgi').hidden = !th; $('uyari1').hidden = false;
    document.querySelectorAll('.caveats .th').forEach(e => { e.hidden = !th; }); $('uyariEski').hidden = th || isP();
    const P = isP(), ayVar = AY_KOD.has(st.g), ayM = isAy();
    $('altDonem').hidden = th;
    document.querySelectorAll('#donemSec button').forEach(b => {
      const ayB = b.dataset.p === 'ay', off = ayB && !ayVar;
      b.setAttribute('aria-pressed', ayB === ayM);
      if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.title = off ? 'Aylık yok: ' + ayYok(st.g) : '';
    });
    if (A) for (const o of selG.options) if (AY_KOD.has(o.value)) { const t = (ayM ? A.IND[o.value] : INDICES[o.value]).ad + ' (' + kodu(o.value) + ') · ' + INDICES[o.value].birim; if (o.text !== t) o.text = t; } // “Yıllık …” adları aylıkta yanıltmasın
    $('ay').hidden = !ayM; if (ayM) $('ay').value = st.ay;
    $('baslik').textContent = th ? 'Termal konfor göstergeleri, 2025–2026' : P ? 'Türkiye’nin yağış göstergeleri, 1950–2025' : $('baslik').dataset.eski;
    $('yil').max = yMaxNow();
    $('altYuzde').hidden = !(P && IN().toplam && st.m === 'anomali');
    document.querySelectorAll('#altYuzde button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.pc === '1') === st.pc));
    document.querySelectorAll('.caveats .yg').forEach(e => { e.hidden = !P; });
    if (mcur) $('curBilgi').hidden = th || P || ayM;
    if (th) syncTermControls();
    $('altYil').hidden = th || !(st.m === 'yil' || st.m === 'anomali'); $('altEgilim').hidden = th || st.m !== 'egilim'; $('altFark').hidden = th || st.m !== 'fark';
    document.querySelectorAll('#altEgilim button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === st.d));
    $('yil').value = st.y;
    if (isCur(st.y)) $('yilOut').innerHTML = ayM ? `${st.y}<small>kesin değil</small>` : `${YC}<small>${curSpan}${mcur.partial ? ', kesin değil' : ''}</small>`; else $('yilOut').textContent = st.y;
    $('yilOut').classList.toggle('cur', isCur(st.y)); document.querySelector('.yearrow').classList.toggle('cur', isCur(st.y));
    if (mcur) $('curBilgi').classList.toggle('on', !th && isCur(st.y));
    $('tanim').innerHTML = `<b>${IN().ad}</b> ${th ? '' : `<span class="code">${kodu(st.g).replace('_', ' ')}</span> `}· ${IN().tanim} Birim: ${IN().birim}.${ayVar || th ? '' : ` <span id="donemNot">Aylık yok: ${ayYok(st.g)}</span>`}`;
    const nm = IN().ad + (ayM ? ', ' + AYLAR[st.ay - 1] : '');
    document.title = nm + (th ? ' · Termal konfor, 2025–2026 · İklimAnaliz' : P ? ' · Türkiye yağış atlası, 1950–2025 · İklimAnaliz' : ' · Türkiye sıcaklık atlası, 1950–2025 · İklimAnaliz');
  }

  selG.addEventListener('change', () => { st.g = selG.value; stopPlay(); refresh(); });
  $('modlar').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !isTh()) { st.m = b.dataset.m; stopPlay(); refresh(); } });
  let sonAy = st.ay || +(mcur ? mcur.through.slice(5, 7) : 7);
  $('donemSec').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.getAttribute('aria-disabled')) return; st.ay = b.dataset.p === 'ay' ? sonAy : 0; stopPlay(); refresh(); });
  $('ay').addEventListener('change', e => { st.ay = sonAy = +e.target.value; refresh(); });
  $('altYuzde').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.pc = b.dataset.pc === '1'; refresh(); } });
  $('altEgilim').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.d = b.dataset.d; refresh(); } });
  $('yil').addEventListener('input', e => { st.y = +e.target.value; stopPlay(); refresh(); });
  $('donemA').addEventListener('change', e => { st.a = +e.target.value; refresh(); });
  $('donemB').addEventListener('change', e => { st.b = +e.target.value; refresh(); });
  const layerOpts = () => mapApi.setOptions({ relief: $('kRelief').checked, provinces: $('kIl').checked, cities: $('kKent').checked, neighbours: $('kKomsu').checked });
  for (const id of ['kRelief', 'kIl', 'kKent']) $(id).addEventListener('change', layerOpts);
  $('kKomsu').checked = st.nb;
  $('kKomsu').addEventListener('change', () => { st.nb = $('kKomsu').checked; layerOpts(); renderLegend(); syncUrl(); });
  $('denetim').addEventListener('submit', e => e.preventDefault());

  let timer = 0;
  function stopPlay() { clearInterval(timer); timer = 0; const b = $('oynat'); b.textContent = 'Oynat'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Yılları sırayla oynat'); const c = $('termOynat'); c.textContent = 'Oynat'; c.setAttribute('aria-pressed', 'false'); c.setAttribute('aria-label', 'Ayları sırayla oynat'); }
  $('oynat').addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    const b = $('oynat'); b.textContent = 'Durdur'; b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Oynatmayı durdur');
    if (st.y >= yMaxNow()) st.y = Y0 - 1;
    timer = setInterval(() => { if (st.y >= yMaxNow()) { stopPlay(); return; } st.y++; refresh(); }, 420);
  });


  // ================= termal konfor (UTCI) =================
  const thCache = new Map(); let thNow = null;
  const getTherm = code => {
    if (!thCache.has(code)) {
      const cfg = { ...THERMAL[code], scale: tmeta && tmeta.indices[code] ? tmeta.indices[code].scale : (code === 'dmax_mean' ? 0.01 : 1) };
      thCache.set(code, Promise.all([getBuf(TBASE + code + '_monthly.bin'), getBuf(TBASE + code + '_annual.bin')])
        .then(([mon, ann]) => core.parseThermal(cfg, { mon, ann }, N)).catch(err => { thCache.delete(code); throw err; }));
    }
    return thCache.get(code);
  };
  function layerTh(t) {
    const per = thPer(), cfg = THERMAL[st.g], v = new Float32Array(N);
    for (let c = 0; c < N; c++) v[c] = core.thValue(t, per, c);
    const edges = cfg.edges[per.k === 'ay' ? 'ay' : 'yil'], cls = new Uint8Array(N); classify(v, edges, cls);
    return { vals: v, sig: null, cls, edges, dec: cfg.birim === '°C' ? 0 : 0, palette: [...RAMPS.warm], diverging: false };
  }
  function syncTermControls() {
    const cfg = THERMAL[st.g]; normTh();
    const opts = [['ay', 'Aylık'], ...(cfg.jja === 'file' ? [] : [['yil', 'Yıllık']]), ['jja', 'Yaz (HAZ–AĞU)']];
    $('termDonem').innerHTML = opts.map(([k, a]) => `<button type="button" data-tp="${k}" aria-pressed="${st.tp === k}">${a}</button>`).join('');
    $('termYil').innerHTML = [2025, 2026].map(y => `<button type="button" data-ty="${y}" aria-pressed="${st.ty === y}">${y}${y === 2026 && st.tp === 'yil' ? ' (1 Oca–' + dayTr(thThrough) + ')' : ''}</button>`).join('');
    $('termAyRow').hidden = st.tp !== 'ay'; $('termYil').hidden = st.tp === 'ay';
    $('termAy').value = st.tl;
    const per = thMY(st.tl), part = thPart({ k: 'ay', ...per });
    $('termAyOut').innerHTML = AYLAR[per.m - 1] + ' ' + per.y + (part ? `<small>${thPartTxt}</small>` : '');
    $('termAyOut').classList.toggle('cur', part);
    $('termNot').innerHTML = `<b>Termal kayıt şimdilik 2025’ten başlıyor; 1950’den bugüne termal arşiv hazırlanıyor.</b> Bu yüzden Normal, Anomali, Eğilim ve Dönem farkı bu göstergelerde kapalıdır. Veri <b>${dayTr(thThrough)} ${thThrough.slice(0, 4)}</b>’e kadardır; Aralık 2026 ve 2026 yıllığı yalnızca eldeki günleri sayar. Haziran 2026’da bazı hücreler eksik veriyle boş görünür.`;
  }
  const thSeriesVals = (t, fn) => { const o = {}; for (const y of [2025, 2026]) o[y] = Array.from({ length: 12 }, (_, i) => fn({ k: 'ay', y, m: i + 1 })); return o; };
  const thRefs = () => (st.g === 'dmax_mean' ? [{ v: 32, text: '32 °C kuvvetli' }, { v: 38, text: '38' }] : []);
  function thModel(t, valueOf, dec) {
    const cfg = THERMAL[st.g], values = thSeriesVals(t, valueOf), per = thPer(), u = cfg.birim;
    const all = []; for (const y of [2025, 2026]) values[y].forEach((v, i) => { if (Number.isFinite(v)) all.push([v, y, i + 1]); });
    const best = all.reduce((b, x) => (!b || x[0] > b[0] ? x : b), null);
    const aria = `${cfg.ad}, aylık değerler, 2025 ve 2026.` + (best ? ` En yüksek ay ${AYLAR[best[2] - 1]} ${best[1]}: ${fmt(best[0], dec)} ${u}.` : '');
    return { values, best, model: { years: [2025, 2026], values, dec, unit: u, sel: per.k === 'ay' ? { y: per.y, m: per.m } : null, partial: { y: +thThrough.slice(0, 4), m: +thThrough.slice(5, 7) }, refs: thRefs(), aria } };
  }
  const thKeys = (valueOf, best, dec) => {
    const cfg = THERMAL[st.g], u = cfg.birim, per = thPer(), f = v => (Number.isFinite(v) ? fmt(v, dec) + ' ' + u : 'veri yok');
    const ann = y => ({ k: cfg.jja === 'file' ? 'jja' : 'yil', y });
    const annName = y => cfg.jja === 'file' ? 'Yaz ' + y + ' (HAZ–AĞU)' : y + ' yıllık';
    const isJul25 = per.k === 'ay' && per.y === 2025 && per.m === 7;
    return row('Seçili dönem', f(valueOf(per)) + `<small>${thNameP(per)}</small>`)
      + row('En yüksek ay', best ? fmt(best[0], dec) + ' ' + u + `<small>${AYLAR[best[2] - 1]} ${best[1]}</small>` : 'veri yok')
      + (isJul25 ? row('Temmuz 2026', f(valueOf({ k: 'ay', y: 2026, m: 7 }))) : row('Temmuz 2025', f(valueOf({ k: 'ay', y: 2025, m: 7 }))))
      + row(annName(2025), f(valueOf(ann(2025)))) + row(annName(2026), f(valueOf(ann(2026))) + (cfg.jja === 'file' ? '' : `<small>${thPartTxt}</small>`));
  };
  function thHover(h, which) {
    const o = store[which]; if (!o) return;
    const el = $(which === 'sel' ? 'okuma' : 'sOkuma');
    if (!h) { el.textContent = o.idle; return; }
    const v = o.values[h.y][h.m - 1], per = { k: 'ay', y: h.y, m: h.m };
    el.textContent = thName(per) + ': ' + (Number.isFinite(v) ? fmt(v, o.dec) + ' ' + o.unit : 'veri yok') + (thPart(per) ? ' · ' + thPartTxt : '');
  }
  function renderPanelTh(t) {
    const cfg = THERMAL[st.g], m = model(), areaMode = m.kind === 'il', dec = thDec(areaMode);
    const valueOf = per => (areaMode ? core.thArea(t, cells, m.list, c => core.thValue(t, per, c)) : core.thValue(t, per, m.c));
    if (areaMode) { $('pBaslik').textContent = iller[st.il].ad + ' (il ortalaması)'; $('pAlt').textContent = `${m.list.length} hücrenin enlem (cos) ağırlıklı ortalaması · il çokgenine düşen Türkiye hücreleri`; }
    else { const cap = nearestCap(m.c); $('pBaslik').textContent = 'Hücre ' + latlon(m.c); $('pAlt').textContent = (cells.mask[m.c] ? iller[provOf[m.c]].ad + ' ili' : 'Türkiye dışı hücre') + ' · en yakın il merkezi ' + iller[cap.i].ad + ', ' + fmt(cap.km, 0) + ' km'; }
    $('pGovde').hidden = false;
    const { best, model: md } = thModel(t, valueOf, dec);
    $('anahtar').innerHTML = thKeys(valueOf, best, dec);
    store.sel = { values: md.values, dec, unit: cfg.birim, idle: 'Grafikte bir aya gelin; tıklayınca harita o aya geçer.' };
    chartSelT.update(md); thHover(null, 'sel');
    $('grafikAnahtar').innerHTML = [['k-bar', 'aylık değer (' + cfg.birim + (areaMode ? ', il hücre ortalaması' : '') + ')'], ['k-part', 'taralı: kısmi ay']].concat(st.g === 'dmax_mean' ? [['k-t1', 'kesikli: UTCI 32 ve 38 °C']] : []).map(([c, x]) => `<span class="ki"><span class="k ${c}"></span>${x}</span>`).join('');
    $('csv').onclick = () => downloadCsvTh(t, valueOf, m);
    const btn = $('ilBtn');
    if (m.kind === 'cell' && cells.mask[m.c]) { btn.hidden = false; btn.textContent = iller[provOf[m.c]].ad + ' il özetini göster'; btn.onclick = () => selectProvince(provOf[m.c]); }
    else if (m.kind === 'il') { btn.hidden = false; btn.textContent = 'Hücre seçimine dön'; btn.onclick = () => { selectCell(core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) >= 0 ? core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) : provCells[st.il][0]); }; }
    else btn.hidden = true;
    $('itme').hidden = m.kind !== 'cell';
    $('uyari1').textContent = areaMode ? 'İl ortalaması, il çokgenine düşen yeniden analiz hücrelerinin ağırlıklı ortalamasıdır; yeniden analiz değeridir, istasyon ölçümü değildir.' : 'Yeniden analiz hücresi, istasyon ölçümü değildir.';
  }
  function renderStripTh(t) {
    const cfg = THERMAL[st.g], dec = thDec(true), valueOf = per => core.thArea(t, cells, maskList, c => core.thValue(t, per, c));
    const { best, model: md } = thModel(t, valueOf, dec);
    $('sBaslik').textContent = 'Türkiye ortalaması: ' + cfg.ad;
    $('sAlt').textContent = `${fmt(maskList.length, 0).replace(/,/g, '.')} hücrenin enlem ağırlıklı ortalaması · ${cfg.birim}`;
    store.tr = { values: md.values, dec, unit: cfg.birim, idle: 'Grafikte bir aya gelin.' };
    chartTrT.update(md); thHover(null, 'tr');
    $('sAnahtar').innerHTML = thKeys(valueOf, best, dec);
  }
  function downloadCsvTh(t, valueOf, m) {
    const cfg = THERMAL[st.g], u = UNIT_ASCII[cfg.birim] || 'birim';
    let s = `yil,ay,${st.g}_${u},not\n`;
    for (const y of [2025, 2026]) for (let mo = 1; mo <= 12; mo++) {
      const per = { k: 'ay', y, m: mo }, v = valueOf(per);
      s += `${y},${mo},${Number.isFinite(v) ? +v.toFixed(3) : ''},${thPart(per) ? '"kesin degil; yalniz 1-' + thThrough.slice(8) + '.' + thThrough.slice(5, 7) + ' arasi gunler"' : Number.isFinite(v) ? '' : 'veri yok'}\n`;
    }
    const name = m.kind === 'il' ? 'il_' + provSlug[st.il] + '_hucre_ortalamasi' : `hucre_${cells.lat[m.c].toFixed(1)}N_${cells.lon[m.c].toFixed(1)}E`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' })); a.download = `iklimanaliz_termal_${st.g}_${name}.csv`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  async function refreshTh(my) {
    normTh();
    let t = thNow && thNow.cfg.ad === THERMAL[st.g].ad ? thNow : null;
    if (!t) {
      $('legend').innerHTML = '<div class="lg-title"><b>Yükleniyor…</b><span>' + INDICES[st.g].ad + '</span></div>';
      document.body.setAttribute('aria-busy', 'true');
      try { t = await getTherm(st.g); } catch (e) { console.error(e); if (my === token) { $('bildirim').textContent = 'Termal gösterge dosyası yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.'; document.body.removeAttribute('aria-busy'); } return; }
      if (my !== token) return;
      document.body.removeAttribute('aria-busy'); thNow = t;
    }
    cur = layerTh(t);
    const none = !cur.cls.some(v => v !== 255);
    mapApi.setLayer({ cls: cur.cls, palette: cur.palette, sig: null });
    mapApi.setSelected(st.il >= 0 ? -1 : st.cell, st.il);
    renderLegend();
    $('bildirim').textContent = none ? 'Bu dönem için termal veri yok.' : '';
    renderPanelTh(t); renderStripTh(t); syncControls(); syncUrl();
  }
  const pickMonth = h => { st.tp = 'ay'; st.tl = (h.y - core.TH_Y0) * 12 + h.m - 1; refresh(); };
  const chartSelT = createMonthChart($('grafikT'), { height: 230, onHover: h => thHover(h, 'sel'), onPick: pickMonth });
  const chartTrT = createMonthChart($('sGrafikT'), { height: 230, onHover: h => thHover(h, 'tr'), onPick: pickMonth });
  $('termDonem').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.tp = b.dataset.tp; stopPlay(); refresh(); } });
  $('termYil').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.ty = +b.dataset.ty; refresh(); } });
  $('termAy').addEventListener('input', e => { st.tl = +e.target.value; stopPlay(); refresh(); });
  $('termOynat').addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    const b = $('termOynat'); b.textContent = 'Durdur'; b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Oynatmayı durdur');
    if (st.tl >= 23) st.tl = -1;
    timer = setInterval(() => { if (st.tl >= 23) { stopPlay(); return; } st.tl++; refresh(); }, 700);
  });

  layerOpts();
  if (st.il >= 0) ilSel.value = st.il;
  await refresh();
  if (st.cell >= 0) mapApi.flyTo(cells.lon[st.cell], cells.lat[st.cell]);
  window.__atlas = { st, core, getTherm, getIndex, getAylik, cells, get cur() { return cur; }, refresh, selectCell, selectProvince, mapApi };
})();
