import * as core from './core.js?v=6';
import { INDICES, GROUPS, MODES, THERMAL, THERMAL_STRESS } from './indices.js?v=11';
import { YAGIS_DUZEY, YAGIS_EGILIM, ISINMA_ESKI } from './uyari.js?v=2';
import { RAMPS, sequentialEdges, divergingEdges, classify, decimalsFor } from './colors.js?v=5';
import { createMap } from './map.js?v=9';
import { createChart, createMonthChart } from './chart.js?v=9';
import { supported as paketVar, loadPacked } from './paket.js?v=2';

const HERE = new URL('../', import.meta.url); // v2/ klasörü; sayfa kökten de yüklenebilir
const BASE = new URL('../veri/indisler/', HERE).href;
const TBASE = new URL('../veri/termal/', HERE).href;
const IBASE = new URL('../veri/isi/', HERE).href;
const WBASE = new URL('../veri/su/', HERE).href;
const PBASE = new URL('../veri/yagis/', HERE).href;
const PCT_MIN = 10; // normalin yüzdesi: normali bu değerin (mm) altında olan hücreler boş bırakılır
const $ = id => document.getElementById(id);
const fmt = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v, d = 1) => { const r = +v.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), d); };
// Yüzde Türkçe yazımla (%12); yüzdelerin farkı yüzde puandır.
const birimli = (s, u) => (u[0] === '%' ? '%' + s : s + ' ' + u);
const farkB = u => (u[0] === '%' ? 'puan' : u);
const fmtP = p => (p < 0.001 ? 'p < 0,001' : 'p = ' + fmt(p, p < 0.01 ? 4 : 3));
const slug = s => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[âî]/g, m => (m === 'â' ? 'a' : 'i')).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
const UNIT_ASCII = { 'saat': 'saat', 'gece': 'gece', 'gün': 'gun', '°C': 'C', '% gün': 'yuzde', '°C gün': 'C_gun', 'mm': 'mm', 'mm/gün': 'mm_gun', '%': 'yuzde' };
const PRIORITY = ['İstanbul', 'Ankara', 'İzmir', 'Diyarbakır', 'Samsun', 'Antalya', 'Erzurum', 'Van', 'Adana', 'Trabzon', 'Kırşehir', 'Bursa', 'Şanlıurfa', 'Muğla', 'Mersin', 'Konya', 'Sivas', 'Kayseri', 'Edirne', 'Eskişehir', 'Malatya', 'Kars', 'Gaziantep', 'Çanakkale'];
const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const dayTr = iso => { const [, m, d] = iso.split('-').map(Number); return d + ' ' + AY[m - 1]; };
// Türkçe ek: “14 Ara’a kadar” gibi kaynaştırma yapmamak için ek kullanılmaz: “1 Oca–14 Ara”

async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
async function getBuf(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }
// Yıllık dizi: önce sıkıştırılmış kopya (paket/<KOD>.ikz, bayt bayt aynı); tarayıcı desteklemiyorsa, dosya yoksa ya da sağlama tutmazsa özgün .bin
// Aylık kip: v2/js/aylik.js ve veri/aylik/ yalnız “Aylık” seçilince yüklenir; burada yalnız hangi göstergede olduğu bilinir.
const AY_KOD = new Set(['TMEAN', 'TXMEAN', 'TNMEAN', 'DTR', 'TR', 'TX30', 'TX35', 'FD', 'HDWN', 'PTOT', 'PRCPTOT', 'R1mm', 'R10mm', 'R20mm', 'Rx1day', 'UTCI32', 'UTCI38', 'UTCIGECE', 'UTCIMAX', 'UTCISERI']);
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
  } catch (e) { console.error(e); $('bildirim').textContent = 'Veri dosyaları açılamadı. Sayfayı yenileyin; sorun sürerse birkaç dakika sonra yeniden deneyin.'; return; }
  let tmeta = null;
  try { tmeta = await getJSON(TBASE + 'meta.json'); } catch (e) { console.warn('termal meta yok', e); }
  let pmeta = null; // yağış paketi (veri/yagis/): yoksa ya da uyumsuzsa yağış göstergeleri gizlenir
  try { pmeta = await getJSON(PBASE + 'meta.json'); if (pmeta.ncells !== cells.N || pmeta.years.n !== meta.years.n || pmeta.years.first !== meta.years.first) { console.warn('yağış paketi uyumsuz'); pmeta = null; } } catch (e) { console.warn('yağış meta yok', e); }
  let imeta = null; // ısı stresi (UTCI) yıllık arşivi (veri/isi/): yoksa ya da uyumsuzsa göstergeleri gizlenir
  try { imeta = await getJSON(IBASE + 'meta.json'); if (imeta.ncells !== cells.N || imeta.years.n !== meta.years.n || imeta.years.first !== meta.years.first) { console.warn('ısı stresi paketi uyumsuz'); imeta = null; } } catch (e) { console.warn('ısı stresi meta yok', e); }
  const kodu = k => (INDICES[k].kod || k); // gösterilen ETCCDI kodu (P_CDD → CDD)
  let wmeta = null; // buharlaşma talebi (veri/su/): yoksa ya da uyumsuzsa göstergesi gizlenir
  try { wmeta = await getJSON(WBASE + 'meta.json'); if (wmeta.ncells !== cells.N || wmeta.years.n !== meta.years.n || wmeta.years.first !== meta.years.first) { console.warn('buharlaşma paketi uyumsuz'); wmeta = null; } } catch (e) { console.warn('buharlaşma meta yok', e); }
  const metaOf = k => (INDICES[k] && INDICES[k].su ? wmeta && wmeta.indices[k] : INDICES[k] && INDICES[k].yagis ? pmeta && pmeta.indices[k] : INDICES[k] && INDICES[k].isi ? imeta && imeta.indices[k] : meta.indices[k]);
  const rootOf = k => (INDICES[k].su ? wmeta : INDICES[k].yagis ? pmeta : INDICES[k].isi ? imeta : meta);
  const N = cells.N, Y0 = meta.years.first, Y1 = meta.years.last, NY = meta.years.n;
  // Bütün yıllar meta dosyalarından okunur; paket yenilenince arayüzde yıl değiştirmek gerekmez.
  const PERIODS = meta.trend_periods, aralik = p => p.replace('-', '–'), ARA = Y0 + '–' + Y1; // ['1950-2025', '1981-2025']
  // ---- güncel yıl (kesin değil): günlük işlem hattı veri/indisler/guncel/ ve veri/yagis/guncel/ altına yazar; yoksa atlas yalnız paketle çalışır
  const oku = async (B, yol) => {
    try { const r = await fetch(B + yol, { cache: 'no-cache' }); if (r.ok) { const j = await r.json(); if (j.year === Y1 + 1 && j.ncells === N && j.through) return { ...j, kok: B + yol.replace(/[^/]*$/, '') }; } } catch (e) { /* güncel yıl yok */ }
    return null;
  };
  const [scur, ycur] = await Promise.all([oku(BASE, 'guncel/meta_cur.json'), pmeta && pmeta.current ? oku(PBASE, pmeta.current) : null]);
  const maskList = core.maskCells(cells);
  const provCells = iller.map(() => []);
  for (const c of maskList) provCells[provOf[c]].push(c);
  const provSlug = iller.map(i => slug(i.ad));

  // Termal kaydın yılları ve son günü de kendi meta dosyasından
  const TY0 = tmeta ? tmeta.years.first : 0, THY = Array.from({ length: tmeta ? tmeta.years.n : 0 }, (_, i) => TY0 + i), TYS = THY.slice(-3);
  if (!tmeta) for (const k of Object.keys(THERMAL)) delete THERMAL[k];

  // ---- durum + adres ----
  const q = new URLSearchParams(location.search);
  const st = {
    g: (THERMAL[q.get('g')] || (INDICES[q.get('g')] && metaOf(q.get('g')))) ? q.get('g') : 'TMEAN',
    pc: q.get('pc') === '1',
    tp: 'ay', tl: 6, ty: TY0,
    m: MODES.some(m => m.id === q.get('m')) ? q.get('m') : 'anomali',
    y: Math.max(Y0, Math.min(Y1 + 1, +q.get('y') || Y1)),
    d: PERIODS.find(p => p.slice(0, 4) === (q.get('d') || '').slice(0, 4)) || PERIODS[1], // eski bağlantı (1981-2025) yeni paketin 1981 dönemini açar
    a: Math.max(Y0, Math.min(Y1 - 29, +q.get('a') || 1961)), b: Math.max(Y0, Math.min(Y1 - 29, +q.get('b') || Y1 - 29)),
    cell: -1, il: -1,
    ay: +q.get('ay') >= 1 && +q.get('ay') <= 12 ? Math.floor(+q.get('ay')) : 0, // 0 = yıllık, 1–12 = takvim ayı
  };
  { // termal dönem: t=2025-07 (ay) | 2025-yil | 2025-jja
    const mt = /^(\d{4})-(\d\d|yil|jja)$/.exec(q.get('t') || '');
    if (mt && THY.includes(+mt[1])) { st.ty = +mt[1]; if (mt[2] === 'yil' || mt[2] === 'jja') st.tp = mt[2]; else if (+mt[2] >= 1 && +mt[2] <= 12) st.tl = (st.ty - TY0) * 12 + +mt[2] - 1; }
  }
  if (q.get('il') && provSlug.includes(q.get('il'))) st.il = provSlug.indexOf(q.get('il'));
  else if (q.get('h') != null && +q.get('h') >= 0 && +q.get('h') < N && cells.mask[+q.get('h')]) st.cell = +q.get('h');
  else st.cell = core.cellAt(cells, 32.9, 39.9); // Ankara
  const isTh = () => !!THERMAL[st.g];
  const isP = () => !!INDICES[st.g].yagis, isI = () => !!INDICES[st.g].isi;
  let A = null, acur = null; // aylık modül (aylik.js) ve varsa güncel yılın tamamlanmış ayları
  const isAy = () => st.ay > 0 && AY_KOD.has(st.g);
  const IN = () => (isAy() && A ? A.IND[st.g] : INDICES[st.g]); // geçerli kipin gösterge tanımı
  // güncel yıl: seçili göstergenin ailesine göre (sıcaklık ya da yağış)
  const mcur = () => (isI() || INDICES[st.g].su ? null : isP() ? ycur : scur), tamYil = () => { const m = mcur(); return !!m && !m.partial; }; // tamYil: yıl bitti, pakete henüz katılmadı
  const curSpan = () => (tamYil() ? 'ön veri' : '1 Oca–' + dayTr(mcur().through)), ayni = () => (!isAy() && tamYil() ? '' : 'aynı dönemin ');
  const curFark = (v, n, d) => `<small>${ayni() ? `aynı dönemin normali ${fmt(n, d)}; fark ` : 'normalden '}${sgn(v - n, d)}${pctTxt(v, n)}</small>`;
  const yc = () => (isAy() ? (acur ? acur.year : 0) : mcur() ? mcur().year : 0);
  const pcOn = () => st.pc && st.m === 'anomali' && isP() && IN().toplam;
  const yMaxNow = () => (isAy() ? (acur && acur.aylar.includes(st.ay) ? acur.year : Y1) : mcur() ? mcur().year : Y1);
  const yT = y => (isAy() ? AYLAR[st.ay - 1] + ' ' + y : String(y)); // “2025” ya da “Temmuz 2025”
  const curT = () => (isAy() ? yT(yc()) + ', kesin değil' : yc() + ' (' + curSpan() + ')');
  const tdecN = () => (isP() ? IN().tdec : 2);
  const pctTxt = (v, n) => (isP() && IN().toplam && n >= PCT_MIN && Number.isFinite(v) ? (o => ` (%${fmt(Math.abs(o), 0)} ${o < 0 ? 'az' : 'fazla'})`)(Math.round(v / n * 100) - 100) : '');
  const thMY = L => ({ y: TY0 + Math.floor(L / 12), m: L % 12 + 1 });
  const thPer = () => (st.tp === 'ay' ? { k: 'ay', ...thMY(st.tl) } : { k: st.tp, y: st.ty });
  const thThrough = tmeta ? tmeta.data_through_local_date : '';
  const thPart = per => !thThrough.endsWith('-12-31') && per.y === +thThrough.slice(0, 4) && (per.k === 'yil' || (per.k === 'ay' && per.m === +thThrough.slice(5, 7)));
  const thSpan = tmeta ? '1 Oca–' + dayTr(thThrough) : '', THARA = tmeta ? TY0 + '–' + tmeta.years.last : '', thPartTxt = per => (per.k === 'yil' ? thSpan : '1–' + dayTr(thThrough)) + ', kesin değil';
  const thName = per => per.k === 'ay' ? AYLAR[per.m - 1] + ' ' + per.y : per.k === 'yil' ? per.y + ' yıllık' : per.y + ' yazı (HAZ–AĞU)';
  const thNameP = per => thName(per) + (thPart(per) ? ' (' + thPartTxt(per) + ')' : '');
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
    if (st.il >= 0) p.set('il', provSlug[st.il]); else if (st.cell >= 0) p.set('h', st.cell);
    history.replaceState(null, '', '?' + p + location.hash);
  }

  // ---- gösterge verisi (tembel) ----
  const cache = new Map();
  const getCur = code => { // güncel yıl dosyaları isteğe bağlıdır: hata olursa atlas yalnız paketle çalışır
    const m = INDICES[code].su ? null : INDICES[code].yagis ? ycur : INDICES[code].isi ? null : scur, e = m && m.indices[code]; if (!e) return Promise.resolve(null);
    const v = '?v=' + encodeURIComponent(m.generated_utc || m.through);
    return Promise.all([getBuf(m.kok + code + '_cur.bin' + v), getBuf(m.kok + code + '_cur_normal.bin' + v)])
      .then(([data, normal]) => core.parseCur(m, e, { data, normal }, N)).catch(err => { console.warn('güncel yıl dosyası yok', code, err); return null; });
  };
  const getIndex = code => {
    if (!cache.has(code)) {
      const e = metaOf(code), B = INDICES[code].su ? WBASE : INDICES[code].yagis ? PBASE : INDICES[code].isi ? IBASE : BASE;
      cache.set(code, Promise.all([getYearly(B, code, e.file), getBuf(B + e.normal_file), getBuf(B + e.trend_file), getCur(code)])
        .then(([data, normal, trend, cu]) => { const ix = core.parseIndex(e, rootOf(code), { data, normal, trend }, N); ix.cur = cu; return ix; })
        .catch(err => { cache.delete(code); throw err; }));
    }
    return cache.get(code);
  };

  const ayCache = new Map();
  const getAylik = async (code, ay) => {
    if (!A) A = await import('./aylik.js?v=8');
    acur = await A.guncel(code, N);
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
  $('termAy').max = Math.max(0, THY.length * 12 - 1);
  document.querySelectorAll('#altEgilim button').forEach((b, i) => { b.dataset.d = PERIODS[i]; b.textContent = aralik(PERIODS[i]); });
  document.querySelectorAll('[data-yil="egilim"]').forEach(e => { e.textContent = aralik(PERIODS[1]); });
  AYLAR.forEach((a, i) => $('ay').append(new Option(a, i + 1)));
  $('modlar').innerHTML = MODES.map(m => `<button type="button" data-m="${m.id}" aria-pressed="false">${m.ad}</button>`).join('');
  const yrOpts = Array.from({ length: Y1 - 29 - Y0 + 1 }, (_, i) => Y0 + i);
  for (const [id, v] of [['donemA', st.a], ['donemB', st.b]]) { const s = $(id); for (const y of yrOpts) s.append(new Option(y + '–' + (y + 29), y)); s.value = v; }
  const ilSel = $('ilSec'); ilSel.append(new Option('İl seçin…', ''));
  iller.forEach((il, i) => ilSel.append(new Option(il.ad, i)));
  $('uyari1').textContent = 'Yeniden analiz değeridir, istasyon ölçümü değildir.'; $('uyariYagis').textContent = YAGIS_DUZEY + ' 1979 öncesi daha belirsizdir.'; $('uyariYagisEgilim').textContent = YAGIS_EGILIM;
  const isCur = y => (isAy() ? y > Y1 : mcur() != null && y === mcur().year);

  // ---- harita ----
  const labels = iller.map(i => ({ name: i.ad, lon: i.lon, lat: i.lat, rank: PRIORITY.indexOf(i.ad) + 1 || 99 }))
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name, 'tr'));
  let cur = null; // geçerli katman: {vals, sig, edges, dec, palette}
  const mapApi = createMap($('map'), {
    geo, cells, labels, reliefUrl: new URL('assets/relief.webp?v=1', HERE).href,
    tipText: c => {
      return iller[provOf[c]].ad + ' · ' + latlon(c) + ' · ' + (cur ? valueText(c) : '');
    },
    onPick: c => { selectCell(c); },
    onNudge: (dx, dy) => { nudge(dx, dy); },
    onMiss: () => { $('bildirim').textContent = 'Bu konumda veri yok. Türkiye içinde bir kara hücresi seçin.'; },
  });
  const latlon = c => fmt(cells.lat[c], 1) + '° K, ' + fmt(cells.lon[c], 1) + '° D';
  function valueText(c) {
    const v = cur.vals[c], ind = IN(); if (v !== v) return isAy() && st.m === 'egilim' ? 'eğilim tanımsız' : 'veri yok';
    if (isTh()) return birimli(fmt(v, cur.dec), ind.birim);
    if (st.m === 'egilim') return sgn(v, cur.dec) + ' ' + farkB(ind.birim) + ' / 10 yıl' + (cur.sig[c] === 1 ? '' : ' (anlamlı değil)');
    if (st.m === 'anomali' && pcOn()) return 'normalden %' + fmt(Math.abs(v), cur.dec) + (v < 0 ? ' az' : ' fazla');
    if (st.m === 'anomali' || st.m === 'fark') return sgn(v, cur.dec) + ' ' + farkB(ind.birim);
    return birimli(fmt(v, cur.dec), ind.birim);
  }

  // ---- alan hesabı ----
  const edgeCache = new Map();
  function field(ix) {
    const v = new Float32Array(N); let sig = null;
    const y = st.y - Y0, cu = isCur(st.y) ? ix.cur : null, sapma = (x, n) => (pcOn() ? (n >= PCT_MIN ? (x - n) / n * 100 : NaN) : x - n);
    if ((st.m === 'yil' || st.m === 'anomali') && isCur(st.y)) {
      for (let c = 0; c < N; c++) v[c] = cu ? (st.m === 'yil' ? core.curValueAt(cu, c) : sapma(core.curValueAt(cu, c), core.curNormalAt(cu, c))) : NaN;
    }
    else if (st.m === 'yil') for (let c = 0; c < N; c++) v[c] = core.valueAt(ix, y, c);
    else if (st.m === 'anomali') for (let c = 0; c < N; c++) v[c] = sapma(core.valueAt(ix, y, c), core.normalAt(ix, c));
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
      edges = vals.length ? (diverging ? divergingEdges(vals) : sequentialEdges(vals, ['gün', 'saat', 'gece'].includes(ind.birim))) : [0];
      if (pcOn() && edges[0] < -80) edges = [-80, -60, -40, -20, 0, 20, 40, 60, 80]; // yağış normalin %100'ünden fazla azalamaz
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
    const ind = IN(), u = ind.birim, yon = ind.su ? 'Kahverengi: talep arttı; mavi-yeşil: azaldı.' : isP() ? 'Mavi-yeşil ıslak, kahverengi kurak yöndür.' : ind.dir < 0 || st.m !== 'anomali' ? 'Kırmızı ısınma yönüdür.' : '';
    if (isTh()) { const per = thPer(); return [ind.ad + ', ' + thName(per), u + (thPart(per) ? ' · ' + thPartTxt(per) : '')]; }
    if (isAy()) {
      const ay = AYLAR[st.ay - 1], cu = isCur(st.y);
      switch (st.m) {
        case 'yil': return [ind.ad + ', ' + yT(st.y), u + ' · aylık değer' + (cu ? '; ön veri, kesin değil' : '') + ' · renk sınırları 12 ayda aynı'];
        case 'anomali': return pcOn() ? [ind.ad + ', ' + yT(st.y) + ', normalden fark (%)', '1991–2020 ' + ay + ' normali ' + PCT_MIN + ' mm’nin altındaki hücreler boş. ' + yon]
          : [ind.ad + ', ' + yT(st.y) + ' anomalisi', u + ' · 1991–2020 ' + ay + ' normalinden fark' + (cu ? '; ön veri, kesin değil' : '') + '. ' + yon];
        case 'normal': return [ind.ad + ', ' + ay + ', 1991–2020 normali', u + ' · otuz ' + ay + ' ayının ortalaması · renk sınırları 12 ayda aynı'];
        case 'egilim': return [ind.ad + ', ' + ay + ' eğilimi, ' + st.d.replace('-', '–'), u + ' / 10 yıl · Sen eğimi. Soluk hücrelerde eğilim anlamlı değil.'];
        default: return [ind.ad + ', ' + ay + ', ' + st.b + '–' + (st.b + 29) + ' eksi ' + st.a + '–' + (st.a + 29), u + ' · iki otuz yıllık ortalamanın farkı. ' + yon];
      }
    }
    switch (st.m) {
      case 'yil': return isCur(st.y) ? [ind.ad + ', ' + curT(), u + (tamYil() ? ' · yıllık değer; kesin değil' : ' · yıl başından bugüne; tam yıllarla karşılaştırılamaz')] : [ind.ad + ', ' + st.y, u + ' · yıllık değer'];
      case 'anomali': if (pcOn()) return [ind.ad + ', ' + (isCur(st.y) ? curT() : st.y) + ', normalden fark (%)', (isCur(st.y) && !tamYil() ? 'Aynı dönemin ' : '') + '1991–2020 normali ' + PCT_MIN + ' mm’nin altındaki hücreler boş. ' + yon];
        return isCur(st.y) ? [ind.ad + ', ' + st.y + ' anomalisi (' + curSpan() + ')', u + ' · ' + ayni() + '1991–2020 normalinden fark. ' + yon] : [ind.ad + ', ' + st.y + ' anomalisi', u + ' · 1991–2020 normalinden fark. ' + yon];
      case 'normal': return [ind.ad + ', 1991–2020 normali', u + ' · otuz yıllık ortalama'];
      case 'egilim': return [ind.ad + ', eğilim ' + st.d.replace('-', '–'), u + ' / 10 yıl · Sen eğimi. Soluk hücrelerde eğilim anlamlı değil.'];
      default: return [ind.ad + ', ' + st.b + '–' + (st.b + 29) + ' eksi ' + st.a + '–' + (st.a + 29), u + ' · iki otuz yıllık ortalamanın farkı. ' + yon];
    }
  };
  // Haritanın başlığında ve PNG'de görünen tek cümle; aynı uyarı o sırada yan panelde yazılmaz
  const degisim = () => st.m === 'egilim' || st.m === 'fark';
  const haritaUyari = () => (isTh() || INDICES[st.g].su ? '' : isP() ? (degisim() ? YAGIS_EGILIM : '') : st.m === 'egilim' && st.d === PERIODS[0] && st.g !== 'DTR' ? ISINMA_ESKI : '');
  function renderLegend() {
    const L = cur, [t, s] = modeTitle(), n = L.palette.length, dk = haritaUyari();
    let h = `<div class="lg-title"><b>${t}</b><span>${s}</span>${dk ? `<strong>${dk}</strong>` : ''}</div><div class="lg-bar" style="grid-template-columns:repeat(${n},1fr)">` + L.palette.map(c => `<i style="background:${c}"></i>`).join('') + '</div><div class="lg-ticks">';
    $('legend').innerHTML = h + '</div>'; // çubuğun gerçek genişliği ölçülür (masaüstünde şeridin sağ sütunu)
    const skip = $('legend').querySelector('.lg-bar').clientWidth / n < 40 ? 2 : 1;
    L.edges.forEach((e, k) => { if (k % skip === 0 || skip === 1) h += `<span style="left:${(k + 1) / n * 100}%">${fmtEdge(e, L)}</span>`; });
    h += '</div>';
    let extra = '<span class="lg-x"><i class="miss"></i>' + (isAy() && st.m === 'egilim' ? 'Bütün yıllar aynı' : 'Veri yok') + '</span>';
    if (st.m === 'egilim' && !isTh()) extra += '<span class="lg-x"><i class="weak"></i>Eğilim anlamlı değil</span>';
    $('legend').innerHTML = h + '<div class="lg-extra">' + extra + '</div>';
  }
  // ---- haritayı PNG olarak indir (çizim: png.js, yalnız düğmeye basılınca yüklenir) ----
  let pngVar = false, pngSuruyor = false;
  const pngDurum = v => { if (v !== undefined) pngVar = v; $('png').disabled = !pngVar || pngSuruyor; };
  function pngBilgi() { // düğmeye basıldığı andaki seçim
    const ind = IN(), u = ind.birim, th = isTh(), per = th ? thPer() : null, egim = !th && st.m === 'egilim', cu = !th && (st.m === 'yil' || st.m === 'anomali') && isCur(st.y);
    const birim = pcOn() ? '%' : egim ? farkB(u) + ' / 10 yıl' : !th && (st.m === 'anomali' || st.m === 'fark') ? farkB(u) : u;
    const [baslik, s] = modeTitle();
    // birim lejantta yazıldığı için alt satırdan çıkar
    let alt = (s.startsWith(u) ? s.split(' · ').slice(1) : [s]).filter(x => !/^(renk sınırları|yıllık değer$|aylık değer$)/.test(x)).join(' · ').trim();
    if (cu && !isAy() && !pcOn()) alt = tamYil() ? (st.m === 'yil' ? 'Kesin değil.' : '1991–2020 normalinden fark, kesin değil.') : st.m === 'yil' ? 'Tam yıllarla karşılaştırılamaz, kesin değil.' : 'Aynı dönemin 1991–2020 normalinden fark, kesin değil.';
    alt = alt.charAt(0).toLocaleUpperCase('tr') + (alt.includes('. ') ? alt.slice(1) : alt.slice(1).replace(/\.$/, ''));
    const iki = n => String(n).padStart(2, '0'), ay = !th && isAy() ? iki(st.ay) : '';
    const yil = cu && !ay ? mcur().first + '_' + mcur().through : st.y + (ay && '-' + ay);
    const ad = th ? (per.k === 'ay' ? (m => (thPart(per) ? m + '-01_' + thThrough : m))(per.y + '-' + iki(per.m)) : per.k === 'jja' ? per.y + '_yaz' : thPart(per) ? per.y + '-01-01_' + thThrough : String(per.y))
      : st.m === 'yil' ? yil : st.m === 'anomali' ? yil + '_anomali' + (pcOn() ? '_yuzde' : '')
        : (ay && 'ay' + ay + '_') + (st.m === 'normal' ? 'normal_1991-2020' : egim ? 'egilim_' + st.d : `fark_${st.b}-${st.b + 29}_eksi_${st.a}-${st.a + 29}`);
    return {
      baslik, alt, dikkat: haritaUyari(), birim, palette: cur.palette, edges: cur.edges.map(e => fmtEdge(e, cur)), katman: { cls: cur.cls, palette: cur.palette, sig: cur.sig },
      bos: maskList.some(c => cur.cls[c] === 255) ? (pcOn() ? 'Normali ' + PCT_MIN + ' mm’nin altında' : isAy() && egim ? 'Bütün yıllar aynı' : 'Veri yok') : '', soluk: egim ? 'Eğilim anlamlı değil' : '',
      uyari: !th && isP() ? 'Yeniden analiz verisi, istasyon ölçümü değildir.' : '',
      kaynak: (th ? 'ERA5-Land ve ERA5' : 'ERA5-Land') + ', Copernicus · iklimanaliz.com.tr · Sınırlar: Natural Earth', dosya: `iklimanaliz_${st.g}_${ad}.png`,
    };
  }
  $('png').addEventListener('click', async () => {
    const b = pngBilgi(); pngSuruyor = true; pngDurum();
    try { await (await import('./png.js?v=3')).indir(b, mapApi); } catch (e) { console.error(e); $('bildirim').textContent = 'Görsel hazırlanamadı. Yeniden deneyin.'; }
    pngSuruyor = false; pngDurum();
  });
  const fmtEdge = (e, L) => { const d = L.edec ?? L.dec; return L.diverging ? sgn(e, d) : fmt(e, d); };

  // ---- seçim ve panel ----
  const model = () => {
    const ind = IN();
    return st.il >= 0 ? { kind: 'il', list: provCells[st.il] } : { kind: 'cell', c: st.cell, ind };
  };
  const nearestCap = c => { let b = 0, bd = 1e9; iller.forEach((il, i) => { const d = core.distKm(cells.lat[c], cells.lon[c], il.lat, il.lon); if (d < bd) { bd = d; b = i; } }); return { i: b, km: bd }; };

  const hucreAd = c => iller[provOf[c]].ad + ' ilinde bir hücre';
  const hucreAlt = (c, cap) => latlon(c) + ' · ' + iller[cap.i].ad + ' il merkezine ' + fmt(cap.km, 0) + ' km';
  const ilAlt = n => fmt(n, 0) + ' hücrenin alan ağırlıklı ortalaması';

  const chartSel = createChart($('grafik'), { height: 270, onHover: y => hoverReadout(y, 'sel'), onPick: y => pickYear(y) });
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
      el.textContent = c && Number.isFinite(c.value) ? curT() + ': ' + birimli(fmt(c.value, o.dec), ind.birim) + (Number.isFinite(c.normal) ? ' · ' + (ayni() ? 'aynı dönemin normalinden ' : 'normalden ') + sgn(c.value - c.normal, o.decN) : '') : curT() + ': veri yok';
      return;
    }
    const v = o.values[yy - Y0];
    el.textContent = Number.isFinite(v) ? yT(yy) + ': ' + birimli(fmt(v, o.dec), ind.birim) + (Number.isFinite(o.normal) ? ' · normalden ' + sgn(v - o.normal, o.decN) : '') : yT(yy) + ': veri yok';
  }

  const seyrek = xs => { const d = decFor(IN(), true), m = new Map(); let n = 0, k = 0; for (const x of xs) if (Number.isFinite(x)) { const t = x.toFixed(d); n++; m.set(t, (m.get(t) || 0) + 1); k = Math.max(k, m.get(t)); } return n === k; };
  function trendInfo(series, ix, cellId, areaMode) {
    const years = core.yearsOf(ix), out = [];
    for (const per of PERIODS) {
      const [a, b] = per.split('-').map(Number), ts = [], xs = [];
      years.forEach((y, i) => { if (y >= a && y <= b) { ts.push(y); xs.push(series[i]); } });
      // aylık: dönemdeki bütün yıllar aynıysa eğilim tanımsızdır (dosyadaki kuralla aynı; alan ortalamasında gösterim basamağında)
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
  // hücrede p dosyada 1/254 adımla saklıdır; 0,01'in altı ayrıştırılmaz
  const hucreP = p => (p < 0.01 ? 'p < 0,01' : fmtP(p));
  function trendHTML(tr, ind, areaMode) {
    const dec = tdecN(), u = farkB(ind.birim) + ' / 10 yıl';
    return tr.slice().reverse().map(t => {
      const per = `<b>${t.per.replace('-', '–')}</b>`;
      if (t.seyrek) return `<p>${per} Eğilim tanımsız: ${AYLAR[st.ay - 1]} ayında bütün yılların değeri aynı.</p>`;
      if (t.none) return `<p>${per} Eğilim hesaplanamadı (yeterli veri yok).</p>`;
      const dir = t.slope10 > 0 ? 'artış' : t.slope10 < 0 || !isAy() ? 'azalış' : 'değişim', sinandi = areaMode || t.fdr !== 255;
      const w = !sinandi ? 'Sınanamadı, seri neredeyse sabit' : (areaMode ? t.p < 0.05 : t.fdr === 1) ? 'Anlamlı ' + dir : 'Anlamlı değil';
      return `<p>${per} <span class="sl">${sgn(t.slope10, dec)} ${u}</span> <span class="an">${w}</span><span class="ci">%90 aralığı ${sgn(t.lo10, dec)} … ${sgn(t.hi10, dec)}${sinandi && Number.isFinite(t.p) ? ' · ' + (areaMode ? fmtP(t.p) : hucreP(t.p)) : ''}${t.fdr === 1 && isAy() && t.slope10 === 0 ? ' · yılların çoğunda değer aynı olduğu için eğim sıfır' : ''}</span></p>`;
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
  const decFor = (ind, areaMode) => ind.yagis ? (areaMode ? ind.decA : ind.dec) : ind.birim === '°C gün' ? 0 : ['gün', 'saat', 'gece'].includes(ind.birim) ? (areaMode ? 1 : 0) : 1;

  function renderPanel(ix) {
    const ind = IN(), m = model();
    let series, normal, areaMode = m.kind === 'il', tr, title, sub;
    if (m.kind === 'il') {
      series = core.areaSeries(ix, cells, m.list); normal = core.areaNormal(ix, cells, m.list);
      title = iller[st.il].ad + ' (il ortalaması)'; sub = ilAlt(m.list.length);
    } else {
      const c = m.c; series = core.cellSeries(ix, c); normal = core.normalAt(ix, c);
      const cap = nearestCap(c);
      title = hucreAd(c); sub = hucreAlt(c, cap);
    }
    const dec = decFor(ind, areaMode), decN = decNFor(ind, areaMode, dec);
    tr = trendInfo(series, ix, m.c, areaMode);
    let curP = null;
    if (ix.cur) curP = m.kind === 'il' ? core.areaCur(ix.cur, cells, m.list) : { value: core.curValueAt(ix.cur, m.c), normal: core.curNormalAt(ix.cur, m.c) };
    const md = buildModel(ix, series, normal, tr, dec, areaMode, curP);
    $('pBaslik').textContent = title; $('pAlt').textContent = sub; $('pGovde').hidden = false;
    const yi = st.y - Y0, cs = isCur(st.y), vSel = cs ? (curP ? curP.value : NaN) : series[yi], nSel = cs ? (curP ? curP.normal : NaN) : normal;
    const { lo, hi, yLo, yHi } = md.stats;
    $('anahtar').innerHTML = row((isAy() ? AYLAR[st.ay - 1] + ' normali' : 'Normal') + ' 1991–2020', Number.isFinite(normal) ? birimli(fmt(normal, decN), ind.birim) : 'yok')
      + (cs ? row(curT(), Number.isFinite(vSel) ? birimli(fmt(vSel, dec), ind.birim) + (Number.isFinite(nSel) ? curFark(vSel, nSel, decN) : '') : 'veri yok')
        : row(isAy() ? yT(st.y) : st.y + ' değeri', Number.isFinite(vSel) ? birimli(fmt(vSel, dec), ind.birim) + (Number.isFinite(nSel) ? `<small>normalden ${sgn(vSel - nSel, decN)}${pctTxt(vSel, nSel)}</small>` : '') : 'veri yok'))
      + row('En yüksek', birimli(fmt(hi, dec), ind.birim) + `<small>${yHi}</small>`) + row('En düşük', birimli(fmt(lo, dec), ind.birim) + `<small>${yLo}</small>`);
    store.sel = { values: series, normal, dec, decN, cur: curP, idle: (md.sel != null ? '' : md.idle) };
    chartSel.update(md);
    hoverReadout(null, 'sel');
    $('grafikAnahtar').innerHTML = chartKey(ind, !!curP);
    $('egilimler').innerHTML = trendHTML(tr, ind, areaMode);
    $('csv').onclick = () => downloadCsv(ix, series, normal, m, curP);
    const btn = $('ilBtn');
    if (m.kind === 'cell') { btn.hidden = false; btn.textContent = iller[provOf[m.c]].ad + ' il ortalaması'; btn.onclick = () => selectProvince(provOf[m.c]); }
    else if (m.kind === 'il') { btn.hidden = false; btn.textContent = 'Hücre seçimine dön'; btn.onclick = () => { selectCell(core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) >= 0 ? core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) : provCells[st.il][0]); }; }
    else btn.hidden = true;
    $('uyari1').textContent = m.kind === 'il' ? 'Yeniden analiz hücrelerinin ortalamasıdır, istasyon ölçümü değildir.' : 'Yeniden analiz değeridir, istasyon ölçümü değildir.';
  }
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const chartKey = (ind, part) => {
    const u = ind.dir > 0, ust = u ? 'üstü' : 'altı', alt = u ? 'altı' : 'üstü', P = ind.yagis;
    return [['k-norm', '1991–2020 normali'], [P ? 'k-wet' : 'k-warm', 'normalin ' + ust + (ind.su ? '' : P ? ' (ıslak)' : u ? '' : ' (sıcak)')], [P ? 'k-dry' : 'k-cold', 'normalin ' + alt + (ind.su ? '' : P ? ' (kurak)' : u ? '' : ' (soğuk)')],
      ['k-run', '10 yıllık ortalama'], ['k-t2', 'eğilim ' + aralik(PERIODS[1])], ['k-t1', 'eğilim ' + aralik(PERIODS[0])]].concat(part ? [['k-part', isAy() ? curT() : yc() + (tamYil() ? ', ön veri' : ', yıl içi')]] : [])
      .map(([c, t]) => `<span class="ki"><span class="k ${c}"></span>${t}</span>`).join('');
  };

  function renderStrip(ix) {
    const ind = IN(), dec = decFor(ind, true), decN = decNFor(ind, true, dec);
    const series = core.areaSeries(ix, cells, maskList), normal = core.areaNormal(ix, cells, maskList);
    const curA = ix.cur ? core.areaCur(ix.cur, cells, maskList) : null;
    const tr = trendInfo(series, ix, -1, true), md = buildModel(ix, series, normal, tr, dec, true, curA);
    store.tr = { values: series, normal, dec, decN, cur: curA, idle: md.sel != null ? '' : md.idle };
    chartTr.update(md); hoverReadout(null, 'tr');
    $('sBaslik').textContent = 'Türkiye ortalaması';
    $('sAlt').textContent = ind.ad + (isAy() ? ', ' + AYLAR[st.ay - 1] : '') + ' · ' + ilAlt(maskList.length);
    const yi = st.y - Y0, cs = isCur(st.y), v = cs ? (curA ? curA.value : NaN) : series[yi], nv = cs ? (curA ? curA.normal : NaN) : normal;
    let h = row((isAy() ? AYLAR[st.ay - 1] + ' normali' : 'Normal') + ' 1991–2020', birimli(fmt(normal, decN), ind.birim))
      + (cs ? row(curT(), Number.isFinite(v) ? birimli(fmt(v, dec), ind.birim) + curFark(v, nv, decN) : 'veri yok')
        : row(isAy() ? yT(st.y) : st.y + ' değeri', Number.isFinite(v) ? birimli(fmt(v, dec), ind.birim) + `<small>normalden ${sgn(v - nv, decN)}${pctTxt(v, nv)}</small>` : 'veri yok'));
    for (const t of tr.slice().reverse()) {
      if (t.none && !t.seyrek) continue;
      const tt = ix.trend[t.per]; let tested = 0, sig = 0, up = 0, down = 0;
      for (const c of maskList) { const f = tt.fdr[c]; if (f !== 255) tested++; if (f === 1) { sig++; if (tt.slope[c] > 0) up++; else if (tt.slope[c] < 0) down++; } }
      const sifir = sig - up - down, pay = tested ? `Anlamlı hücre: ${sig && sig * 100 / tested < .5 ? '%1’den az' : sig < tested && sig * 100 / tested >= 99.5 ? '%99’dan çok' : '%' + fmt(sig * 100 / tested, 0)} (${fmt(up, 0)} artış, ${fmt(down, 0)} azalış${sifir ? ', ' + fmt(sifir, 0) + ' hücrede eğim sıfır' : ''})` : 'Sınanabilen hücre yok';
      h += t.none ? row('Eğilim ' + t.per.replace('-', '–'), `tanımsız<small>${pay}</small>`)
        : row('Eğilim ' + t.per.replace('-', '–'), `${sgn(t.slope10, tdecN())} ${farkB(ind.birim)} / 10 yıl<small>%90 aralığı ${sgn(t.lo10, tdecN())} … ${sgn(t.hi10, tdecN())} · ${fmtP(t.p)}<br>${pay}</small>`);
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
    } else if (curP && mcur()) { // güncel yıl: normal sütunu aynı takvim penceresinin normalidir
      const f = x => (Number.isFinite(x) ? +x.toFixed(3) : '');
      s += `${yc()},${f(curP.value)},${f(curP.normal)},${Number.isFinite(curP.value) && Number.isFinite(curP.normal) ? f(curP.value - curP.normal) : ''},"kesin degil; ${mcur().first} - ${mcur().through}; normal = 1991-2020 ayni takvim penceresi"\n`;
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
  function nudge(dx, dy) { // haritada Shift + ok
    if (st.cell < 0) return;
    const c = cells.grid[(cells.iy[st.cell] + dy) * core.GRID.nlon + cells.ix[st.cell] + dx];
    if (c >= 0 && c !== undefined && cells.mask[c]) { selectCell(c); mapApi.flyTo(cells.lon[c], cells.lat[c]); } else $('bildirim').textContent = 'Bu yönde seçilebilir hücre yok.';
  }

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
      document.body.setAttribute('aria-busy', 'true'); pngDurum(false);
      try { ix = await (ay ? getAylik(st.g, ay) : getIndex(st.g)); ix.code = key; } catch (e) { console.error(e); if (my === token) { syncControls(); $('legend').innerHTML = '<div class="lg-title"><b>Yüklenemedi</b><span>' + INDICES[st.g].ad + '</span></div>'; $('bildirim').textContent = (ay ? 'Aylık dosya' : 'Gösterge dosyası') + ' yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.'; document.body.removeAttribute('aria-busy'); } return; }
      if (my !== token) return;
      document.body.removeAttribute('aria-busy'); ixNow = ix;
    }
    if (st.y > yMaxNow()) st.y = yMaxNow();
    cur = layerFor(ix);
    const none = !cur.cls.some(v => v !== 255);
    mapApi.setLayer({ cls: cur.cls, palette: cur.palette, sig: cur.sig });
    mapApi.setSelected(st.il >= 0 ? -1 : st.cell, st.il);
    renderLegend(); pngDurum(!none);
    $('bildirim').textContent = uyar || (none ? isAy() ? (st.m === 'egilim' ? 'Bu ayda eğilim hiçbir hücrede tanımlı değil: bütün yılların değeri aynı.' : 'Bu görünüm için veri yok.') : (isCur(st.y) ? 'Bu gösterge için güncel yıl verisi yok.' : st.y === Y0 && (st.m === 'yil' || st.m === 'anomali') ? INDICES[st.g].ad + ' için ' + Y0 + ' değeri yok (kış göstergeleri 1951’de başlar).' : 'Bu görünüm için veri yok.') : $('bildirim').textContent);
    renderPanel(ix); renderStrip(ix); syncControls(); syncUrl();
  }
  function syncControls() {
    const th = isTh();
    document.querySelectorAll('#modlar button').forEach(b => {
      b.setAttribute('aria-pressed', th ? b.dataset.m === 'yil' : b.dataset.m === st.m);
      // disabled yerine aria-disabled: düğme odaklanabilir kalır, üzerine gelince nedeni (title) görünür; tıklama aşağıda yok sayılır
      const off = th && b.dataset.m !== 'yil';
      if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      b.title = off ? 'Termal kayıt ' + TY0 + ' yılında başladığı için hesaplanmaz.' : '';
      if (b.dataset.m === 'yil') b.textContent = th ? 'Değer' : 'Yıl';
    });
    $('altTermal').hidden = !th; $('termNot').hidden = !th; $('grafik').hidden = th; $('grafikT').hidden = !th; $('egilimler').hidden = th;
    $('sGrafik').hidden = th; $('sGrafikT').hidden = !th; $('termalBilgi').hidden = !th && !isI(); $('uyari1').hidden = false;
    document.querySelectorAll('.caveats .th').forEach(e => { e.hidden = !th && !isI(); }); $('uyariEski').hidden = th || isP() || !!haritaUyari();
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
    $('yil').max = yMaxNow();
    $('altYuzde').hidden = !(P && IN().toplam && st.m === 'anomali');
    document.querySelectorAll('#altYuzde button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.pc === '1') === st.pc));
    $('uyariYagis').hidden = !P || !!INDICES[st.g].su; $('uyariYagisEgilim').hidden = !P || !!INDICES[st.g].su || degisim();
    $('curBilgi').hidden = th || ayM || !isCur(st.y) || !(st.m === 'yil' || st.m === 'anomali');
    if (!$('curBilgi').hidden) $('curBilgi').textContent = tamYil() ? `${st.y} verisi ön veridir, kesin değildir.` : `${st.y} verisi ${curSpan()} dönemini kapsar ve kesin değildir; anomali aynı dönemin normaline göredir.`;
    if (th) syncTermControls();
    $('altYil').hidden = th || !(st.m === 'yil' || st.m === 'anomali'); $('altEgilim').hidden = th || st.m !== 'egilim'; $('altFark').hidden = th || st.m !== 'fark';
    document.querySelectorAll('#altEgilim button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === st.d));
    $('yil').value = st.y;
    if (isCur(st.y)) $('yilOut').innerHTML = ayM ? `${st.y}<small>kesin değil</small>` : `${st.y}<small>${curSpan()}</small>`; else $('yilOut').textContent = st.y;
    $('yilOut').classList.toggle('cur', isCur(st.y)); document.querySelector('.yearrow').classList.toggle('cur', isCur(st.y));
    $('tanim').innerHTML = `<b>${IN().ad}</b> ${th ? '' : `<span class="code">${kodu(st.g).replace('_', ' ')}</span> `}· ${IN().tanim} Birim: ${IN().birim}.${IN().not ? ' ' + IN().not : ''}${ayVar || th ? '' : ` <span id="donemNot">Aylık yok: ${ayYok(st.g)}</span>`}`;
    const nm = IN().ad + (ayM ? ', ' + AYLAR[st.ay - 1] : '');
    document.title = nm + (th ? ' · Termal konfor, ' + THARA + ' · İklimAnaliz' : ` · Türkiye ${INDICES[st.g].su ? 'buharlaşma' : P ? 'yağış' : isI() ? 'ısı stresi' : 'sıcaklık'} atlası, ${ARA} · İklimAnaliz`);
  }

  selG.addEventListener('change', () => { st.g = selG.value; stopPlay(); refresh(); });
  $('modlar').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !isTh()) { st.m = b.dataset.m; stopPlay(); refresh(); } });
  let sonAy = st.ay || +(scur ? scur.through.slice(5, 7) : 7);
  $('donemSec').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.getAttribute('aria-disabled')) return; st.ay = b.dataset.p === 'ay' ? sonAy : 0; stopPlay(); refresh(); });
  $('ay').addEventListener('change', e => { st.ay = sonAy = +e.target.value; refresh(); });
  $('altYuzde').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.pc = b.dataset.pc === '1'; refresh(); } });
  $('altEgilim').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.d = b.dataset.d; refresh(); } });
  $('yil').addEventListener('input', e => { st.y = +e.target.value; stopPlay(); refresh(); });
  $('donemA').addEventListener('change', e => { st.a = +e.target.value; refresh(); });
  $('donemB').addEventListener('change', e => { st.b = +e.target.value; refresh(); });
  const layerOpts = () => mapApi.setOptions({ relief: $('kRelief').checked, provinces: $('kIl').checked, cities: $('kKent').checked });
  for (const id of ['kRelief', 'kIl', 'kKent']) $(id).addEventListener('change', layerOpts);
  $('denetim').addEventListener('submit', e => e.preventDefault());

  let timer = 0;
  function stopPlay() { clearInterval(timer); timer = 0; const b = $('oynat'); b.textContent = 'Oynat'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Yılları sırayla oynat'); const c = $('termOynat'); c.textContent = 'Oynat'; c.setAttribute('aria-pressed', 'false'); c.setAttribute('aria-label', 'Ayları sırayla oynat'); }
  $('oynat').addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    const b = $('oynat'); b.textContent = 'Durdur'; b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Oynatmayı durdur');
    if (st.y >= Y1) st.y = Y0 - 1;
    timer = setInterval(() => { if (st.y >= yMaxNow()) { stopPlay(); return; } st.y++; refresh(); }, 420);
  });


  // ================= termal konfor (UTCI) =================
  const thCache = new Map(); let thNow = null;
  const getTherm = code => {
    if (!thCache.has(code)) {
      const cfg = { ...THERMAL[code], scale: tmeta && tmeta.indices[code] ? tmeta.indices[code].scale : (code === 'dmax_mean' ? 0.01 : 1) };
      thCache.set(code, Promise.all([getBuf(TBASE + code + '_monthly.bin'), getBuf(TBASE + code + '_annual.bin')])
        .then(([mon, ann]) => core.parseThermal(cfg, { mon, ann }, N, tmeta.years)).catch(err => { thCache.delete(code); throw err; }));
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
    $('termYil').innerHTML = THY.map(y => `<button type="button" data-ty="${y}" aria-pressed="${st.ty === y}">${y}${st.tp === 'yil' && thPart({ k: 'yil', y }) ? ' (' + thSpan + ')' : ''}</button>`).join('');
    $('termAyRow').hidden = st.tp !== 'ay'; $('termYil').hidden = st.tp === 'ay';
    $('termAy').value = st.tl;
    const per = thMY(st.tl), part = thPart({ k: 'ay', ...per });
    $('termAyOut').innerHTML = AYLAR[per.m - 1] + ' ' + per.y + (part ? `<small>${thPartTxt({ k: 'ay' })}</small>` : '');
    $('termAyOut').classList.toggle('cur', part);
    const p = thPer();
    $('termNot').textContent = 'Aylık görünüm ' + TY0 + ' yılında başlar.' + (imeta ? ' ' + Y0 + '’den bu yana değişim için “yıllık” ısı stresi göstergelerini seçin.' : '') + (thPart(p) ? ' Seçili dönem ' + dayTr(thThrough) + ' ' + thThrough.slice(0, 4) + ' gününde biter ve kesin değildir.' : '') + (p.k === 'ay' && p.y === 2026 && p.m === 6 ? ' Haziran 2026’da bazı hücrelerde veri eksiktir.' : '');
  }
  const thSeriesVals = (t, fn) => { const o = {}; for (const y of TYS) o[y] = Array.from({ length: 12 }, (_, i) => fn({ k: 'ay', y, m: i + 1 })); return o; };
  const thRefs = () => (st.g === 'dmax_mean' ? [{ v: 32, text: '32 °C kuvvetli' }, { v: 38, text: '38' }] : []);
  function thModel(t, valueOf, dec) {
    const cfg = THERMAL[st.g], values = thSeriesVals(t, valueOf), per = thPer(), u = cfg.birim;
    const all = []; for (const y of TYS) values[y].forEach((v, i) => { if (Number.isFinite(v)) all.push([v, y, i + 1]); });
    const best = all.reduce((b, x) => (!b || x[0] > b[0] ? x : b), null);
    const aria = `${cfg.ad}, aylık değerler, ${TYS.join(', ')}.` + (best ? ` En yüksek ay ${AYLAR[best[2] - 1]} ${best[1]}: ${fmt(best[0], dec)} ${u}.` : '');
    return { values, best, model: { years: TYS, values, dec, unit: u, sel: per.k === 'ay' ? { y: per.y, m: per.m } : null, partial: { y: +thThrough.slice(0, 4), m: +thThrough.slice(5, 7), span: thSpan }, refs: thRefs(), aria } };
  }
  const thKeys = (valueOf, best, dec) => {
    const cfg = THERMAL[st.g], u = cfg.birim, per = thPer(), f = v => (Number.isFinite(v) ? fmt(v, dec) + ' ' + u : 'veri yok');
    const ann = y => ({ k: cfg.jja === 'file' ? 'jja' : 'yil', y });
    const annName = y => cfg.jja === 'file' ? 'Yaz ' + y + ' (HAZ–AĞU)' : y + ' yıllık';
    return row(thName(per), f(valueOf(per)) + (thPart(per) ? `<small>${thPartTxt(per)}</small>` : ''))
      + row('En yüksek ay', best ? fmt(best[0], dec) + ' ' + u + `<small>${AYLAR[best[2] - 1]} ${best[1]}</small>` : 'veri yok')
      + TYS.filter(y => per.k === 'ay' || per.y !== y).map(y => row(annName(y), f(valueOf(ann(y))) + (thPart(ann(y)) ? `<small>${thPartTxt({ k: 'yil' })}</small>` : ''))).join('');
  };
  function thHover(h, which) {
    const o = store[which]; if (!o) return;
    const el = $(which === 'sel' ? 'okuma' : 'sOkuma');
    if (!h) { el.textContent = o.idle; return; }
    const v = o.values[h.y][h.m - 1], per = { k: 'ay', y: h.y, m: h.m };
    el.textContent = thName(per) + ': ' + (Number.isFinite(v) ? fmt(v, o.dec) + ' ' + o.unit : 'veri yok') + (thPart(per) ? ' · ' + thPartTxt(per) : '');
  }
  function renderPanelTh(t) {
    const cfg = THERMAL[st.g], m = model(), areaMode = m.kind === 'il', dec = thDec(areaMode);
    const valueOf = per => (areaMode ? core.thArea(t, cells, m.list, c => core.thValue(t, per, c)) : core.thValue(t, per, m.c));
    if (areaMode) { $('pBaslik').textContent = iller[st.il].ad + ' (il ortalaması)'; $('pAlt').textContent = ilAlt(m.list.length); }
    else { const cap = nearestCap(m.c); $('pBaslik').textContent = hucreAd(m.c); $('pAlt').textContent = hucreAlt(m.c, cap); }
    $('pGovde').hidden = false;
    const { best, model: md } = thModel(t, valueOf, dec);
    $('anahtar').innerHTML = thKeys(valueOf, best, dec);
    store.sel = { values: md.values, dec, unit: cfg.birim, idle: 'Grafikte bir aya gelin; tıklayınca harita o aya geçer.' };
    chartSelT.update(md); thHover(null, 'sel');
    $('grafikAnahtar').innerHTML = [['k-bar', 'aylık değer (' + cfg.birim + ')'], ['k-part', 'bitmemiş ay']].concat(st.g === 'dmax_mean' ? [['k-ref', 'UTCI 32 ve 38 °C']] : []).map(([c, x]) => `<span class="ki"><span class="k ${c}"></span>${x}</span>`).join('');
    $('csv').onclick = () => downloadCsvTh(t, valueOf, m);
    const btn = $('ilBtn');
    if (m.kind === 'cell') { btn.hidden = false; btn.textContent = iller[provOf[m.c]].ad + ' il ortalaması'; btn.onclick = () => selectProvince(provOf[m.c]); }
    else if (m.kind === 'il') { btn.hidden = false; btn.textContent = 'Hücre seçimine dön'; btn.onclick = () => { selectCell(core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) >= 0 ? core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) : provCells[st.il][0]); }; }
    else btn.hidden = true;
    $('uyari1').textContent = areaMode ? 'Yeniden analiz hücrelerinin ortalamasıdır, istasyon ölçümü değildir.' : 'Yeniden analiz değeridir, istasyon ölçümü değildir.';
  }
  function renderStripTh(t) {
    const cfg = THERMAL[st.g], dec = thDec(true), valueOf = per => core.thArea(t, cells, maskList, c => core.thValue(t, per, c));
    const { best, model: md } = thModel(t, valueOf, dec);
    $('sBaslik').textContent = 'Türkiye ortalaması';
    $('sAlt').textContent = cfg.ad + ' · ' + ilAlt(maskList.length);
    store.tr = { values: md.values, dec, unit: cfg.birim, idle: 'Grafikte bir aya gelin.' };
    chartTrT.update(md); thHover(null, 'tr');
    $('sAnahtar').innerHTML = thKeys(valueOf, best, dec);
  }
  function downloadCsvTh(t, valueOf, m) {
    const cfg = THERMAL[st.g], u = UNIT_ASCII[cfg.birim] || 'birim';
    let s = `yil,ay,${st.g}_${u},not\n`;
    for (const y of THY) for (let mo = 1; mo <= 12; mo++) {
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
      document.body.setAttribute('aria-busy', 'true'); pngDurum(false);
      try { t = await getTherm(st.g); } catch (e) { console.error(e); if (my === token) { $('bildirim').textContent = 'Termal gösterge dosyası yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.'; document.body.removeAttribute('aria-busy'); } return; }
      if (my !== token) return;
      document.body.removeAttribute('aria-busy'); thNow = t;
    }
    cur = layerTh(t);
    const none = !cur.cls.some(v => v !== 255);
    mapApi.setLayer({ cls: cur.cls, palette: cur.palette, sig: null });
    mapApi.setSelected(st.il >= 0 ? -1 : st.cell, st.il);
    renderLegend(); pngDurum(!none);
    $('bildirim').textContent = none ? 'Bu dönem için termal veri yok.' : '';
    renderPanelTh(t); renderStripTh(t); syncControls(); syncUrl();
  }
  const pickMonth = h => { st.tp = 'ay'; st.tl = (h.y - TY0) * 12 + h.m - 1; refresh(); };
  const chartSelT = createMonthChart($('grafikT'), { height: 230, onHover: h => thHover(h, 'sel'), onPick: pickMonth });
  const chartTrT = createMonthChart($('sGrafikT'), { height: 230, onHover: h => thHover(h, 'tr'), onPick: pickMonth });
  $('termDonem').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.tp = b.dataset.tp; stopPlay(); refresh(); } });
  $('termYil').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.ty = +b.dataset.ty; refresh(); } });
  $('termAy').addEventListener('input', e => { st.tl = +e.target.value; stopPlay(); refresh(); });
  $('termOynat').addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    const b = $('termOynat'); b.textContent = 'Durdur'; b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Oynatmayı durdur');
    const son = THY.length * 12 - 1; if (st.tl >= son) st.tl = -1;
    timer = setInterval(() => { if (st.tl >= son) { stopPlay(); return; } st.tl++; refresh(); }, 700);
  });

  layerOpts();
  if (st.il >= 0) ilSel.value = st.il;
  await refresh();
  if (location.hash.length > 1) document.getElementById(location.hash.slice(1))?.scrollIntoView();   // içerik dolunca hedef aşağı kaymış olur
  if (st.cell >= 0) mapApi.flyTo(cells.lon[st.cell], cells.lat[st.cell]);
  window.__atlas = { st, core, getTherm, getIndex, getAylik, cells, get cur() { return cur; }, refresh, selectCell, selectProvince, mapApi };
})();
