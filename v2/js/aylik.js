// Aylık kip (takvim ayı başına): tanımlar, sabit renk sınırları ve dosya okuyucu. Yalnız “Aylık” seçilince yüklenir.
// Veri: veri/aylik/<KOD>_<AA>.ikz; satırlar: 76 yıl, normal, 2 eğim, 2 p+FDR (bkz. veri/aylik/meta.json).
import { INDICES, THERMAL } from './indices.js?v=10';
import { loadPacked, neighbours } from './paket.js?v=2';

const BASE = new URL('../../veri/aylik/', import.meta.url).href, IBASE = new URL('../../veri/isi/aylik/', import.meta.url).href, TBASE = new URL('../../veri/termal/', import.meta.url).href;
const V = 2; // paket yeniden üretilirse artırılır
export const MISSING = -32768;

const AD = {
  TMEAN: ['Ortalama sıcaklık', 'Aydaki günlük ortalama sıcaklıkların (24 saatlik değerlerin ortalaması) ortalaması.'],
  TXMEAN: ['Ortalama en yüksek sıcaklık', 'Aydaki günlük en yüksek sıcaklıkların ortalaması.'],
  TNMEAN: ['Ortalama en düşük sıcaklık', 'Aydaki günlük en düşük sıcaklıkların ortalaması.'],
  DTR: ['Günlük sıcaklık aralığı', 'Günlük en yüksek ile en düşük sıcaklık arasındaki farkın aylık ortalaması.'],
  HDWN: [null, INDICES.HDWN.tanim + ' Olay sıcak günün tarihine yazılır; ayın son gününde izleyen gece sonraki aya sarkar.'],
  PRCPTOT: ['Aylık yağış toplamı (ıslak günler)', null],
  PTOT: ['Aylık toplam yağış (tüm günler)', null],
  Rx1day: ['Ayın en yağışlı günü (Rx1day)', 'Ay içindeki en büyük günlük yağış.'],
  UTCI32: [THERMAL.h32.ad, null], UTCI38: [THERMAL.h38.ad, null], UTCIGECE: [THERMAL.unrelieved_nights.ad, null],
  UTCIMAX: ['Günlük en yüksek UTCI ortalaması', 'Aydaki günlük en yüksek UTCI değerlerinin ortalaması.'],
  UTCISERI: ['Ayın en uzun kesintisiz ısı stresi (UTCI ≥ 32 °C)', 'Ay içinde başlayan, UTCI’nin ardışık saatlerde en az 32 °C kaldığı en uzun süre.'],
};
// Sınıf sınırları bütün aylar için aynıdır; böylece aynı renk Ocak'ta da Temmuz'da da aynı değeri gösterir.
// Adımlar, 12 ayın 98. persantillerinden seçildi (en değişken ayda uç sınıflar dolabilir). deger: tek yönlü sınırlar; sapma/egim/fark: 0 merkezli skalanın adımı (−4…+4 adım, 9 sınır).
const D = (deger, sapma, egim, fark) => ({ deger, sapma, egim, fark });
const GUN = [1, 3, 6, 10, 15, 20, 25, 30];
export const SINIR = {
  TMEAN: D([-5, 0, 5, 10, 15, 20, 25, 30], 1, .25, .5),
  TXMEAN: D([0, 5, 10, 15, 20, 25, 30, 35], 1, .25, .5),
  TNMEAN: D([-10, -5, 0, 5, 10, 15, 20, 25], 1, .25, .5),
  DTR: D([4, 6, 8, 10, 12, 14, 16, 18], .5, .1, .2),
  TR: D(GUN, 3, 1, 2),
  TX30: D(GUN, 3, 1, 2),
  TX35: D(GUN, 3, 1, 2),
  FD: D(GUN, 3, .5, 1),
  HDWN: D(GUN, 3, 1, 2),
  PTOT: D([5, 15, 30, 50, 75, 100, 150, 200], 25, 3, 8),
  PRCPTOT: D([5, 15, 30, 50, 75, 100, 150, 200], 25, 3, 8),
  R1mm: D([1, 3, 6, 9, 12, 15, 18, 21], 2, .3, .5),
  R10mm: D([1, 2, 3, 4, 6, 8, 10, 12], 1, .15, .3),
  R20mm: D([1, 2, 3, 4, 5, 6, 7, 8], .5, .05, .2),
  Rx1day: D([2, 5, 10, 15, 20, 30, 40, 60], 5, .75, 2),
  UTCI32: D(THERMAL.h32.edges.ay, 25, 8, 15),
  UTCI38: D(THERMAL.h38.edges.ay, 15, 8, 15),
  UTCIGECE: D(THERMAL.unrelieved_nights.edges.ay, 2, 1, 1),
  UTCIMAX: D(THERMAL.dmax_mean.edges.ay, 1, .25, .5),
  UTCISERI: D(THERMAL.run32_max.edges.ay, 1, .25, .75),
};
const YUZDE = 20;
const adim = s => Array.from({ length: 9 }, (_, i) => +((i - 4) * s).toFixed(6));
export function sinirlar(kod, m, yuzde) {
  const s = SINIR[kod];
  if (m === 'yil' || m === 'normal') return s.deger;
  return adim(m === 'anomali' ? (yuzde ? YUZDE : s.sapma) : m === 'egilim' ? s.egim : s.fark);
}

export const IND = {};
for (const k of Object.keys(SINIR)) {
  const b = INDICES[k], [ad, tanim] = AD[k] || [];
  IND[k] = { ...b, ad: ad || b.ad, uzun: ad || b.uzun, tanim: tanim || b.tanim };
}

let metaP = null;
export const getMeta = () => (metaP ||= (async () => {
  const get = async f => { const r = await fetch(BASE + f, { cache: 'no-cache' }); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
  const meta = await get('meta.json');
  // güncel yılın tamamlanmış ayları: meta.current dosya yolunu taşıyorsa okunur
  let cur = null;
  if (meta.current) { try { cur = await get(meta.current); if (cur.year !== meta.years.last + 1 || cur.ncells !== meta.ncells) cur = null; } catch (e) { console.warn('güncel aylar okunamadı', e); } }
  return { meta, cur };
})().catch(e => { metaP = null; throw e; }));

// Çözülmüş int16 dizisi → core.parseIndex ile aynı yapı (core.js işlevleri değişmeden çalışır)
export function parseAy(e, meta, buf, N) {
  const a = new Int16Array(buf), nY = meta.years.n;
  if (a.length !== (nY + 5) * N) throw new Error('aylık dosya beklenen boyutta değil');
  const row = i => a.subarray((nY + i) * N, (nY + i + 1) * N);
  // normal kendi ölçeğindedir (gün sayılarında 0,01); core.normalAt değer ölçeğiyle çarptığı için ona göre çevrilir
  const nr = row(0), normal = new Float64Array(N); for (let c = 0; c < N; c++) normal[c] = nr[c] === MISSING ? MISSING : nr[c] * e.normal_scale / e.scale;
  const trend = {};
  meta.trend_periods.forEach((per, k) => {
    const pf = row(3 + k), p = new Uint8Array(N), fdr = new Uint8Array(N);
    for (let c = 0; c < N; c++) { p[c] = pf[c] & 255; const f = pf[c] >> 8; fdr[c] = f === 2 ? 255 : f; }
    trend[per] = { slope: row(1 + k), p, fdr };
  });
  return { meta: e, scale: e.scale, slopeScale: e.slope_scale, nY, y0: meta.years.first, N, data: a.subarray(0, nY * N), normal, nraw: nr, trend, aylik: true };
}
// Isı stresi (UTCI): veri/isi/aylik/ (1950–2025, üreten: tubitak-era5-drive ia/thermal/arsiv_aylik.py); güncel yılın biten ayları veri/termal/ paketinden, dosya biçimi farklıdır.
let isiP = null;
const getIsi = N => (isiP ||= (async () => {
  const get = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
  const meta = await get(IBASE + 'meta.json'); if (meta.ncells !== N) throw new Error('ısı stresi aylık paketi uyumsuz');
  let cur = null;
  try {
    const tm = await get(TBASE + 'meta.json'), year = meta.years.last + 1, yi = year - tm.years.first;
    // ay, ertesi ayın ilk günü de gelince tamam sayılır (son günün gecesi ertesi sabahı gerektirir)
    const son = tm.data_through_local_date, aylar = Array.from({ length: 12 }, (_, i) => i + 1).filter(m => son >= (m === 12 ? year + 1 + '-01' : year + '-' + String(m + 1).padStart(2, '0')) + '-01');
    if (tm.ncells === N && yi >= 0 && yi < tm.years.n && aylar.length) cur = { year, aylar, yi, tm };
  } catch (e) { console.warn('güncel ısı stresi ayları okunamadı', e); }
  return { meta, cur };
})().catch(e => { isiP = null; throw e; }));
async function getAyIsi(kod, ay, N) {
  const { meta, cur } = await getIsi(N), e = meta.indices[kod];
  const ix = parseAy(e, meta, await loadPacked(`${IBASE}${kod}_${String(ay).padStart(2, '0')}.ikz?v=1`, nb), N);
  ix.cur = null;
  if (cur && cur.aylar.includes(ay)) {
    try {
      const f = TBASE + cur.tm.indices[e.src].monthly_file + '?v=' + cur.tm.data_through_local_date;
      if (!curFiles.has(f)) curFiles.set(f, fetch(f).then(r => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }));
      const d = new Int16Array(await curFiles.get(f)), i = (cur.yi * 12 + ay - 1) * N;
      if (d.length !== cur.tm.years.n * 12 * N) throw new Error('boyut');
      ix.cur = { year: cur.year, scale: e.src_scale, nscale: e.normal_scale, data: d.subarray(i, i + N), normal: ix.nraw };
    } catch (err) { curFiles.clear(); console.warn('güncel ısı stresi ayı okunamadı', kod, err); }
  }
  return ix;
}
// Göstergenin güncel yılı ve biten ayları: { year, aylar } ya da null
export async function guncel(kod, N) {
  if (INDICES[kod].isi) return (await getIsi(N)).cur;
  const { cur } = await getMeta(); return cur && { year: cur.year, aylar: cur.months[INDICES[kod].yagis ? 'yagis' : 'indisler'] };
}

const curFiles = new Map(); let nb = null;
export async function getAy(kod, ay, cells) {
  const N = cells.N; nb ||= neighbours(cells);
  if (INDICES[kod].isi) return getAyIsi(kod, ay, N);
  const { meta, cur } = await getMeta(), e = meta.indices[kod];
  if (!e) throw new Error('aylık gösterge yok: ' + kod);
  const ix = parseAy(e, meta, await loadPacked(`${BASE}${kod}_${String(ay).padStart(2, '0')}.ikz?v=${V}`, nb), N);
  ix.cur = null;
  if (cur && cur.months[INDICES[kod].yagis ? 'yagis' : 'indisler'].includes(ay)) {
    try {
      const f = BASE + meta.current.replace(/[^/]*$/, '') + kod + '.ikz?v=' + encodeURIComponent(cur.generated_utc);
      if (!curFiles.has(kod)) curFiles.set(kod, loadPacked(f, nb));
      const d = new Int16Array(await curFiles.get(kod));
      if (d.length !== 12 * N) throw new Error('boyut');
      ix.cur = { year: cur.year, scale: e.scale, nscale: e.normal_scale, data: d.subarray((ay - 1) * N, ay * N), normal: ix.nraw };
    } catch (err) { curFiles.delete(kod); console.warn('güncel ay dosyası okunamadı', kod, err); }
  }
  return ix;
}
