// Sayısal doğrulama: aynı ikili dosyaları okur. Kullanım: node v2/tools/test_numbers.mjs
import { readFileSync, existsSync } from 'node:fs';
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
// 5) güncel yıl (yıl içi) dosyaları: ayrıştırma (sentetik) ve, varsa, gerçek dosyalar
{
  const N4 = 4, cl = { N: N4, wgt: Float32Array.from([1, 1, 2, 1]) };
  const mc = { year: 2026, through: '2026-12-14', partial: true };
  const e = { scale: 0.01, normal_scale: 0.02 };
  const buf = { data: Int16Array.from([1000, -32768, 2000, 3000]).buffer, normal: Int16Array.from([500, 600, -32768, 1500]).buffer };
  const cu = core.parseCur(mc, e, buf, N4);
  check('parseCur: ölçek ve eksik değer', core.curValueAt(cu, 0) === 10 && Number.isNaN(core.curValueAt(cu, 1)) && core.curNormalAt(cu, 3) === 30 && Number.isNaN(core.curNormalAt(cu, 2)));
  const ac = core.areaCur(cu, cl, [0, 1, 2, 3]);
  check('areaCur: enlem ağırlıklı, yalnız geçerli hücreler', Math.abs(ac.value - (10 * 1 + 20 * 2 + 30 * 1) / 4) < 1e-9 && Math.abs(ac.normal - (10 + 12 + 30) / 3) < 1e-9, JSON.stringify(ac));
  let threw = false; try { core.parseCur(mc, e, buf, 5); } catch { threw = true; }
  check('parseCur: yanlış boyutta dosya reddedilir', threw);
  const gdir = path.join(root, 'guncel');
  if (existsSync(path.join(gdir, 'meta_cur.json'))) {
    const mcur = JSON.parse(readFileSync(path.join(gdir, 'meta_cur.json'), 'utf8'));
    const rg = f => { const b = readFileSync(path.join(gdir, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
    const days = mcur.days, codes = Object.keys(meta.indices);
    check('meta_cur: yıl = son yıl + 1, hücre sayısı, tarih', mcur.year === meta.years.last + 1 && mcur.ncells === cells.N && mcur.through.startsWith(String(mcur.year)) && days >= 1 && days <= 366, `${mcur.year} ${mcur.through} ${days} gün`);
    check('meta_cur: bütün göstergeler var ve ölçekler ana paketle aynı', codes.every(k => mcur.indices[k] && mcur.indices[k].scale === meta.indices[k].scale));
    let okAll = true; const notes = [];
    for (const k of codes) {
      const cuk = core.parseCur(mcur, mcur.indices[k], { data: rg(k + '_cur.bin'), normal: rg(k + '_cur_normal.bin') }, cells.N);
      let fin = 0, mn = Infinity, mx = -Infinity, nfin = 0;
      for (const c of list) { const v = core.curValueAt(cuk, c); if (Number.isFinite(v)) { fin++; mn = Math.min(mn, v); mx = Math.max(mx, v); } if (Number.isFinite(core.curNormalAt(cuk, c))) nfin++; }
      const g = meta.indices[k].group, seasonalLate = k.startsWith('JJA') && mcur.through < mcur.year + '-06-01';
      const lim = { counts: [0, days], percentile: [0, k === 'WSDI' || k === 'CSDI' ? days : 100.0001], extremes: [-60, 60], means: [-60, 60], seasonal: [-60, 60], degreedays: [0, 9000] }[g];
      const good = (seasonalLate ? fin === 0 : fin / list.length > 0.99) && mn >= lim[0] - 1e-6 && mx <= lim[1] + 1e-6 && (seasonalLate ? true : nfin / list.length > 0.99);
      if (!good) { okAll = false; notes.push(`${k}: geçerli ${fin}/${list.length}, aralık ${mn}…${mx}, normal ${nfin}`); }
    }
    check('güncel yıl: 29 göstergenin hepsi geçerli hücre ve beklenen değer aralığında', okAll, notes.join(' | '));
    const cuT = core.parseCur(mcur, mcur.indices.TMEAN, { data: rg('TMEAN_cur.bin'), normal: rg('TMEAN_cur_normal.bin') }, cells.N);
    const at = core.areaCur(cuT, cells, list);
    check('güncel yıl: Türkiye ort. Tmean anomalisi makul (−4…+6 °C)', Math.abs(at.value - at.normal) < 6 && at.value > -5 && at.value < 25, `değer ${at.value.toFixed(2)} normal ${at.normal.toFixed(2)} fark ${(at.value - at.normal).toFixed(2)}`);
    if (mcur.through.endsWith('-12-31')) { // yıl tamamsa, aynı pencere normali yıllık normale eşit olmalı
      const a = core.areaNormal(TM, cells, list);
      check('tam yılda aynı pencere normali = yıllık normal', Math.abs(at.normal - a) < 0.02, at.normal.toFixed(3) + ' / ' + a.toFixed(3));
    }
  } else console.log('ATLANDI güncel yıl dosyaları (veri/indisler/guncel/meta_cur.json yok)');
}
// 6) termal konfor (UTCI) paketi: üretici sağlık denetimleri, Temmuz 2025, en yakın hücreler
{
  const troot = path.resolve(root, '../termal');
  if (existsSync(path.join(troot, 'meta.json'))) {
    const tm = JSON.parse(readFileSync(path.join(troot, 'meta.json'), 'utf8'));
    const rt = f => { const b = readFileSync(path.join(troot, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
    check('termal: cells.bin atlasla aynı hücre sırası', Buffer.compare(Buffer.from(rt('cells.bin')), Buffer.from(rd('cells.bin'))) === 0);
    const TT = {}; for (const k of Object.keys(tm.indices)) TT[k] = core.parseThermal({ ...tm.indices[k], jja: k === 'dmax_mean' ? 'file' : k === 'run32_max' ? 'max' : 'sum' }, { mon: rt(tm.indices[k].monthly_file), ann: rt(tm.indices[k].annual_file) }, cells.N);
    const dz = core.cellAt(cells, 40.2, 37.9), jul = { k: 'ay', y: 2025, m: 7 };
    const sites = [['İzmir (38,4 K 27,2 D)', iz, 40.5, 329, 171, 0], ['Kırşehir (39,1 K 34,2 D)', kr, 36.2, 225, 72, 0], ['Diyarbakır (37,9 K 40,2 D)', dz, 43.1, 364, 245, 1]];
    for (const [nm, c, dmax, h32, h38, unr] of sites) {
      const g = k => core.thValue(TT[k], jul, c);
      check(`termal ${nm} Temmuz 2025: dmax ${dmax} °C, h32 ${h32}, h38 ${h38}, rahatlamasız ${unr}`,
        Math.abs(g('dmax_mean') - dmax) <= 0.051 && g('h32') === h32 && g('h38') === h38 && g('unrelieved_nights') === unr,
        `${g('dmax_mean').toFixed(2)} / ${g('h32')} / ${g('h38')} / ${g('unrelieved_nights')}`);
    }
    // dönem kuralları: JJA toplamı = ay toplamı; yıllık dosya JJA ortalaması (dmax); eksik ay → eksik JJA
    const jja = core.thValue(TT.h32, { k: 'jja', y: 2025 }, iz), sum = [6, 7, 8].reduce((a, m) => a + core.thMonth(TT.h32, 2025, m, iz), 0);
    check('termal: yaz (JJA) h32 = Haz+Tem+Ağu toplamı', jja === sum, `${jja} / ${sum}`);
    check('termal: dmax_mean yıllık = JJA dosya değeri; “yıllık” seçeneği tanımsız', Math.abs(core.thValue(TT.dmax_mean, { k: 'jja', y: 2025 }, iz) - TT.dmax_mean.ann[iz] * 0.01) < 1e-9 && Number.isNaN(core.thValue(TT.dmax_mean, { k: 'yil', y: 2025 }, iz)));
    check('termal: Aralık 2026 ve 2026 yıllığı kısmi ama değerli (İzmir h32 yıllık ≥ Temmuz)', core.thValue(TT.h32, { k: 'yil', y: 2026 }, iz) >= core.thMonth(TT.h32, 2026, 7, iz) && Number.isFinite(core.thMonth(TT.h32, 2026, 12, iz)));
    let bad = 0; for (const c of list) { const v = core.thMonth(TT.h32, 2025, 7, c); if (!(v >= 0 && v <= 744)) bad++; }
    check('termal: Temmuz 2025 h32 bütün Türkiye hücrelerinde 0–744', bad === 0, String(bad));
    let thrown = false; try { core.parseThermal({ scale: 1 }, { mon: new ArrayBuffer(8), ann: new ArrayBuffer(8) }, cells.N); } catch { thrown = true; }
    check('termal: yanlış boyutta dosya reddedilir', thrown);
  } else console.log('ATLANDI termal dosyalar (veri/termal/ yok)');
}
console.log(fail ? `\n${fail} kontrol başarısız` : '\nTüm kontroller geçti');
process.exit(fail ? 1 : 0);
