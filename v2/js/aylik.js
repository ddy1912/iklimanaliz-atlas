// Aylık kip (1950–2025, takvim ayı başına): tanımlar, sabit renk sınırları ve dosya okuyucu. Yalnız “Aylık” seçilince yüklenir.
// Veri: veri/aylik/<KOD>_<AA>.ikz; satırlar: 76 yıl, normal, 2 eğim, 2 p+FDR (bkz. veri/aylik/meta.json, METHODS.md).
import { INDICES } from './indices.js?v=5';
import { loadPacked, neighbours } from './paket.js?v=2';

const BASE = new URL('../../veri/aylik/', import.meta.url).href;
const V = 1; // paket yeniden üretilirse artırılır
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
  const get = async f => { const r = await fetch(BASE + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.json(); };
  const meta = await get('meta.json?v=' + V);
  // güncel yılın tamamlanmış ayları: meta.current dosya yolunu taşıyorsa okunur (şimdilik null)
  let cur = null;
  if (meta.current) { try { cur = await get(meta.current + '?t=' + Math.floor(Date.now() / 36e5)); if (cur.year !== meta.years.last + 1 || cur.ncells !== meta.ncells) cur = null; } catch (e) { console.warn('güncel aylar okunamadı', e); } }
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
const curFiles = new Map(); let nb = null;
export async function getAy(kod, ay, cells) {
  const N = cells.N; nb ||= neighbours(cells);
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
