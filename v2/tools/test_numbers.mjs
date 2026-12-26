// Sayısal doğrulama: aynı ikili dosyaları okur. Kullanım: node v2/tools/test_numbers.mjs
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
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
    const TT = {}; for (const k of Object.keys(tm.indices)) TT[k] = core.parseThermal({ ...tm.indices[k], jja: k === 'dmax_mean' ? 'file' : k === 'run32_max' ? 'max' : 'sum' }, { mon: rt(tm.indices[k].monthly_file), ann: rt(tm.indices[k].annual_file) }, cells.N, tm.years);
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
    let thrown = false; try { core.parseThermal({ scale: 1 }, { mon: new ArrayBuffer(8), ann: new ArrayBuffer(8) }, cells.N, tm.years); } catch { thrown = true; }
    check('termal: yanlış boyutta dosya reddedilir', thrown);
  } else console.log('ATLANDI termal dosyalar (veri/termal/ yok)');
}
// 6b) ısı stresi arşivi (veri/isi/): son yılı güncel termal paketle aynı, gösterge sırası ve sınırlar
{
  const im = JSON.parse(readFileSync(path.join(root, '../isi/meta.json'), 'utf8')), tm = JSON.parse(readFileSync(path.join(root, '../termal/meta.json'), 'utf8')), N = cells.N;
  const o = f => new Int16Array(readFileSync(path.join(root, '..', f)).slice().buffer), son = im.years.last, ks = { UTCI32: 'h32', UTCI38: 'h38', UTCIGECE: 'unrelieved_nights', UTCIMAX: 'dmax_mean', UTCISERI: 'run32_max' };
  check('ısı stresi: yıllar sıcaklık paketiyle aynı', im.years.first === meta.years.first && son === meta.years.last && im.ncells === N);
  for (const k in ks) { const a = o('isi/' + k + '.bin'), t = o('termal/' + ks[k] + '_annual.bin'), i = (son - tm.years.first) * N, j = (im.years.n - 1) * N; check(`ısı stresi ${k}: ${son} güncel paketle aynı`, a.length === im.years.n * N && list.every(c => a[j + c] === t[i + c])); }
  const a = o('isi/UTCI32.bin'), b = o('isi/UTCI38.bin'); let ok = true; for (let y = 0; y < im.years.n; y++) for (const c of list) { const p = a[y * N + c], q = b[y * N + c]; if (!(q >= 0 && q <= p && p <= 8784)) ok = false; }
  check('ısı stresi: 0 ≤ UTCI38 ≤ UTCI32 ≤ 8784, eksik hücre yok', ok);
}
// 7) yağış paketi (veri/yagis/): üretici sağlık denetimleri ve tarayıcı hesabı
{
  const yroot = path.resolve(root, '../yagis');
  if (existsSync(path.join(yroot, 'meta.json'))) {
    const ym = JSON.parse(readFileSync(path.join(yroot, 'meta.json'), 'utf8'));
    const ry = f => { const b = readFileSync(path.join(yroot, f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
    const loadY = code => core.parseIndex(ym.indices[code], ym, { data: ry(code + '.bin'), normal: ry(code + '_normal.bin'), trend: ry(code + '_trend.bin') }, cells.N);
    check('yağış: cells.bin sıcaklık paketiyle aynı hücre sırası', Buffer.compare(Buffer.from(ry('cells.bin')), Buffer.from(rd('cells.bin'))) === 0);
    check('yağış: 17 gösterge, CDD anahtarı P_CDD (sıcaklıktaki CDD ile çakışmaz), yıllar 1950–2025', Object.keys(ym.indices).length === 17 && !!ym.indices.P_CDD && ym.indices.P_CDD.etccdi_code === 'CDD' && ym.years.first === 1950 && ym.years.n === 76);
    const PR = loadY('PRCPTOT'), yy = 2025 - ym.years.first;
    const cities = [['Rize (41,0 K 40,5 D)', 40.5, 41.0, 2194], ['İzmir (38,4 K 27,2 D)', 27.2, 38.4, 819], ['Konya (37,9 K 32,5 D)', 32.5, 37.9, 343], ['Kırşehir (39,1 K 34,2 D)', 34.2, 39.1, 381]];
    for (const [nm, lo, la, v] of cities) { const c = core.cellAt(cells, lo, la); check(`yağış ${nm} 1991–2020 PRCPTOT ≈ ${v} mm`, Math.abs(core.normalAt(PR, c) - v) < 1, core.normalAt(PR, c).toFixed(1)); }
    const rz = core.normalAt(PR, core.cellAt(cells, 40.5, 41.0)), kn = core.normalAt(PR, core.cellAt(cells, 32.5, 37.9));
    check('yağış: Rize ≫ diğerleri, Konya en kurak', rz > 2 * core.normalAt(PR, iz) && kn < core.normalAt(PR, iz) && kn < core.normalAt(PR, kr), `${rz.toFixed(0)} / ${kn.toFixed(0)}`);
    // 2025 doğrudan hesap (P_daily_2025.nc, düz döngü) ile aynı değerler
    const D25 = [[iz, 654.13, 61.40, 97], [kr, 316.41, 17.28, 51], [core.cellAt(cells, 40.5, 41.0), 1711.46, 43.68, 14]];
    const RX = loadY('Rx1day'), CD = loadY('P_CDD');
    for (const [c, prc, rx, cdd] of D25) check(`yağış hücre ${c} 2025: PRCPTOT ${prc}, Rx1day ${rx}, CDD ${cdd} (doğrudan hesap)`, Math.abs(core.valueAt(PR, yy, c) - prc) <= 0.26 && Math.abs(core.valueAt(RX, yy, c) - rx) <= 0.06 && core.valueAt(CD, yy, c) === cdd, `${core.valueAt(PR, yy, c)} / ${core.valueAt(RX, yy, c)} / ${core.valueAt(CD, yy, c)}`);
    // Türkiye ortalaması PRCPTOT
    const sr = core.areaSeries(PR, cells, list), nr = core.areaNormal(PR, cells, list);
    check('yağış: Türkiye ort. PRCPTOT normali ≈ 672 mm (makul aralık 550–700)', Math.abs(nr - 672.4) < 1 && nr > 550 && nr < 700, nr.toFixed(1));
    const ty = core.yearsOf(PR), s1 = core.senMK(ty.filter(y => y >= 1981), Array.from(sr).filter((_, i) => ty[i] >= 1981)), s0 = core.senMK(ty, Array.from(sr));
    check('yağış: Türkiye ort. PRCPTOT Sen eğimi 1950–2025 ≈ −2,67, 1981–2025 ≈ −7,77 mm/10 yıl (anlamlı değil)', Math.abs(s0.slope * 10 + 2.67) < 0.15 && Math.abs(s1.slope * 10 + 7.77) < 0.15 && s0.p > 0.1 && s1.p > 0.1, `${(s0.slope * 10).toFixed(2)} (p=${s0.p.toFixed(3)}) / ${(s1.slope * 10).toFixed(2)} (p=${s1.p.toFixed(3)})`);
    const frac = (ix, per) => { let n = 0, t = 0; for (const c of list) { const f = ix.trend[per].fdr[c]; if (f !== 255) t++; if (f === 1) n++; } return [n, t]; };
    const f1 = frac(PR, '1950-2025'), f2 = frac(PR, '1981-2025'), f3 = frac(RX, '1950-2025'), f4 = frac(RX, '1981-2025');
    check('yağış: FDR anlamlı hücre sayıları PRCPTOT 187 / 2, Rx1day 201 / 194 (7958 hücre)', f1[0] === 187 && f2[0] === 2 && f3[0] === 201 && f4[0] === 194 && f1[1] === 7958, [f1, f2, f3, f4].map(x => x[0]).join(' / '));
    // tarayıcıdaki Hamed–Rao ile dosyadaki p
    for (const [code, per] of [['PRCPTOT', '1981-2025'], ['Rx1day', '1950-2025'], ['P_CDD', '1981-2025']]) {
      const ix = loadY(code), t = ix.trend[per], [a, b] = per.split('-').map(Number), yrs = core.yearsOf(ix), dpA = [], dsA = [];
      for (let k = 0; k < list.length; k += 11) {
        const c = list[k]; if (t.p[c] === 255) continue;
        const sc = core.cellSeries(ix, c), xs = [], ts = []; yrs.forEach((y, i) => { if (y >= a && y <= b) { ts.push(y); xs.push(sc[i]); } });
        const r = core.senMK(ts, xs); if (!r) continue; dpA.push(Math.abs(r.p - t.p[c] / 254)); dsA.push(Math.abs(r.slope * 10 - core.slopeAt(ix, per, c)));
      }
      const q = (arr, f) => arr.sort((x, y) => x - y)[Math.floor(f * (arr.length - 1))];
      // dosyadaki p, nicemlenmemiş (float32) seriden; tarayıcı nicemli tamsayı seriden hesaplar (PRCPTOT 0,5 mm, Rx1day 0,1 mm): bağlar ve sıralar değişir, uçlarda p farkı büyüyebilir
      check(`yağış ${code} ${per}: tarayıcı p ≈ dosya p (medyan fark < 0,006, %95 < 0,03), eğim farkı küçük`, q(dpA, .5) < 0.006 && q(dpA, .95) < 0.03 && q(dsA, .99) < 0.5, `p medyan ${q(dpA, .5).toFixed(4)}, %95 ${q(dpA, .95).toFixed(4)}, %99 ${q(dpA, .99).toFixed(4)}; eğim %99 ${q(dsA, .99).toFixed(4)}`);
    }
    // normalin yüzdesi: 100·(yıl − normal)/normal
    const c0 = core.cellAt(cells, 32.5, 37.9), pctv = (core.valueAt(PR, yy, c0) - core.normalAt(PR, c0)) / core.normalAt(PR, c0) * 100;
    check('yağış: Konya 2025 PRCPTOT normalin yüzdesi (−100…+100 aralığında)', pctv > -100 && pctv < 100, pctv.toFixed(1) + ' %');
  } else console.log('ATLANDI yağış paketi (veri/yagis/ yok)');
}
// 8) sıkıştırılmış kopyalar (paket/*.ikz) .bin dosyalarıyla bayt bayt aynı
{
  const r = spawnSync(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), 'paketle.mjs'), '--denetle'], { encoding: 'utf8' });
  check('paket/*.ikz ↔ .bin tam eşitlik', r.status === 0, (r.stdout || r.stderr).trim());
}
// 9) aylık paket (veri/aylik/, IKZ2): bütün dosyalar açılır; 12 ay ↔ yıllık paket; tanımsız eğilim kuralı; tarayıcı p ↔ dosya p; doğrudan hesap
{
  const aroot = path.resolve(root, '../aylik');
  if (existsSync(path.join(aroot, 'meta.json'))) {
    const { gunzipSync } = await import('node:zlib'), { decode2, neighbours } = await import('../js/paket.js'), AY = await import('../js/aylik.js');
    const am = JSON.parse(readFileSync(path.join(aroot, 'meta.json'), 'utf8')), ym = JSON.parse(readFileSync(path.join(root, '../yagis/meta.json'), 'utf8'));
    const iroot = path.resolve(root, '../isi/aylik'), iam = JSON.parse(readFileSync(path.join(iroot, 'meta.json'), 'utf8')), ikod = Object.keys(iam.indices);
    const nb = neighbours(cells), kodlar = Object.keys(am.indices), NYa = am.years.n;
    const app = readFileSync(path.join(root, '../../v2/js/app.js'), 'utf8'), set = app.match(/AY_KOD = new Set\(\[([^\]]+)\]/)[1].match(/\w+/g);
    check('aylık: gösterge listesi app.js, aylik.js ve meta.json içinde aynı (15 + 5)', kodlar.length === 15 && ikod.length === 5 && [...set].sort().join() === [...kodlar, ...ikod].sort().join() && Object.keys(AY.SINIR).sort().join() === [...kodlar, ...ikod].sort().join());
    const loadA = (k, m) => { const u = gunzipSync(readFileSync(path.join(aroot, `${k}_${String(m).padStart(2, '0')}.ikz`))); return AY.parseAy(am.indices[k], am, decode2(u.buffer.slice(u.byteOffset, u.byteOffset + u.length), nb), cells.N); };
    let bayt = 0; const SAY = new Set(['TR', 'TX30', 'TX35', 'FD', 'HDWN', 'R1mm', 'R10mm', 'R20mm']), leap = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const gunler = (y, m) => (m === 1 && y === 1950 ? 30 : [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]);
    const sehir = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'aylik_dogrudan.json'), 'utf8')); let sBad = 0, sN = 0;
    for (const k of kodlar) {
      const yag = !!ym.indices[k], e = yag ? ym.indices[k] : meta.indices[k];
      const annual = new Int16Array(readFileSync(path.join(root, yag ? '../yagis' : '.', e.file)).slice().buffer);
      const acc = new Float64Array(NYa * cells.N), w = new Float64Array(NYa); let kural = 0, fdrBad = 0;
      for (let m = 1; m <= 12; m++) {
        bayt += readFileSync(path.join(aroot, `${k}_${String(m).padStart(2, '0')}.ikz`)).length;
        const ix = loadA(k, m);
        for (let y = 0, i = 0; y < NYa; y++) { const g = k.endsWith('MEAN') || k === 'DTR' ? gunler(1950 + y, m) : 1; w[y] += g; for (let c = 0; c < cells.N; c++, i++) { const v = ix.data[i]; if (v === core.MISSING) { acc[i] = NaN; continue; } acc[i] = k === 'Rx1day' ? Math.max(acc[i], v) : acc[i] + v * g; } }
        for (const per of am.trend_periods) { const t = ix.trend[per]; for (let c = 0; c < cells.N; c++) if ((t.p[c] === 255) !== (t.fdr[c] === 255) || (t.p[c] === 255) !== (t.slope[c] === core.MISSING)) fdrBad++; }
        if (SAY.has(k)) for (const per of am.trend_periods) { const [a, b] = per.split('-').map(Number), t = ix.trend[per]; for (let c = 0; c < cells.N; c += 5) { const h = new Map(); let mx = 0; for (let y = a; y <= b; y++) { const v = ix.data[(y - 1950) * cells.N + c], q = (h.get(v) || 0) + 1; h.set(v, q); if (q > mx) mx = q; } if ((b - a + 1 === mx) !== (t.p[c] === 255)) kural++; } }
        for (const [ad, r] of Object.entries(sehir)) { const [, la, lo, t] = ad.split('|'), [y, mm] = t.split('-').map(Number); if (mm !== m) continue; const v = core.valueAt(ix, y - 1950, core.cellAt(cells, +lo, +la)); sN++; if (Math.abs(v - r[k]) > (SAY.has(k) ? 0 : ix.scale / 2 + 1e-6)) { sBad++; console.log('   ', ad, k, v, r[k]); } }
      }
      let bad = 0, mx = 0; const sc = am.indices[k].scale, ort = k.endsWith('MEAN') || k === 'DTR', pay = SAY.has(k) ? 0 : (ort || k === 'Rx1day' ? sc / 2 : 6 * sc) + e.scale / 2 + 1e-4;
      for (let y = 0, i = 0; y < NYa; y++) for (let c = 0; c < cells.N; c++, i++) { const d = Math.abs(acc[i] / (ort ? w[y] : 1) * sc - annual[i] * e.scale); if (!(d <= pay)) bad++; if (d > mx) mx = d; }
      check(`aylık ${k}: 12 ay = yıllık paket (${annual.length} hücre-yıl${SAY.has(k) ? ', tam eşit' : ', pay ' + pay.toFixed(3)}); eğilim alanları tutarlı`, bad === 0 && kural === 0 && fdrBad === 0, `en büyük fark ${mx.toFixed(4)}, uymayan ${bad}/${kural}/${fdrBad}`);
    }
    for (const k of ikod) { // ısı stresi: 12 ay ↔ yıllık veri/isi (Türkiye); tek tük eksik ay arşivde de eksiktir
      const an = new Int16Array(readFileSync(path.join(root, '../isi', k + '.bin')).slice().buffer), acc = new Float64Array(an.length), sc = iam.indices[k].scale; let bad = 0, eksik = 0, bos = 0;
      for (let m = 1; m <= 12; m++) {
        const u = gunzipSync(readFileSync(path.join(iroot, `${k}_${String(m).padStart(2, '0')}.ikz`))), ix = AY.parseAy(iam.indices[k], iam, decode2(u.buffer.slice(u.byteOffset, u.byteOffset + u.length), nb), cells.N);
        const w = k === 'UTCIMAX' ? ({ 6: 30, 7: 31, 8: 31 }[m] || 0) / 92 * sc : 1;
        for (let y = 0; y < iam.years.n; y++) for (const c of list) { const i = y * cells.N + c, v = ix.data[i]; if (v === core.MISSING) { acc[i] = NaN; eksik++; } else acc[i] = k === 'UTCISERI' ? Math.max(acc[i], v) : acc[i] + v * w; }
        for (const c of list) if (!(ix.normal[c] >= -50)) bos++;
      }
      for (let y = 0; y < iam.years.n; y++) for (const c of list) { const i = y * cells.N + c, d = Math.abs(acc[i] - an[i] * (k === 'UTCIMAX' ? .01 : 1)); if (d > (k === 'UTCIMAX' ? .1 : 0)) bad++; }
      check(`aylık ${k}: 12 ay = yıllık ısı stresi paketi`, bad === 0 && eksik < 30 && bos === 0, `uymayan ${bad}, eksik ay ${eksik}`);
    }
    check(`aylık: dört hücre × Temmuz 2025 ve Ocak 1992, günlük dosyadan düz döngü (${sN} değer)`, sBad === 0 && sN === 120);
    check('aylık: paket 60 MB altında', bayt < 60e6, (bayt / 1e6).toFixed(1) + ' MB');
    for (const [k, m, per] of [['TMEAN', 7, '1981-2025'], ['TR', 7, '1950-2025'], ['PRCPTOT', 1, '1981-2025']]) {
      const ix = loadA(k, m), t = ix.trend[per], [a, b] = per.split('-').map(Number), ts = [], dp = []; for (let y = a; y <= b; y++) ts.push(y);
      for (let j = 0; j < list.length; j += 11) { const c = list[j]; if (t.p[c] === 255) continue; dp.push(Math.abs(core.senMK(ts, Array.from(core.cellSeries(ix, c)).slice(a - 1950)).p - t.p[c] / 254)); }
      dp.sort((x, y) => x - y); check(`aylık ${k} ay ${m} ${per}: tarayıcı p ≈ dosya p (medyan < 0,01)`, dp[dp.length >> 1] < 0.01, `n=${dp.length} medyan ${dp[dp.length >> 1].toFixed(4)}, %95 ${dp[Math.floor(dp.length * .95)].toFixed(4)}`);
    }
  } else console.log('ATLANDI aylık paket (veri/aylik/ yok)');
}
console.log(fail ? `\n${fail} kontrol başarısız` : '\nTüm kontroller geçti');
process.exit(fail ? 1 : 0);
