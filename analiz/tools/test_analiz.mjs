// Kişiye özel analiz: sayısal ve biçim testleri. Kullanım: node analiz/tools/test_analiz.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as E from '../js/engine.js';
import { openData, loadIndex, loadCur, resolveIndicator } from '../js/data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ab = p => { const b = readFileSync(path.join(ROOT, p)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const io = { buf: async p => ab(p), json: async p => JSON.parse(readFileSync(path.join(ROOT, p), 'utf8')) };
const iller = JSON.parse(readFileSync(path.join(ROOT, 'v2/data/iller.json'), 'utf8'));
const tabs = E.provTables(iller);
let fail = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'TAMAM  ' : 'HATA   ') + name + (extra ? '  ' + extra : '')); if (!ok) fail++; };
const { core } = E;

const D = await openData(io), cells = D.cells;
check('Aile bulundu: sıcaklık', D.fams.some(f => f.id === 'sicaklik'), D.fams.map(f => f.id).join(','));
check('Katalog: 29 göstergeden mevsimli 6 varyant çıkarıldıktan sonra 23 giriş (sıcaklık)', D.catalog.entries.filter(e => e.fam === 'sicaklik').length === 23, String(D.catalog.entries.filter(e => e.fam === 'sicaklik').length));
check('81 ilin tamamı plaka koduna eşlendi', tabs.plateOfIdx.every(p => p >= 1 && p <= 81) && new Set(tabs.plateOfIdx).size === 81);
check('İzmir = 35, Kırşehir = 40', tabs.names[tabs.idxOfPlate.get(35)] === 'İzmir' && tabs.names[tabs.idxOfPlate.get(40)] === 'Kırşehir');

// 1) Türkiye ortalaması eğimleri
const tmean = await loadIndex(D, 'sicaklik', 'TMEAN');
const tr = E.selectCells(cells, D.provOf, tabs, { type: 'tr' });
check('Türkiye maskesi 7958 hücre', tr.length === 7958, String(tr.length));
const a81 = E.analyze(tmean, cells, tr, { from: 1981, to: 2025 }), a50 = E.analyze(tmean, cells, tr, { from: 1950, to: 2025 });
check('Türkiye ort. Tmean eğimi 1981–2025 ≈ +0,547 °C/10 yıl', Math.abs(a81.trend.perDecade - 0.547) < 0.0015, a81.trend.perDecade.toFixed(4) + ' p=' + a81.trend.p.toExponential(2));
check('Türkiye ort. Tmean eğimi 1950–2025 ≈ +0,233 °C/10 yıl', Math.abs(a50.trend.perDecade - 0.233) < 0.0015, a50.trend.perDecade.toFixed(4));
check('%90 aralık eğimi içeriyor', a81.trend.loDecade < a81.trend.perDecade && a81.trend.perDecade < a81.trend.hiDecade, `${a81.trend.loDecade.toFixed(3)}..${a81.trend.hiDecade.toFixed(3)}`);

// 2) İzmir 2025 TR alan ortalaması: ikili dosyadan bağımsız hesap (alan işlevlerinden bağımsız, ham baytlardan)
const izl = E.selectCells(cells, D.provOf, tabs, { type: 'il', codes: [35] });
const TR = await loadIndex(D, 'sicaklik', 'TR');
const a = E.analyze(TR, cells, izl, { from: 1981, to: 2025 });
{
  const raw = new Int16Array(ab('veri/indisler/TR.bin')), cb = ab('veri/indisler/cells.bin'), pb = ab('veri/indisler/province_of_cell.bin');
  const N = new DataView(cb).getUint32(4, true), iy = new Uint8Array(cb, 8, N), mask = new Uint8Array(cb, 8 + 2 * N, N), pv = new Uint8Array(pb, 8, N);
  const izIdx = iller.findIndex(r => r.ad === 'İzmir'); let s = 0, w = 0, n = 0;
  for (let c = 0; c < N; c++) if (mask[c] && pv[c] === izIdx) { const v = raw[75 * N + c]; if (v !== -32768) { const wt = Math.cos((42.5 - 0.1 * iy[c]) * Math.PI / 180); s += v * wt; w += wt; n++; } }
  const ind = s / w;
  check('İzmir hücre sayısı eşleşiyor', n === izl.length, `${n} / ${izl.length}`);
  check('İzmir 2025 TR alan ortalaması bağımsız hesapla eşit (çekirdek Float32 ağırlık kullanır: göreli fark < 1e-5)', Math.abs(a.series[75] - ind) < 1e-5 * ind, `${a.series[75].toFixed(4)} vs ${ind.toFixed(4)}`);
}
const ai = E.areaInfo(cells, izl);
check('İzmir alanı makul (10–14 bin km²)', ai.km2 > 10000 && ai.km2 < 14000, Math.round(ai.km2) + ' km²');

// 3) Dönem farkı işareti ve test
const cmp = E.analyze(tmean, cells, tr, { from: 1981, to: 2025, A: [1961, 1990], B: [1996, 2025] }).cmp;
check('Dönem farkı (1996–2025 − 1961–1990) Tmean pozitif', cmp.diff > 0.5 && cmp.diff < 2.5, cmp.diff.toFixed(3));
check('Mann–Whitney anlamlı', cmp.test.p < 0.001, E.fmtP(cmp.test.p));
const cmpRev = E.analyze(tmean, cells, tr, { from: 1981, to: 2025, A: [1996, 2025], B: [1961, 1990] }).cmp;
check('Dönemler değişince işaret ters, p aynı', Math.abs(cmpRev.diff + cmp.diff) < 1e-12 && Math.abs(cmpRev.test.p - cmp.test.p) < 1e-12);
const mw = E.mannWhitney([1, 2, 3, 4, 5, 6], [7, 8, 9, 10, 11, 12]);
check('Mann–Whitney tam ayrışan örnek: p ≈ 0,0051', Math.abs(mw.p - 0.00505) < 0.0005, mw.p.toFixed(5)); // scipy: U=0, normal yaklaşım süreklilik düzeltmeli ≈ 0,00505
const sameP = E.mannWhitney([1, 2, 3, 4, 5, 6, 7], [1, 2, 3, 4, 5, 6, 7]);
check('Aynı iki örnek: p = 1', sameP.p > 0.99);

// 4) FD (don günü) azalmalı; yağış ailesi yoksa katalogda olmamalı
const FD = await loadIndex(D, 'sicaklik', 'FD'), afd = E.analyze(FD, cells, tr, { from: 1981, to: 2025 });
check('Don günleri 1981–2025 azalıyor ve anlamlı', afd.trend.perDecade < 0 && afd.trend.p < 0.01, afd.trend.perDecade.toFixed(2) + ' gün/10 yıl');
const hasPr = D.fams.some(f => f.id === 'yagis');
check('Yağış ailesi: yoksa katalogda da yok (zarif geri çekilme)', hasPr || !D.catalog.entries.some(e => e.fam === 'yagis'), hasPr ? 'yağış ailesi VAR' : 'yağış yok');

// 5) Mevsim çözümleme
const rJ = resolveIndicator(D.catalog, 'TMEAN', 'JJA'), rC = resolveIndicator(D.catalog, 'TR', 'JJA');
check('TMEAN + yaz = JJA_TMEAN', rJ.code === 'JJA_TMEAN' && !rJ.fallback);
check('TR + yaz → yıllığa düşer (fallback)', rC.code === 'TR' && rC.fallback);
const dj = await loadIndex(D, 'sicaklik', 'DJF_TMEAN'), adj = E.analyze(dj, cells, tr, { from: 1950, to: 2025 });
check('DJF 1950 eksik (NaN) ve eğim hesaplanabiliyor', Number.isNaN(adj.series[0]) && adj.trend && adj.trend.n === 75, 'n=' + (adj.trend && adj.trend.n));

// 6) Güncel yıl
const cur = await loadCur(D, 'sicaklik', 'TMEAN'), ac = cur && core.areaCur(cur, cells, tr);
check('Güncel yıl (2026) yüklendi, normal ile aynı pencere', !!cur && Number.isFinite(ac.value) && Math.abs(ac.value - ac.normal) < 6, cur ? `${ac.value.toFixed(2)} vs ${ac.normal.toFixed(2)}` : 'yok');

// 7) Alan seçimi geometrisi
const rect = E.selectCells(cells, D.provOf, tabs, { type: 'dd', b: [32.95, 38.45, 35.05, 40.05] });
const poly = E.selectCells(cells, D.provOf, tabs, { type: 'cg', pts: [[32.95, 38.45], [35.05, 38.45], [35.05, 40.05], [32.95, 40.05]] });
check('Dikdörtgen ve eşdeğer çokgen aynı hücreleri seçer', rect.length === poly.length && rect.length > 200, `${rect.length} / ${poly.length}`);
const circ = E.selectCells(cells, D.provOf, tabs, { type: 'nk', lat: 39.1, lon: 34.2, km: 50 });
const ci = E.areaInfo(cells, circ);
check('50 km yarıçaplı daire ≈ π·50² = 7854 km² (±%12)', Math.abs(ci.km2 / 7854 - 1) < 0.12, Math.round(ci.km2) + ' km²');
check('Hücre sayısı uyarı eşiği: tek hücreli alan', E.selectCells(cells, D.provOf, tabs, { type: 'nk', lat: 39.1, lon: 34.2, km: 3 }).length < 5);

// 8) Hücre eğim haritası, dönem farkı
const sub = E.cellSeriesBlock(tmean, izl.slice(0, 50), 1981, 2025), ct = E.cellTrendsRaw(sub.data, 50, sub.years);
{
  const buf = ab('veri/indisler/TMEAN_trend.bin'), N = cells.N, off = 1 * 4 * N, sl = new Int16Array(buf, off, N);
  let maxd = 0; izl.slice(0, 50).forEach((c, k) => { maxd = Math.max(maxd, Math.abs(ct.slope[k] - sl[c] * 0.001)); });
  check('Hücre başına eğim (tarayıcı kodu) dosyadaki Python değeriyle ±0,006 uyumlu (dosyadaki değerler 0,01 derece yuvarlanmış yıllık değerlerden hesaplandığı için fark olur)', maxd < 0.006, 'en büyük fark ' + maxd.toFixed(5));
}
const cd = E.cellDiffs(tmean, tr.slice(0, 200), [1961, 1990], [1996, 2025]);
check('Hücre dönem farkları pozitif', cd.every(v => v > 0));

// 9) URL gidiş-dönüş
const base = { area: null, ind: ['TMEAN'], from: 1981, to: 2025, cmp: true, A: [1961, 1990], B: [1996, 2025], season: 'yil', y26: false, mapMode: 'egilim', mapInd: 0 };
const rt = s => E.decodeState(E.encodeState(s), base);
let s1 = { ...base, area: { type: 'il', codes: [35, 6, 40] }, ind: ['TMEAN', 'TX35', 'FD'], season: 'JJA', y26: true, cmp: false };
let o1 = rt(s1);
check('URL: iller, göstergeler, mevsim, 2026', JSON.stringify(o1.area) === JSON.stringify(s1.area) && JSON.stringify(o1.ind) === JSON.stringify(s1.ind) && o1.season === 'JJA' && o1.y26 === true && o1.cmp === false && o1.from === 1981 && o1.to === 2025, E.encodeState(s1));
const poly0 = []; for (let i = 0; i < 200; i++) { const t = i / 200 * 2 * Math.PI; poly0.push([+(33.5 + (1.2 + 0.2 * Math.sin(7 * t)) * Math.cos(t)).toFixed(3), +(39 + (0.8 + 0.1 * Math.cos(5 * t)) * Math.sin(t)).toFixed(3)]); }
const s2 = { ...base, area: { type: 'cg', pts: poly0 }, cmp: true }, enc2 = E.encodeState(s2), o2 = rt(s2);
const simp = E.simplifyPoly(poly0);
check('URL: çokgen sadeleştirilir (≤ 48 köşe) ve kısa kalır', o2.area.pts.length === simp.length && simp.length <= 48 && enc2.length < 600, `${poly0.length}→${simp.length} köşe, ${enc2.length} karakter`);
check('URL: çokgen koordinatları 0,01° içinde korunur', o2.area.pts.every(([x, y], i) => Math.abs(x - simp[i][0]) <= 0.0051 && Math.abs(y - simp[i][1]) <= 0.0051));
const selA = E.selectCells(cells, D.provOf, tabs, { type: 'cg', pts: simp }).length, selB = E.selectCells(cells, D.provOf, tabs, o2.area).length;
check('URL: çokgenin gidiş-dönüşten sonra seçtiği hücre sayısı (±%1)', Math.abs(selA - selB) <= Math.max(2, selA * 0.01), `${selA} / ${selB}`);
check('URL: dönem karşılaştırması', JSON.stringify([o2.A, o2.B, o2.cmp]) === JSON.stringify([[1961, 1990], [1996, 2025], true]));
const s3 = { ...base, area: { type: 'nk', lat: 39.12, lon: 34.17, km: 50 } }, s4 = { ...base, area: { type: 'dd', b: [33, 38.5, 35, 40] } };
check('URL: daire ve dikdörtgen', JSON.stringify(rt(s3).area) === JSON.stringify(s3.area) && JSON.stringify(rt(s4).area) === JSON.stringify(s4.area));

// 10) Özet metni ve CSV
const item = { code: 'TMEAN', name: 'Yıllık ortalama sıcaklık', unit: '°C', season: '', r: E.analyze(tmean, cells, izl, { from: 1981, to: 2025, A: [1961, 1990], B: [1996, 2025] }) };
const sum = E.buildSummary({ areaText: 'İzmir', cellInfo: ai, items: [item] });
console.log('\n' + sum.join('\n') + '\n');
check('Özet: eğim, anlamlılık, dönem farkı cümleleri var', /on yılda \+0,\d\d °C artmış/.test(sum[1]) && /Mann–Whitney/.test(sum[1]) && /yüksek/.test(sum[1]));
const csv = E.buildCsv({ areaText: 'İzmir', cellInfo: ai, url: 'https://iklimanaliz.com.tr/analiz/', items: [item], years: item.r.years, stamp: '2026-12-21' });
const lines = csv.trim().split('\n'), hdr = lines.findIndex(l => l.startsWith('yil'));
check('CSV: üst bilgi satırları + 76 yıl satırı', lines.slice(0, hdr).every(l => l.startsWith('#')) && lines.length - hdr - 1 === 76, `${hdr} üst bilgi satırı`);

console.log(fail ? `\n${fail} HATA` : '\nTüm testler geçti');
process.exit(fail ? 1 : 0);
