import * as core from './core.js';
import { INDICES, GROUPS, MODES } from './indices.js';
import { RAMPS, sequentialEdges, divergingEdges, classify, decimalsFor } from './colors.js';
import { createMap } from './map.js';
import { createChart } from './chart.js';

const HERE = new URL('../', import.meta.url); // v2/ klasörü; sayfa kökten de yüklenebilir
const BASE = new URL('../veri/indisler/', HERE).href;
const $ = id => document.getElementById(id);
const fmt = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const sgn = (v, d = 1) => { const r = +v.toFixed(d); return (r > 0 ? '+' : r < 0 ? '−' : '') + fmt(Math.abs(r), d); };
const fmtP = p => (p < 0.001 ? 'p < 0,001' : 'p = ' + fmt(p, p < 0.01 ? 4 : 3));
const slug = s => s.replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[âî]/g, m => (m === 'â' ? 'a' : 'i')).replace(/ç/g, 'c').replace(/ğ/g, 'g').replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ş/g, 's').replace(/ü/g, 'u');
const UNIT_ASCII = { 'gün': 'gun', '°C': 'C', '% gün': 'yuzde', '°C gün': 'C_gun' };
const PRIORITY = ['İstanbul', 'Ankara', 'İzmir', 'Diyarbakır', 'Samsun', 'Antalya', 'Erzurum', 'Van', 'Adana', 'Trabzon', 'Kırşehir', 'Bursa', 'Şanlıurfa', 'Muğla', 'Mersin', 'Konya', 'Sivas', 'Kayseri', 'Edirne', 'Eskişehir', 'Malatya', 'Kars', 'Gaziantep', 'Çanakkale'];
const PERIODS = ['1950-2025', '1981-2025'];

async function getJSON(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
async function getBuf(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }

(async function main() {
  let meta, cells, provOf, geo, iller;
  try {
    let cb, pb;
    [meta, cb, pb, geo, iller] = await Promise.all([getJSON(BASE + 'meta.json'), getBuf(BASE + 'cells.bin'), getBuf(BASE + 'province_of_cell.bin'), getJSON(new URL('data/geo.json', HERE).href), getJSON(new URL('data/iller.json', HERE).href)]);
    cells = core.parseCells(cb); provOf = core.parseProvinces(pb, cells.N);
  } catch (e) { console.error(e); $('bildirim').textContent = 'Veri dosyaları açılamadı. Sayfayı yenileyin; sorun sürerse güncel atlasa gidin.'; return; }
  const N = cells.N, Y0 = meta.years.first, Y1 = meta.years.last, NY = meta.years.n;
  const maskList = core.maskCells(cells);
  const provCells = iller.map(() => []);
  for (const c of maskList) provCells[provOf[c]].push(c);
  const provSlug = iller.map(i => slug(i.ad));

  // ---- durum + adres ----
  const q = new URLSearchParams(location.search);
  const st = {
    g: INDICES[q.get('g')] && meta.indices[q.get('g')] ? q.get('g') : 'TMEAN',
    m: MODES.some(m => m.id === q.get('m')) ? q.get('m') : 'anomali',
    y: Math.max(Y0, Math.min(Y1, +q.get('y') || Y1)),
    d: PERIODS.includes(q.get('d')) ? q.get('d') : '1981-2025',
    a: Math.max(Y0, Math.min(Y1 - 29, +q.get('a') || 1961)), b: Math.max(Y0, Math.min(Y1 - 29, +q.get('b') || 1996)),
    nb: q.get('nb') === '1', cell: -1, il: -1,
  };
  if (q.get('il') && provSlug.includes(q.get('il'))) st.il = provSlug.indexOf(q.get('il'));
  else if (q.get('h') != null && +q.get('h') >= 0 && +q.get('h') < N) st.cell = +q.get('h');
  else st.cell = core.cellAt(cells, 32.9, 39.9); // Ankara
  function syncUrl() {
    const p = new URLSearchParams({ g: st.g, m: st.m });
    if (st.m === 'yil' || st.m === 'anomali') p.set('y', st.y);
    if (st.m === 'egilim') p.set('d', st.d);
    if (st.m === 'fark') { p.set('a', st.a); p.set('b', st.b); }
    if (st.nb) p.set('nb', 1);
    if (st.il >= 0) p.set('il', provSlug[st.il]); else if (st.cell >= 0) p.set('h', st.cell);
    history.replaceState(null, '', '?' + p);
  }

  // ---- gösterge verisi (tembel) ----
  const cache = new Map();
  const getIndex = code => {
    if (!cache.has(code)) {
      const e = meta.indices[code];
      cache.set(code, Promise.all([getBuf(BASE + e.file), getBuf(BASE + e.normal_file), getBuf(BASE + e.trend_file)])
        .then(([data, normal, trend]) => core.parseIndex(e, meta, { data, normal, trend }, N))
        .catch(err => { cache.delete(code); throw err; }));
    }
    return cache.get(code);
  };

  // ---- denetimleri kur ----
  const selG = $('gosterge');
  for (const g of GROUPS) {
    const og = document.createElement('optgroup'); og.label = g.ad;
    for (const k of g.kodlar) { if (!meta.indices[k]) continue; const o = new Option(INDICES[k].ad + ' (' + k.replace('_', ' ') + ') · ' + INDICES[k].birim, k); og.append(o); }
    selG.append(og);
  }
  selG.value = st.g;
  $('modlar').innerHTML = MODES.map(m => `<button type="button" data-m="${m.id}" aria-pressed="false">${m.ad}</button>`).join('');
  const yrOpts = Array.from({ length: Y1 - 29 - Y0 + 1 }, (_, i) => Y0 + i);
  for (const [id, v] of [['donemA', st.a], ['donemB', st.b]]) { const s = $(id); for (const y of yrOpts) s.append(new Option(y + '–' + (y + 29), y)); s.value = v; }
  const ilSel = $('ilSec'); ilSel.append(new Option('İl seçin…', ''));
  iller.forEach((il, i) => ilSel.append(new Option(il.ad, i)));
  $('itme').innerHTML = [['K', 'Kuzeye', 'M7 2l5 6H2z'], ['G', 'Güneye', 'M7 12L2 6h10z'], ['B', 'Batıya', 'M2 7l6-5v10z'], ['D', 'Doğuya', 'M12 7L6 2v10z']].map(([k, a, d]) => `<button type="button" data-k="${k}" aria-label="${a} bir hücre"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="${d}" fill="currentColor"/></svg></button>`).join('');
  $('uyari1').textContent = 'Yeniden analiz hücresi, istasyon ölçümü değildir.';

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
    const v = cur.vals[c], ind = INDICES[st.g]; if (v !== v) return 'veri yok';
    if (st.m === 'egilim') return sgn(v, cur.dec) + ' ' + ind.birim + ' / 10 yıl' + (cur.sig[c] === 1 ? '' : ' (anlamlı değil)');
    if (st.m === 'anomali' || st.m === 'fark') return sgn(v, cur.dec) + ' ' + ind.birim;
    return fmt(v, cur.dec) + ' ' + ind.birim;
  }

  // ---- alan hesabı ----
  const edgeCache = new Map();
  function field(ix) {
    const v = new Float32Array(N); let sig = null;
    const y = st.y - Y0;
    if (st.m === 'yil') for (let c = 0; c < N; c++) v[c] = core.valueAt(ix, y, c);
    else if (st.m === 'anomali') for (let c = 0; c < N; c++) v[c] = core.valueAt(ix, y, c) - core.normalAt(ix, c);
    else if (st.m === 'normal') for (let c = 0; c < N; c++) v[c] = core.normalAt(ix, c);
    else if (st.m === 'egilim') { const t = ix.trend[st.d]; sig = t.fdr; for (let c = 0; c < N; c++) v[c] = core.slopeAt(ix, st.d, c); }
    else for (let c = 0; c < N; c++) v[c] = core.windowMean(ix, c, st.b, st.b + 29) - core.windowMean(ix, c, st.a, st.a + 29);
    return { v, sig };
  }
  function pooled(ix) { // renk sınırları için: yıllar boyunca (her 3. yıl) Türkiye hücreleri
    const out = [];
    const add = f => { for (const c of maskList) { const x = f(c); if (x === x) out.push(x); } };
    if (st.m === 'yil') for (let y = 0; y < NY; y += 3) add(c => core.valueAt(ix, y, c));
    else if (st.m === 'anomali') for (let y = 0; y < NY; y += 3) add(c => core.valueAt(ix, y, c) - core.normalAt(ix, c));
    return out;
  }
  function layerFor(ix) {
    const { v, sig } = field(ix), ind = INDICES[st.g], diverging = st.m === 'anomali' || st.m === 'egilim' || st.m === 'fark';
    const key = [st.g, st.m, st.d, st.a, st.b].join('|');
    let edges = edgeCache.get(key);
    if (!edges) {
      let vals = pooled(ix); if (!vals.length) { vals = []; for (const c of maskList) if (v[c] === v[c]) vals.push(v[c]); }
      edges = vals.length ? (diverging ? divergingEdges(vals) : sequentialEdges(vals, ind.birim === 'gün')) : [0];
      edgeCache.set(key, edges);
    }
    const dec = decimalsFor(edges), cls = new Uint8Array(N); classify(v, edges, cls);
    let pal;
    if (diverging) { pal = [...RAMPS.div]; if (ind.dir < 0) pal.reverse(); }
    else { const r = RAMPS[ind.ramp], k = edges.length + 1; pal = Array.from({ length: k }, (_, i) => r[Math.round(i * (r.length - 1) / Math.max(1, k - 1))]); }
    return { vals: v, sig, cls, edges, dec, palette: pal, diverging };
  }

  // ---- yazılar ----
  const modeTitle = () => {
    const ind = INDICES[st.g], u = ind.birim;
    switch (st.m) {
      case 'yil': return [ind.ad + ', ' + st.y, u + ' · yıllık değer'];
      case 'anomali': return [ind.ad + ', ' + st.y + ' anomalisi', u + ' · 1991–2020 normalinden fark. Kırmızı her zaman ısınma yönüdür.'];
      case 'normal': return [ind.ad + ', 1991–2020 normali', u + ' · otuz yıllık ortalama'];
      case 'egilim': return [ind.ad + ', eğilim ' + st.d.replace('-', '–'), u + ' / 10 yıl · Sen eğimi. Soluk ve noktalı hücrelerde eğilim anlamlı değil (FDR).'];
      default: return [ind.ad + ', ' + st.b + '–' + (st.b + 29) + ' eksi ' + st.a + '–' + (st.a + 29), u + ' · iki otuz yıllık ortalamanın farkı. Kırmızı her zaman ısınma yönüdür.'];
    }
  };
  function renderLegend() {
    const L = cur, [t, s] = modeTitle(), n = L.palette.length;
    let h = `<div class="lg-title"><b>${t}</b><span>${s}</span></div><div class="lg-bar" style="grid-template-columns:repeat(${n},1fr)">` + L.palette.map(c => `<i style="background:${c}"></i>`).join('') + '</div><div class="lg-ticks">';
    const skip = $('legend').clientWidth / n < 40 ? 2 : 1;
    L.edges.forEach((e, k) => { if (k % skip === 0 || skip === 1) h += `<span style="left:${(k + 1) / n * 100}%">${fmtEdge(e, L)}</span>`; });
    h += '</div>';
    let extra = '<span class="lg-x"><i class="miss"></i>Veri yok</span>';
    if (st.m === 'egilim') extra += '<span class="lg-x"><i class="weak"></i>Eğilim anlamlı değil (FDR, α = 0,10)</span>';
    if (st.nb) extra += '<span class="lg-x">Komşu ülkeler soluk</span>';
    $('legend').innerHTML = h + '<div class="lg-extra">' + extra + '</div>';
  }
  const fmtEdge = (e, L) => (L.diverging ? sgn(e, L.dec) : fmt(e, L.dec));

  // ---- seçim ve panel ----
  const model = () => {
    const ind = INDICES[st.g];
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
    const v = o.values[yy - Y0], ind = INDICES[st.g];
    el.textContent = Number.isFinite(v) ? yy + ': ' + fmt(v, o.dec) + ' ' + ind.birim + (Number.isFinite(o.normal) ? ' · normalden ' + sgn(v - o.normal, o.dec) : '') : yy + ': veri yok';
  }

  function trendInfo(series, ix, cellId, areaMode) {
    const years = core.yearsOf(ix), out = [];
    for (const per of PERIODS) {
      const [a, b] = per.split('-').map(Number), ts = [], xs = [];
      years.forEach((y, i) => { if (y >= a && y <= b) { ts.push(y); xs.push(series[i]); } });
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
    const dec = ind.birim === 'gün' || ind.birim === '°C gün' ? 2 : 2, u = ind.birim + ' / 10 yıl';
    return tr.map(t => {
      if (t.none) return `<p><b>${t.per.replace('-', '–')}</b> Eğilim hesaplanamadı (yeterli veri yok).</p>`;
      const dir = t.slope10 > 0 ? 'artış' : 'azalış'; let w;
      if (!areaMode) {
        if (t.fdr === 1) w = `Anlamlı ${dir}. Alan anlamlılığı sınaması (FDR, α = 0,10) geçildi.`;
        else if (t.fdr === 0) w = `Anlamlı değil (${fmtP(t.p)}).`;
        else w = 'Sınanamadı: seri neredeyse sabit.';
      } else w = t.p < 0.05 ? `Anlamlı ${dir} (${fmtP(t.p)}).` : `Anlamlı değil (${fmtP(t.p)}).`;
      return `<p><b>${t.per.replace('-', '–')}</b> <span class="sl">${sgn(t.slope10, dec)} ${u}</span> <span class="ci">%90 aralığı ${sgn(t.lo10, dec)} … ${sgn(t.hi10, dec)}</span>${w}</p>`;
    }).join('');
  }
  function buildModel(ix, series, normal, tr, dec, areaMode) {
    const ind = INDICES[st.g], years = core.yearsOf(ix);
    const vals = Array.from(series).filter(Number.isFinite);
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const yHi = years[Array.from(series).indexOf(hi)], yLo = years[Array.from(series).indexOf(lo)];
    const sel = (st.m === 'yil' || st.m === 'anomali') ? st.y : null;
    const aria = `${ind.ad}, ${Y0}–${Y1} yıllık seri. En düşük ${fmt(lo, dec)} ${ind.birim} (${yLo}), en yüksek ${fmt(hi, dec)} ${ind.birim} (${yHi}).` + tr.filter(t => !t.none).map(t => ` ${t.per.replace('-', '–')} eğilimi ${sgn(t.slope10, 2)} ${ind.birim} / 10 yıl.`).join('');
    return {
      zeroFloor: ind.birim !== '°C', years, values: series, normal, run: core.runningMean(series, 10), dir: ind.dir, dec, sel, aria,
      trends: tr.filter(t => !t.none).map((t, i) => ({ from: t.from, to: t.to, slope: t.slope, intercept: t.intercept, dash: i ? '' : '7 4' })),
      idle: sel != null ? '' : 'Grafikte bir yılın üzerine gelin.', stats: { lo, hi, yLo, yHi },
    };
  }
  const decFor = (ind, areaMode) => ind.birim === '°C gün' ? 0 : ind.birim === 'gün' ? (areaMode ? 1 : 0) : 1;

  function renderPanel(ix) {
    const ind = INDICES[st.g], m = model();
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
    const dec = decFor(ind, areaMode);
    tr = trendInfo(series, ix, m.c, areaMode);
    const md = buildModel(ix, series, normal, tr, dec, areaMode);
    $('pBaslik').textContent = title; $('pAlt').textContent = sub; $('pGovde').hidden = false;
    const yi = st.y - Y0, vSel = series[yi];
    const { lo, hi, yLo, yHi } = md.stats;
    $('anahtar').innerHTML = row('Normal 1991–2020', Number.isFinite(normal) ? fmt(normal, dec) + ' ' + ind.birim : 'yok')
      + row(st.y + ' değeri', Number.isFinite(vSel) ? fmt(vSel, dec) + ' ' + ind.birim + (Number.isFinite(normal) ? `<small>normalden ${sgn(vSel - normal, dec)}</small>` : '') : 'veri yok')
      + row('En yüksek', fmt(hi, dec) + ' ' + ind.birim + `<small>${yHi}</small>`) + row('En düşük', fmt(lo, dec) + ' ' + ind.birim + `<small>${yLo}</small>`);
    store.sel = { values: series, normal, dec, idle: (md.sel != null ? '' : md.idle) };
    chartSel.update(md);
    hoverReadout(null, 'sel');
    $('grafikAnahtar').innerHTML = chartKey(ind);
    $('egilimler').innerHTML = trendHTML(tr, ind, areaMode);
    $('csv').onclick = () => downloadCsv(ix, series, normal, m);
    const btn = $('ilBtn');
    if (m.kind === 'cell' && cells.mask[m.c]) { btn.hidden = false; btn.textContent = iller[provOf[m.c]].ad + ' il özetini göster'; btn.onclick = () => selectProvince(provOf[m.c]); }
    else if (m.kind === 'il') { btn.hidden = false; btn.textContent = 'Hücre seçimine dön'; btn.onclick = () => { selectCell(core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) >= 0 ? core.cellAt(cells, iller[st.il].lon, iller[st.il].lat) : provCells[st.il][0]); }; }
    else btn.hidden = true;
    $('itme').hidden = m.kind !== 'cell';
    $('uyari1').textContent = m.kind === 'il' ? 'İl ortalaması, il çokgenine düşen yeniden analiz hücrelerinin ağırlıklı ortalamasıdır; istasyon ölçümü değildir.' : 'Yeniden analiz hücresi, istasyon ölçümü değildir.';
  }
  const row = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  const chartKey = ind => [['k-norm', 'normal 1991–2020'], ['k-warm', ind.dir > 0 ? 'normalin üstü' : 'normalin üstü (daha soğuk)'], ['k-cold', ind.dir > 0 ? 'normalin altı' : 'normalin altı (daha sıcak)'], ['k-run', '10 yıllık ortalama'], ['k-t1', 'Sen eğimi 1950–2025'], ['k-t2', 'Sen eğimi 1981–2025']].map(([c, t]) => `<span class="ki"><span class="k ${c}"></span>${t}</span>`).join('');

  function renderStrip(ix) {
    const ind = INDICES[st.g], dec = decFor(ind, true);
    const series = core.areaSeries(ix, cells, maskList), normal = core.areaNormal(ix, cells, maskList);
    const tr = trendInfo(series, ix, -1, true), md = buildModel(ix, series, normal, tr, dec, true);
    store.tr = { values: series, normal, dec, idle: md.sel != null ? '' : md.idle };
    chartTr.update(md); hoverReadout(null, 'tr');
    $('sBaslik').textContent = 'Türkiye ortalaması: ' + ind.ad;
    $('sAlt').textContent = `${fmt(maskList.length, 0).replace(/,/g, '.')} hücrenin enlem ağırlıklı ortalaması · ${ind.birim}`;
    const yi = st.y - Y0, v = series[yi];
    let h = row('Normal 1991–2020', fmt(normal, dec) + ' ' + ind.birim) + row(st.y + ' değeri', Number.isFinite(v) ? fmt(v, dec) + ' ' + ind.birim + `<small>normalden ${sgn(v - normal, dec)}</small>` : 'veri yok');
    for (const t of tr.slice().reverse()) {
      if (t.none) continue;
      const tt = ix.trend[t.per]; let tested = 0, sig = 0, up = 0, down = 0;
      for (const c of maskList) { const f = tt.fdr[c]; if (f !== 255) tested++; if (f === 1) { sig++; if (tt.slope[c] > 0) up++; else if (tt.slope[c] < 0) down++; } }
      h += row('Eğilim ' + t.per.replace('-', '–'), `${sgn(t.slope10, 2)} ${ind.birim} / 10 yıl<small>%90 aralığı ${sgn(t.lo10, 2)} … ${sgn(t.hi10, 2)} · ${fmtP(t.p)}</small>`);
      h += row('Anlamlı hücre ' + t.per.replace('-', '–'), tested ? `${fmt(sig * 100 / tested, 0)}% (${fmt(sig, 0).replace(/,/g, '.')} / ${fmt(tested, 0).replace(/,/g, '.')})<small>${fmt(up, 0).replace(/,/g, '.')} artış, ${fmt(down, 0).replace(/,/g, '.')} azalış${sig - up - down ? ', ' + fmt(sig - up - down, 0).replace(/,/g, '.') + ' hücrede eğim sıfıra yuvarlanıyor (çoğu yıl değer sıfır)' : ''} · FDR α = 0,10</small>` : 'sınanabilen hücre yok');
    }
    $('sAnahtar').innerHTML = h;
  }

  function downloadCsv(ix, series, normal, m) {
    const ind = INDICES[st.g], u = UNIT_ASCII[ind.birim] || 'birim', years = core.yearsOf(ix);
    let s = `yil,${st.g}_${u},normal_1991_2020,anomali\n`;
    years.forEach((y, i) => { const v = series[i]; s += `${y},${Number.isFinite(v) ? +v.toFixed(3) : ''},${Number.isFinite(normal) ? +normal.toFixed(3) : ''},${Number.isFinite(v) && Number.isFinite(normal) ? +(v - normal).toFixed(3) : ''}\n`; });
    const name = m.kind === 'il' ? 'il_' + provSlug[st.il] : `hucre_${cells.lat[m.c].toFixed(1)}N_${cells.lon[m.c].toFixed(1)}E`;
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([s], { type: 'text/csv;charset=utf-8' })); a.download = `iklimanaliz_${st.g}_${name}.csv`;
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
    let ix = ixNow && ixNow.code === st.g ? ixNow : null;
    if (!ix) {
      $('legend').innerHTML = '<div class="lg-title"><b>Yükleniyor…</b><span>' + INDICES[st.g].ad + '</span></div>';
      document.body.setAttribute('aria-busy', 'true');
      try { ix = await getIndex(st.g); ix.code = st.g; } catch (e) { console.error(e); if (my === token) { $('bildirim').textContent = 'Gösterge dosyası yüklenemedi. Bağlantınızı denetleyip yeniden deneyin.'; document.body.removeAttribute('aria-busy'); } return; }
      if (my !== token) return;
      document.body.removeAttribute('aria-busy'); ixNow = ix;
    }
    cur = layerFor(ix);
    const none = !cur.cls.some(v => v !== 255);
    mapApi.setLayer({ cls: cur.cls, palette: cur.palette, sig: cur.sig });
    mapApi.setSelected(st.il >= 0 ? -1 : st.cell, st.il);
    renderLegend();
    $('bildirim').textContent = none ? (st.y === Y0 && (st.m === 'yil' || st.m === 'anomali') ? INDICES[st.g].ad + ' için ' + Y0 + ' değeri yok (kış göstergeleri 1951’de başlar).' : 'Bu görünüm için veri yok.') : $('bildirim').textContent;
    renderPanel(ix); renderStrip(ix); syncControls(); syncUrl();
  }
  function syncControls() {
    document.querySelectorAll('#modlar button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === st.m));
    $('altYil').hidden = !(st.m === 'yil' || st.m === 'anomali'); $('altEgilim').hidden = st.m !== 'egilim'; $('altFark').hidden = st.m !== 'fark';
    document.querySelectorAll('#altEgilim button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === st.d));
    $('yil').value = st.y; $('yilOut').textContent = st.y;
    $('tanim').innerHTML = `<b>${INDICES[st.g].ad}</b> <span class="code">${st.g.replace('_', ' ')}</span> · ${INDICES[st.g].tanim} Birim: ${INDICES[st.g].birim}.`;
    const nm = INDICES[st.g].ad;
    document.title = nm + ' · Türkiye sıcaklık atlası, 1950–2025 · İklimAnaliz';
  }

  selG.addEventListener('change', () => { st.g = selG.value; refresh(); });
  $('modlar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.m = b.dataset.m; stopPlay(); refresh(); } });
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
  function stopPlay() { clearInterval(timer); timer = 0; const b = $('oynat'); b.textContent = 'Oynat'; b.setAttribute('aria-pressed', 'false'); b.setAttribute('aria-label', 'Yılları sırayla oynat'); }
  $('oynat').addEventListener('click', () => {
    if (timer) { stopPlay(); return; }
    const b = $('oynat'); b.textContent = 'Durdur'; b.setAttribute('aria-pressed', 'true'); b.setAttribute('aria-label', 'Oynatmayı durdur');
    if (st.y >= Y1) st.y = Y0 - 1;
    timer = setInterval(() => { if (st.y >= Y1) { stopPlay(); return; } st.y++; refresh(); }, 420);
  });

  layerOpts();
  if (st.il >= 0) ilSel.value = st.il;
  await refresh();
  if (st.cell >= 0) mapApi.flyTo(cells.lon[st.cell], cells.lat[st.cell]);
  window.__atlas = { st, core, cells, get cur() { return cur; }, refresh, selectCell, selectProvince, mapApi };
})();
