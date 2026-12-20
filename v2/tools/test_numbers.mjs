// Sayısal doğrulama: aynı ikili dosyaları okur. Kullanım: node v2/tools/test_numbers.mjs
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import * as core from '../js/core.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../veri/indisler');
const rd = f => { const b = readFileSync(path.join(root, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const meta = JSON.parse(readFileSync(path.join(root, 'meta.json'), 'utf8'));
const cells = core.parseCells(rd('cells.bin'));
const prov = core.parseProvinces(rd('province_of_cell.bin'), cells.N);
const load = code => core.parseIndex(meta.indices[code], meta, { data: rd(code + '.bin'), normal: rd(code + '_normal.bin'), trend: rd(code + '_trend.bin') }, cells.N);
let fail = 0;
const check = (name, ok, extra = '') => { console.log((ok ? 'TAMAM  ' : 'HATA   ') + name + (extra ? '  ' + extra : '')); if (!ok) fail++; };

// 1) İzmir / Kırşehir hücreleri
const iz = core.cellAt(cells, 27.2, 38.4), kr = core.cellAt(cells, 34.2, 39.1);
const TR = load('TR'), TX35 = load('TX35'), yi = 2025 - meta.years.first;
check('İzmir hücresi (38,4 K 27,2 D) 2025 TR = 69', core.valueAt(TR, yi, iz) === 69, 'hücre ' + iz + ' değer ' + core.valueAt(TR, yi, iz));
check('İzmir hücresi 2025 TX35 = 59', core.valueAt(TX35, yi, iz) === 59, 'değer ' + core.valueAt(TX35, yi, iz));
check('Kırşehir hücresi (39,1 K 34,2 D) 2025 TR = 8', core.valueAt(TR, yi, kr) === 8, 'hücre ' + kr + ' değer ' + core.valueAt(TR, yi, kr));

// 2) Türkiye ortalaması Tmean eğimi
const TM = load('TMEAN'), list = core.maskCells(cells);
check('Türkiye maskesi 7958 hücre', list.length === 7958, String(list.length));
const years = core.yearsOf(TM), ser = core.areaSeries(TM, cells, list), nrm = core.areaNormal(TM, cells, list);
const anom = ser.map(v => v - nrm);
const sub = (a, b) => [years.filter(y => y >= a && y <= b), Array.from(anom).filter((_, i) => years[i] >= a && years[i] <= b)];
const t81 = core.senMK(...sub(1981, 2025)), t50 = core.senMK(...sub(1950, 2025));
check('Türkiye ort. Tmean eğimi 1981–2025 ≈ +0,547 °C/10 yıl', Math.abs(t81.slope * 10 - 0.547) < 0.0015, (t81.slope * 10).toFixed(4) + '  p=' + t81.p.toExponential(2));
check('Türkiye ort. Tmean eğimi 1950–2025 ≈ +0,233 °C/10 yıl', Math.abs(t50.slope * 10 - 0.233) < 0.0015, (t50.slope * 10).toFixed(4) + '  p=' + t50.p.toFixed(4) + ' (SANITY: 0,0147)');
check('2025 anomalisi ≈ +1,36 °C', Math.abs(anom[75] - 1.36) < 0.006, anom[75].toFixed(3));
let sig = 0, tested = 0, warm = 0; const tr = TM.trend['1981-2025'];
for (const c of list) { if (tr.fdr[c] !== 255) tested++; if (tr.fdr[c] === 1) { sig++; if (tr.slope[c] > 0) warm++; } }
check('Tmean 1981–2025: 7958 hücrenin tamamı FDR anlamlı ve ısınma', sig === 7958 && warm === 7958, sig + '/' + tested);

// 3) Tarayıcıdaki Hamed–Rao uygulaması ile dosyadaki (Python) p değerleri
for (const [code, per] of [['TMEAN', '1981-2025'], ['TMEAN', '1950-2025'], ['TX35', '1981-2025'], ['TR', '1950-2025'], ['JJA_TXMEAN', '1981-2025']]) {
  const ix = load(code), t = ix.trend[per], [a, b] = per.split('-').map(Number), yrs = core.yearsOf(ix);
  const dsA = [], dpA = []; let n = 0;
  for (let k = 0; k < list.length; k += 7) {
    const c = list[k]; if (t.p[c] === 255) continue;
    const s = core.cellSeries(ix, c), xs = [], ts = [];
    yrs.forEach((y, i) => { if (y >= a && y <= b) { ts.push(y); xs.push(s[i]); } });
    const r = core.senMK(ts, xs); if (!r) continue;
    n++; dsA.push(Math.abs(r.slope * 10 - core.slopeAt(ix, per, c))); dpA.push(Math.abs(r.p - t.p[c] / 254));
  }
  const q = (arr, f) => arr.sort((x, y) => x - y)[Math.floor(f * (arr.length - 1))];
  // dosyadaki günlük değerler 0,01 °C nicemli; Python'da nicemlenmemiş seriden hesaplanmış eğim/p ile küçük farklar beklenir
  check(`${code} ${per}: tarayıcı Sen eğimi ≈ dosya (n=${n}, %99 farkı < 0,01/10 yıl)`, q(dsA, .99) < 0.01, 'medyan ' + q(dsA, .5).toFixed(5) + ', %99 ' + q(dsA, .99).toFixed(5));
  check(`${code} ${per}: tarayıcı p ≈ dosya p (%99 farkı < 0,02)`, q(dpA, .99) < 0.02, 'medyan ' + q(dpA, .5).toFixed(4) + ', %99 ' + q(dpA, .99).toFixed(4));
}

// 4) il ataması
const counts = new Map(); for (const c of list) counts.set(prov[c], (counts.get(prov[c]) || 0) + 1);
check('81 ilin hepsinde en az bir hücre; maske dışı hücre 255', counts.size === 81 && !counts.has(255) && [...Array(cells.N).keys()].every(c => cells.mask[c] || prov[c] === 255), 'il sayısı ' + counts.size);
const iller = JSON.parse(readFileSync(path.join(root, '../../v2/data/iller.json'), 'utf8'));
check('Kırşehir hücresi → Kırşehir', iller[prov[kr]].ad === 'Kırşehir', iller[prov[kr]].ad);
check('İzmir hücresi → İzmir', iller[prov[iz]].ad === 'İzmir', iller[prov[iz]].ad);
console.log(fail ? `\n${fail} kontrol başarısız` : '\nTüm kontroller geçti');
process.exit(fail ? 1 : 0);
