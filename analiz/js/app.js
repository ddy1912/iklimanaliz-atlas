import * as E from './engine.js?v=6';
import { openData, browserIO, resolveIndicator, loadIndex, loadCur, SEASONS } from './data.js?v=7';
import { drawChart, legendHTML } from './chart.js?v=6';
import { createSelMap, drawResultMap } from './maps.js?v=7';
import { RAMPS, divergingEdges, decimalsFor } from '../../v2/js/colors.js';
import { fmt, sgn, fmtP, birimli, farkB } from './engine.js?v=6';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ROOT = new URL('../../', import.meta.url); // depo kökü
let DEFAULT = { area: { type: 'il', codes: [35] }, ind: ['TMEAN'], from: 1981, to: 2025, cmp: true, A: [1961, 1990], B: [1996, 2025], season: 'yil', y26: false, mapMode: 'egilim', mapInd: 0 };
let PRESETS = [], Y_MIN = 1950, Y_MAX = 2025;
function yillar({ first: a, last: b }) { // paketin yılları veri/indisler/meta.json'dan
  Y_MIN = a; Y_MAX = b; DEFAULT = { ...DEFAULT, to: b, B: [b - 29, b] };
  PRESETS = [[`${a}–${b}`, a, b], [`1981–${b}`, 1981, b], ['1991–2020 (normal)', 1991, 2020], ['Son 30 yıl', b - 29, b], ['Son 10 yıl', b - 9, b]];
  for (const id of ['yFrom', 'yTo', 'a0', 'a1', 'b0', 'b1']) { $(id).min = a; $(id).max = b; }
  const c = D.fams.find(f => f.curMeta); $('y26Yil').textContent = c ? (c.curMeta.partial ? c.curMeta.year + ' yıl içini de göster' : c.curMeta.year + ' yılını da göster (ön veri)') : 'Bu yılı da göster';
}

let D, geo, iller, tabs, S, selMap, uiMode = 'il', tok = 0, timer = 0, worker = null, wid = 0, lastRun = null;
const memo = {};
const pending = new Map();

async function main() {
  const io = browserIO(ROOT);
  try {
    [D, geo, iller] = await Promise.all([openData(io), io.json('v2/data/geo.json'), io.json('v2/data/iller.json')]);
  } catch (e) { console.error(e); $('rapor').innerHTML = '<p class="empty err">Veri dosyaları açılamadı. Sayfayı yenileyin; sorun sürerse daha sonra tekrar deneyin.</p>'; return; }
  yillar(D.fams[0].meta.years); tabs = E.provTables(iller);
  S = E.decodeState(location.search.slice(1), DEFAULT);
  S = { ...DEFAULT, ...S };
  { // adresteki yıllar veri aralığının dışındaysa ya da çok kısaysa varsayılana dönülür
    const uy = (a, b, n) => a >= Y_MIN && b <= Y_MAX && b - a >= n;
    if (!uy(S.from, S.to, 7)) { S.from = DEFAULT.from; S.to = DEFAULT.to; }
    if (S.cmp && !(uy(...S.A, 4) && uy(...S.B, 4))) { S.A = DEFAULT.A; S.B = DEFAULT.B; }
  }
  S.ind = S.ind.filter(id => D.catalog.byId.has(id)); if (!S.ind.length) S.ind = ['TMEAN'];
  uiMode = S.area ? S.area.type : 'il'; if (S.area) memo[S.area.type] = S.area;
  buildIl(); buildInd(); buildPresets(); buildSeasonOptions();
  try { worker = new Worker(new URL('./worker.js?v=6', import.meta.url), { type: 'module' }); worker.onmessage = e => { const f = pending.get(e.data.id); if (f) { pending.delete(e.data.id); f(e.data); } }; worker.onerror = () => { worker = null; }; } catch (e) { worker = null; }
  selMap = createSelMap($('selmap'), {
    geo, cells: D.cells, provOf: D.provOf, tabs, getState: () => S,
    onProvToggle: plate => { const cur = S.area && S.area.type === 'il' ? S.area.codes.slice() : []; const i = cur.indexOf(plate); if (i >= 0) cur.splice(i, 1); else cur.push(plate); setArea({ type: 'il', codes: cur }); },
    onShape: a => { setArea(a); if (a.type !== 'nk') selMap.fit(E.selectCells(D.cells, D.provOf, tabs, a)); },
    onDraft: (m, n) => { if (m === 'cg') { $('cgBitir').disabled = n < 3; $('cgGeri').disabled = n < 1; $('cgIptal').disabled = n < 1; $('cgDurum').textContent = n ? n + ' köşe eklendi' + (n < 3 ? '; en az 3 gerekir.' : '.') : 'Henüz köşe eklenmedi.'; } },
  });
  bind(); syncAll(); setMode(uiMode, true);
  await update(true);
  const list = currentList(); selMap.fit(list);
}

// ---------- durum ----------
function currentList() { return E.selectCells(D.cells, D.provOf, tabs, S.area); }
function setArea(a) { S.area = a; if (a) memo[a.type] = a; syncArea(); schedule(); }
function schedule() { clearTimeout(timer); timer = setTimeout(() => update(false), 90); }

// ---------- kurucular ----------
function buildIl() {
  const names = iller.map((r, i) => ({ ad: r.ad, plate: tabs.plateOfIdx[i] })).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
  $('ilList').innerHTML = names.map(n => `<label class="opt" data-q="${esc(E.slug(n.ad))}"><input type="checkbox" value="${n.plate}"><span>${esc(n.ad)} <span class="hint" style="margin:0;display:inline">(${String(n.plate).padStart(2, '0')})</span></span></label>`).join('');
}
function buildInd() {
  const multi = D.fams.length > 1; let h = '', last = '';
  for (const e of D.catalog.entries) {
    const g = (multi && e.fam !== 'sicaklik' ? e.famAd + ': ' : '') + e.grup;
    if (g !== last) { h += `<h4>${esc(g)}</h4>`; last = g; }
    h += `<label class="opt" data-q="${esc(E.slug(e.ad + ' ' + e.id + ' ' + e.famAd))}" title="${esc(e.tanim)}"><input type="checkbox" value="${esc(e.id)}"><span>${esc(e.ad)}${Object.keys(e.seasons).length > 1 ? ' <span class="hint" style="margin:0;display:inline">(mevsimli)</span>' : ''}</span></label>`;
  }
  $('indList').innerHTML = h;
}
function buildPresets() { $('presets').innerHTML = PRESETS.map(([t, a, b], i) => `<button type="button" data-i="${i}">${esc(t)}</button>`).join(''); }
function buildSeasonOptions() {
  const avail = new Set(['yil']); for (const e of D.catalog.entries) for (const k of Object.keys(e.seasons)) avail.add(k);
  $('mevsim').innerHTML = SEASONS.filter(s => avail.has(s.id)).map(s => `<option value="${s.id}">${esc(s.ad)}</option>`).join('');
}

// ---------- denetim <-> durum ----------
function syncAll() { syncArea(); syncInd(); syncPeriod(); }
function syncArea() {
  const a = S.area;
  $('ilList').querySelectorAll('input').forEach(i => { i.checked = !!(a && a.type === 'il' && a.codes.includes(+i.value)); });
  const codes = a && a.type === 'il' ? a.codes : [];
  $('ilChips').innerHTML = codes.map(p => `<span class="chip">${esc(tabs.names[tabs.idxOfPlate.get(p)])}<button type="button" data-p="${p}" aria-label="${esc(tabs.names[tabs.idxOfPlate.get(p)])} ilini çıkar">×</button></span>`).join('');
  if (a && a.type === 'dd') { [$('ddW'), $('ddS'), $('ddE'), $('ddN')].forEach((el, i) => { if (document.activeElement !== el) el.value = a.b[i]; }); }
  if (a && a.type === 'nk') { if (document.activeElement !== $('nkLat')) $('nkLat').value = a.lat; if (document.activeElement !== $('nkLon')) $('nkLon').value = a.lon; if (document.activeElement !== $('nkKm')) $('nkKm').value = a.km; }
}
function syncInd() {
  const sel = new Set(S.ind), full = S.ind.length >= 4;
  $('indList').querySelectorAll('input').forEach(i => { i.checked = sel.has(i.value); i.disabled = full && !i.checked; });
  $('indChips').innerHTML = S.ind.map(id => { const e = D.catalog.byId.get(id); return `<span class="chip">${esc(e.ad)}<button type="button" data-id="${esc(id)}" aria-label="${esc(e.ad)} göstergesini çıkar">×</button></span>`; }).join('');
  $('indHint').textContent = full ? 'En çok 4 gösterge seçilebilir; yenisini eklemek için birini çıkarın.' : 'En çok 4 gösterge seçilebilir (' + S.ind.length + ' seçili).';
  const sup = new Set(); S.ind.forEach(id => Object.keys(D.catalog.byId.get(id).seasons).forEach(k => sup.add(k)));
  const ms = $('mevsim'), any = sup.size > 1;
  [...ms.options].forEach(o => { o.disabled = !sup.has(o.value); });
  if (!sup.has(S.season)) S.season = 'yil';
  ms.value = S.season; ms.disabled = !any;
  const lacking = S.season !== 'yil' ? S.ind.filter(id => !D.catalog.byId.get(id).seasons[S.season]).map(id => D.catalog.byId.get(id).ad) : [];
  $('mevsimNot').textContent = !any ? 'Seçili göstergeler yıllık değer verir; mevsim seçimi kapalı.' : lacking.length ? 'Mevsimli veri olmayan göstergeler yıllık değerle gösterilir: ' + lacking.join(', ') + '.' : 'Mevsim seçimi, mevsimli verisi olan göstergelere uygulanır (ortalama sıcaklıklar gibi).';
  // güncel yıl: yalnızca güncel dosyası olan göstergeler
  const items = S.ind.map(id => resolveIndicator(D.catalog, id, S.season)), has = items.some(it => curAvail(it));
  $('y26').disabled = !has; $('y26Lab').classList.toggle('dis', !has);
  $('y26Not').textContent = has ? curNote() : 'Seçili göstergeler için yıl içi (güncel) veri yok.';
}
const curAvail = it => { const f = D.fams.find(x => x.id === it.fam); return !!(f && f.curMeta && f.curMeta.indices && f.curMeta.indices[it.code]); };
function curNote() { const f = D.fams.find(x => x.curMeta); return f ? `${f.curMeta.first.slice(8, 10).replace(/^0/, '')} Oca–${(+f.curMeta.through.slice(8, 10))} ${['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'][+f.curMeta.through.slice(5, 7) - 1]} ${f.curMeta.year}, kesin değil. Eğilime katılmaz.` : ''; }
function syncPeriod() {
  $('yFrom').value = S.from; $('yTo').value = S.to; $('cmp').checked = S.cmp; $('y26').checked = S.y26;
  $('a0').value = S.A[0]; $('a1').value = S.A[1]; $('b0').value = S.B[0]; $('b1').value = S.B[1];
  $('cmpRow').hidden = !S.cmp; $('mevsim').value = S.season;
}
function setMode(m, quiet) {
  uiMode = m;
  document.querySelectorAll('#areaMode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.m === m)));
  for (const k of ['il', 'dd', 'cg', 'nk']) $('p' + k[0].toUpperCase() + k.slice(1)).hidden = k !== m;
  selMap.setMode(m);
  $('mapHint').textContent = { il: 'İli seçmek ya da çıkarmak için haritada üzerine tıklayın.', dd: 'İki karşı köşeye tıklayın.', cg: 'Köşeleri tıklayarak ekleyin; ilk köşeye tıklayınca çokgen kapanır.', nk: 'Merkezi seçmek için tıklayın.', tr: 'Türkiye maskesindeki tüm hücreler kullanılır.' }[m];
  if (quiet) return;
  const prev = S.area && D ? currentList() : [];
  if (m === 'tr') setArea({ type: 'tr' });
  else if (memo[m]) setArea(memo[m]);
  else if (m === 'il') setArea({ type: 'il', codes: [] });
  else if (m === 'nk') { const bb = E.areaInfo(D.cells, prev).bbox; setArea({ type: 'nk', lat: bb ? +((bb[1] + bb[3]) / 2).toFixed(2) : 39.1, lon: bb ? +((bb[0] + bb[2]) / 2).toFixed(2) : 34.2, km: 50 }); }
  else if (m === 'dd') { const bb = E.areaInfo(D.cells, prev).bbox; setArea({ type: 'dd', b: bb ? [bb[0], bb[1], bb[2], bb[3]].map(v => +v.toFixed(2)) : [32, 38.5, 35, 40.5] }); }
  else { setArea(null); $('cgDurum').textContent = 'Henüz köşe eklenmedi.'; }
}

function bind() {
  document.querySelectorAll('#areaMode button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));
  $('ilList').addEventListener('change', e => { const p = +e.target.value, cur = S.area && S.area.type === 'il' ? S.area.codes.slice() : []; const i = cur.indexOf(p); if (e.target.checked && i < 0) cur.push(p); if (!e.target.checked && i >= 0) cur.splice(i, 1); setArea({ type: 'il', codes: cur }); });
  $('ilChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setArea({ type: 'il', codes: S.area.codes.filter(p => p !== +b.dataset.p) }); });
  $('ilTemiz').addEventListener('click', () => setArea({ type: 'il', codes: [] }));
  const filt = (inp, list) => inp.addEventListener('input', () => { const q = E.slug(inp.value.trim()); let g = null, gAny = false; const hs = []; list.querySelectorAll('h4, label').forEach(el => { if (el.tagName === 'H4') { hs.push(el); } }); list.querySelectorAll('label').forEach(l => { l.hidden = !!q && !l.dataset.q.includes(q); }); list.querySelectorAll('h4').forEach(h => { let n = h.nextElementSibling, any = false; while (n && n.tagName === 'LABEL') { if (!n.hidden) any = true; n = n.nextElementSibling; } h.hidden = !any; }); });
  filt($('ilAra'), $('ilList')); filt($('indAra'), $('indList'));
  const num = (id, fn) => $(id).addEventListener('change', fn);
  const dd = () => { const v = ['ddW', 'ddS', 'ddE', 'ddN'].map(i => parseFloat($(i).value)); if (v.every(Number.isFinite) && v[2] > v[0] && v[3] > v[1]) setArea({ type: 'dd', b: v }); };
  ['ddW', 'ddS', 'ddE', 'ddN'].forEach(i => num(i, dd));
  const nk = () => { const lat = parseFloat($('nkLat').value), lon = parseFloat($('nkLon').value), km = parseFloat($('nkKm').value); if ([lat, lon, km].every(Number.isFinite) && km > 0) setArea({ type: 'nk', lat, lon, km: Math.min(600, km) }); };
  ['nkLat', 'nkLon', 'nkKm'].forEach(i => num(i, nk));
  $('cgBitir').addEventListener('click', () => selMap.finishPoly()); $('cgGeri').addEventListener('click', () => selMap.undo()); $('cgIptal').addEventListener('click', () => selMap.cancel());
  $('btnFit').addEventListener('click', () => selMap.fit(currentList()));
  $('indList').addEventListener('change', e => { const id = e.target.value; const i = S.ind.indexOf(id); if (e.target.checked && i < 0 && S.ind.length < 4) S.ind.push(id); else if (!e.target.checked && i >= 0) S.ind.splice(i, 1); if (!S.ind.length) S.ind = [id]; if (S.mapInd >= S.ind.length) S.mapInd = 0; syncInd(); schedule(); });
  $('indChips').addEventListener('click', e => { const b = e.target.closest('button'); if (b && S.ind.length > 1) { S.ind = S.ind.filter(x => x !== b.dataset.id); if (S.mapInd >= S.ind.length) S.mapInd = 0; syncInd(); schedule(); } });
  const years = () => {
    const v = id => parseInt($(id).value, 10), ok = y => Number.isInteger(y) && y >= Y_MIN && y <= Y_MAX;
    const from = v('yFrom'), to = v('yTo'); let err = '';
    if (!ok(from) || !ok(to)) err = `Yıllar ${Y_MIN} ile ${Y_MAX} arasında olmalı.`; else if (to - from < 7) err = 'Eğilim için aralık en az 8 yıl olmalı.';
    let A = [v('a0'), v('a1')], B = [v('b0'), v('b1')];
    if ($('cmp').checked && !err) { if (![...A, ...B].every(ok) || A[1] < A[0] || B[1] < B[0]) err = `A ve B dönemleri ${Y_MIN}–${Y_MAX} arasında ve başlangıç ≤ bitiş olmalı.`; else if (A[1] - A[0] < 4 || B[1] - B[0] < 4) err = 'A ve B dönemleri en az 5 yıl olmalı (anlamlılık testi için).'; }
    $('yErr').hidden = !err; $('yErr').textContent = err;
    if (err) return;
    S.from = from; S.to = to; S.cmp = $('cmp').checked; if (S.cmp) { S.A = A; S.B = B; } schedule();
  };
  ['yFrom', 'yTo', 'a0', 'a1', 'b0', 'b1'].forEach(i => num(i, years));
  $('cmp').addEventListener('change', () => { $('cmpRow').hidden = !$('cmp').checked; years(); });
  $('presets').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const p = PRESETS[+b.dataset.i]; $('yFrom').value = p[1]; $('yTo').value = p[2]; years(); });
  $('mevsim').addEventListener('change', () => { S.season = $('mevsim').value; syncInd(); schedule(); });
  $('y26').addEventListener('change', () => { S.y26 = $('y26').checked; schedule(); });
  $('btnPrint').addEventListener('click', () => window.print());
  $('btnCsv').addEventListener('click', downloadCsv);
  $('btnLink').addEventListener('click', async () => { const u = shareUrl(); try { await navigator.clipboard.writeText(u); $('outStatus').textContent = 'Bağlantı kopyalandı.'; } catch (e) { window.prompt('Bağlantıyı kopyalayın:', u); } });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (lastRun) drawAll(lastRun); selMap.invalidate(); }, 150); });
  addEventListener('beforeprint', () => { if (lastRun) drawAll(lastRun); });
}
const shareUrl = () => location.origin + location.pathname + '?' + E.encodeState(S);

// ---------- hesap ve çizim ----------
async function update(first) {
  const my = ++tok, list = currentList(), info = E.areaInfo(D.cells, list);
  const ai = $('areaInfo'); ai.classList.remove('err');
  let html = '';
  if (!S.area || (S.area.type === 'il' && !S.area.codes.length)) html = 'Henüz alan seçilmedi.';
  else if (!list.length) html = 'Seçimde Türkiye hücresi yok. Alanı Türkiye sınırları içine taşıyın.';
  else html = `${fmt(info.n, 0)} hücre, yaklaşık ${fmt(Math.round(info.km2 / 10) * 10, 0)} km².`;
  ai.innerHTML = esc(html) + (list.length && list.length < 5 ? `<span class="warn" style="display:block">Seçim yalnızca ${list.length} hücre içeriyor: sonuç tek tük hücreye dayanıyor.</span>` : '');
  selMap.show(S.area, list);
  history.replaceState(null, '', location.pathname + '?' + E.encodeState(S));
  const R = $('rapor');
  if (!list.length || !S.ind.length) { R.innerHTML = '<div class="empty">Sonuç için soldan ya da haritadan bir alan seçin.</div>'; lastRun = null; return; }
  R.setAttribute('aria-busy', 'true'); R.classList.add('busy');
  let items;
  try {
    items = await Promise.all(S.ind.map(async id => {
      const it = resolveIndicator(D.catalog, id, S.season), ix = await loadIndex(D, it.fam, it.code);
      const cur = S.y26 ? await loadCur(D, it.fam, it.code) : null;
      return { it, ix, cur };
    }));
  } catch (e) { console.error(e); R.innerHTML = '<p class="empty err">Gösterge dosyası yüklenemedi. Bağlantınızı kontrol edip yeniden deneyin.</p>'; R.setAttribute('aria-busy', 'false'); R.classList.remove('busy'); return; }
  if (my !== tok) return;
  const t0 = performance.now();
  const results = [];
  for (const { it, ix, cur } of items) { // her gösterge ayrı: ana iş parçacığı 50 ms'den uzun bloklanmaz
    results.push({ it, ix, r: E.analyze(ix, D.cells, list, { from: S.from, to: S.to, A: S.cmp ? S.A : null, B: S.cmp ? S.B : null, cur }), cur });
    await new Promise(r => setTimeout(r, 0)); if (my !== tok) return;
  }
  const ms = performance.now() - t0;
  lastRun = { results, list, info, my, ms };
  renderReport(lastRun);
  R.setAttribute('aria-busy', 'false'); R.classList.remove('busy');
  drawAll(lastRun);
  renderResMap(lastRun, my);
}

const decU = u => E.decOf(u);
function itemName(it) { return it.mevsim ? it.adMevsim : it.ad; }
function ledgerRows({ it, ix, r, cur }) {
  const u = it.unit ? ' ' + farkB(it.unit) : '', d = decU(it.unit), sd = E.slopeDec(it.unit), k = r.keys, t = r.trend, rows = [];
  const V = x => esc(birimli(fmt(x, d), it.unit)), row = (th, td) => rows.push(`<tr><th scope="row">${th}</th><td>${td}</td></tr>`);
  const etiket = p => `<span class="tag ${E.trendClass(p)}">${p < 0.05 ? 'anlamlı' : p < 0.10 ? 'zayıf kanıt' : 'anlamlı değil'}</span>`;
  if (t) row(`Eğilim, ${r.from}–${r.to}`, `<b>${sgn(t.perDecade, sd)}${esc(u)} / 10 yıl</b>${etiket(t.p)}<span class="sub">%90 aralığı ${sgn(t.loDecade, sd)} … ${sgn(t.hiDecade, sd)}; ${fmtP(t.p)}</span>`);
  else row(`Eğilim, ${r.from}–${r.to}`, 'Hesaplanamadı (en az 8 geçerli yıl gerekir).');
  if (r.cmp) {
    const c = r.cmp, tst = c.test;
    row('Dönem farkı (B − A)', `<b>${sgn(c.diff, sd)}${esc(u)}</b>${tst ? etiket(tst.p) : ''}<span class="sub">A ${c.A.range.join('–')}: ${V(c.A.mean)}; B ${c.B.range.join('–')}: ${V(c.B.mean)}; ${tst ? fmtP(tst.p) : 'test için yıl sayısı yetersiz'}</span>${c.overlap ? '<span class="notice">A ve B dönemleri çakışıyor; test bağımsız örnek varsayar.</span>' : ''}`);
  }
  if (k) {
    row('1991–2020 normali', V(k.normal));
    row(`Son yıl (${k.last.year})`, `${V(k.last.value)}<span class="sub">normalden ${sgn(k.last.anom, d)}${esc(u)}; ${k.last.of} yılın ${k.last.rank}. en yükseği</span>`);
    row('En yüksek ve en düşük yıl', `${k.max.year}: ${V(k.max.value)}; ${k.min.year}: ${V(k.min.value)}`);
    const cr = k.cellRange;
    if (cr.cmin && cr.cmin.c !== cr.cmax.c) row('Hücreler arası aralık', `${V(cr.cmin.v)} ile ${V(cr.cmax.v)}<span class="sub">${r.from}–${r.to} ortalaması</span>`);
  }
  if (r.cur && cur) row(`${cur.year}${cur.partial ? ' yıl içi' : ''}, kesin değil`, `${V(r.cur.value)}<span class="sub">${cur.through.slice(8, 10).replace(/^0/, '')}.${cur.through.slice(5, 7)}.${cur.year} gününe kadar; aynı dönemin normali ${V(r.cur.normal)}, fark ${sgn(r.cur.value - r.cur.normal, d)}${esc(u)}</span>`);
  return rows.join('');
}
function renderReport(run) {
  const { results, list, info } = run, areaText = E.describeArea(S.area, tabs);
  const paras = E.buildSummary({ areaText, cellInfo: info, items: results.map(({ it, r }) => ({ name: itemName(it), unit: it.unit, r, season: '' })) });
  const date = new Date().toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
  const names = results.map(x => itemName(x.it)).join(', ');
  let h = `<div class="printhead">İklimAnaliz, Özel analiz<b>${esc(areaText)}</b>${esc(date)}</div>`;
  h += `<h2 class="r-title">${esc(areaText)}: ${esc(names)}</h2><p class="r-sub">${S.from}–${S.to}${S.season !== 'yil' ? ', ' + esc(SEASONS.find(s => s.id === S.season).ad.toLowerCase()) : ', yıllık'}${S.cmp ? `; ${S.A.join('–')} (A) ile ${S.B.join('–')} (B) karşılaştırması` : ''}</p>`;
  if (info.n < 5) h += `<p class="warn">Seçim yalnızca ${info.n} hücre içeriyor: sonuç tek tük hücreye dayanıyor.</p>`;
  const yagisVar = results.some(x => x.it.fam === 'yagis');
  if (yagisVar) h += `<p class="warn">${esc(E.YAGIS_EGILIM)}</p>`;
  if (S.from < 1979 && results.some(x => x.it.fam === 'sicaklik' || x.it.fam === 'isi')) h += `<p class="warn">${esc(E.ISINMA_ESKI)}</p>`;
  h += `<div class="summary">${paras.map(p => `<p>${esc(p)}</p>`).join('')}</div>`;
  results.forEach((x, i) => {
    const { it, r } = x;
    h += `<section class="ind" aria-labelledby="h${i}"><h3 id="h${i}">${esc(itemName(it))}</h3><p class="def">${esc(it.tanim || it.label || '')}${it.unit ? ' Birim: ' + esc(it.unit) + '.' : ''}${it.not ? ' ' + esc(it.not) : ''}</p>`;
    if (it.fallback) h += `<p class="notice">Bu gösterge için mevsimli veri yok; yıllık değer kullanıldı.</p>`;
    h += `<div class="chart" id="ch${i}" role="group" aria-label="${esc(itemName(it))} grafiği; sol ve sağ ok tuşlarıyla yıllar arasında gezinin"></div><p class="readout" id="ro${i}"></p>${legendHTML(!!x.cur && !!r.cur)}<table class="ledger"><tbody>${ledgerRows(x)}</tbody></table></section>`;
  });
  h += `<section class="mapres" id="mapres" aria-labelledby="hmap"><h3 id="hmap">Alan içinde hücre başına değişim</h3><div class="row noprint" id="mapCtl"></div><canvas id="resmap" role="img" aria-label="Seçili alanda hücre başına eğilim veya dönem farkı haritası"></canvas><div class="leg" id="resleg"></div><p class="hint" id="mapCap"></p></section>`;
  h += `<section class="notes"><h2>Yöntem ve uyarılar</h2><ul>${E.CAVEATS.map(c => `<li>${esc(c)}</li>`).join('')}<li>${yagisVar ? E.YAGIS_DUZEY + ' ' : ''}Kaynak: ERA5-Land, <a href="https://doi.org/10.24381/cds.e2161bac">doi:10.24381/cds.e2161bac</a>.</li></ul></section>`;
  h += `<p class="printfoot">Rapor tarihi: ${esc(date)}. Bu rapor tarayıcıda, ${esc(location.origin)}/analiz/ aracıyla üretildi. Aynı seçim için bağlantı: ${esc(shareUrl())}</p>`;
  $('rapor').innerHTML = h;
  const ctl = $('mapCtl'), many = results.length > 1;
  ctl.innerHTML = (many ? `<div class="field"><label for="mapInd">Gösterge</label><select id="mapInd">${results.map((x, i) => `<option value="${i}"${i === S.mapInd ? ' selected' : ''}>${esc(itemName(x.it))}</option>`).join('')}</select></div>` : '') +
    `<div class="field"><span class="lab" id="mmLab">Gösterim</span><div class="seg" role="group" aria-labelledby="mmLab" style="min-width:240px"><button type="button" data-mm="egilim" aria-pressed="${S.mapMode === 'egilim'}">Eğilim</button><button type="button" data-mm="fark" aria-pressed="${S.mapMode === 'fark'}"${S.cmp ? '' : ' disabled title="Dönem karşılaştırmasını açın"'}>Dönem farkı</button></div></div>`;
  const mi = $('mapInd'); if (mi) mi.addEventListener('change', () => { S.mapInd = +mi.value; history.replaceState(null, '', location.pathname + '?' + E.encodeState(S)); renderResMap(lastRun, tok); });
  ctl.querySelectorAll('[data-mm]').forEach(b => b.addEventListener('click', () => { S.mapMode = b.dataset.mm; ctl.querySelectorAll('[data-mm]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); history.replaceState(null, '', location.pathname + '?' + E.encodeState(S)); renderResMap(lastRun, tok); }));
  if (!S.cmp && S.mapMode === 'fark') S.mapMode = 'egilim';
}
function drawAll(run) {
  run.results.forEach((x, i) => {
    const { it, r, cur } = x, host = $('ch' + i), ro = $('ro' + i); if (!host) return;
    const d = decU(it.unit);
    drawChart(host, ro, {
      uid: i, r, unit: it.unit, dec: d, name: itemName(it), A: S.cmp ? S.A : null, B: S.cmp ? S.B : null,
      cur: cur && r.cur && Number.isFinite(r.cur.value) ? { year: cur.year, value: r.cur.value, normal: r.cur.normal } : null,
      hint: 'Yıl değerleri için grafiğin üzerine gelin.',
      aria: `${itemName(it)}, ${S.from} ile ${S.to} arası yıllık alan ortalaması${r.trend ? `; eğilim on yılda ${sgn(r.trend.perDecade, E.slopeDec(it.unit))} ${it.unit}` : ''}.`,
    });
  });
}

// ---------- hücre haritası ----------
function trendsAsync(series, ncell, years) {
  return new Promise(res => {
    if (worker) { const id = ++wid; pending.set(id, res); worker.postMessage({ id, series, ncell, years }); }
    else setTimeout(() => res(E.cellTrendsRaw(series, ncell, years)), 0);
  });
}
async function renderResMap(run, my) {
  if (!run || !$('resmap')) return;
  const x = run.results[Math.min(S.mapInd, run.results.length - 1)], { it, ix } = x, list = run.list, cv = $('resmap'), cap = $('mapCap');
  let vals, sig = null, edgesVals, label;
  const fark = S.mapMode === 'fark' && S.cmp;
  cap.textContent = 'Hesaplanıyor…';
  if (fark) { vals = E.cellDiffs(ix, list, S.A, S.B); edgesVals = Array.from(vals); label = `${S.B.join('–')} ortalaması eksi ${S.A.join('–')} ortalaması, ${farkB(it.unit) || ''}.`; }
  else {
    const blk = E.cellSeriesBlock(ix, list, S.from, S.to), t = await trendsAsync(blk.data, list.length, blk.years);
    if (my !== tok || !$('resmap')) return;
    vals = t.slope; sig = new Uint8Array(list.length); list.forEach((c, k) => { sig[k] = t.p[k] >= 0.10 || t.p[k] !== t.p[k] ? 1 : 0; });
    edgesVals = Array.from(vals); label = `Eğilim, ${S.from}–${S.to}, ${farkB(it.unit) || ''} / 10 yıl.${sig.some(x => x) ? ' Soluk hücrelerde eğilim anlamlı değil.' : ''}`;
    const ns = sig.reduce((a, b) => a + b, 0); label += ` Anlamlı hücre payı %${fmt(100 * (1 - ns / list.length), 0)}.`;
  }
  const finite = edgesVals.filter(Number.isFinite);
  if (!finite.length) { cap.textContent = 'Bu seçim için hücre değeri hesaplanamadı.'; return; }
  const edges = divergingEdges(finite), pal = it.dir < 0 ? RAMPS.div.slice().reverse() : RAMPS.div.slice(), dec = decimalsFor(edges);
  drawResultMap(cv, { geo, cells: D.cells, list, vals, edges, pal, sig, area: S.area, tabs });
  $('resleg').innerHTML = pal.map((c, i) => `<span>${i < edges.length ? sgn(edges[i], dec) : ''}<i style="background:${c}"></i></span>`).join('');
  cap.textContent = label + (it.dir < 0 ? ' Kırmızı ısınma yönüdür.' : '');
}

// ---------- çıktı ----------
function downloadCsv() {
  if (!lastRun) { $('outStatus').textContent = 'Önce alan ve gösterge seçin.'; return; }
  const { results, info } = lastRun, yrs = [...new Set(results.flatMap(x => x.r.years))].sort((a, b) => a - b);
  const items = results.map(({ it, r }) => ({ code: it.code, fam: it.fam, name: itemName(it), unit: it.unit, season: '', r: { ...r, series: yrs.map(y => { const k = r.years.indexOf(y); return k < 0 ? NaN : r.series[k]; }) } }));
  const csv = E.buildCsv({ areaText: E.describeArea(S.area, tabs), cellInfo: info, url: shareUrl(), items, years: yrs, stamp: new Date().toISOString().slice(0, 10) });
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })); a.download = 'iklimanaliz-ozel-analiz.csv'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  $('outStatus').textContent = 'CSV indirildi.';
}
window.__analiz = { get state() { return S; }, get last() { return lastRun; }, update, setArea };
main();
