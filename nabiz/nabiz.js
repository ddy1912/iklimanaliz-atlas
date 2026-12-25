/* Türkiye’nin iklim nabzı: veri/nabiz/ altındaki CSV’lerden grafikleri çizer. Dış kütüphane yok. */
(function () {
  'use strict';
  var BASE = new URL('../veri/nabiz/', document.baseURI).href;
  var MON = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var MS = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  var MCUM = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366];   // artık yıl takvimi
  var DIV = ['#053061', '#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#fddbc7', '#f4a582', '#d6604d', '#b2182b', '#67001f'];
  var COL = { warm: '#b2182b', cold: '#2166ac', red: '#a7311d', ink: '#162e40', grey: '#9aa8b0' };
  var $ = function (id) { return document.getElementById(id); };
  var NS = 'http://www.w3.org/2000/svg';
  var D = null;            // yüklenen veri
  var state = { mode: 'daily', hm: 'day', cur1: -1, cur2: 0, hmY: 0, hmD: 0, years: {} };

  // ---------------------------------------------------------------- biçim
  function f(x, dp, sign) {
    if (x == null || !isFinite(x)) return '–';
    var s = Math.abs(x).toFixed(dp == null ? 2 : dp).replace('.', ',');
    var neg = x < 0 && +Math.abs(x).toFixed(dp == null ? 2 : dp) !== 0;
    return (neg ? '−' : (sign ? '+' : '')) + s;
  }
  function dayNum(y, m, d) { return Math.round(Date.UTC(y, m - 1, d) / 86400000); }
  var D0 = dayNum(1950, 1, 1);
  function isLeap(y) { return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; }
  function mdOf(m, d) { return MCUM[m - 1] + d - 1; }                       // 0..365, 29 Şubat = 59
  function mdParts(md) { var m = 0; while (MCUM[m + 1] <= md) m++; return [m, md - MCUM[m] + 1]; }
  function dateOf(i) { var t = new Date((D0 + i) * 86400000); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() }; }
  function lab(i, full) { var t = dateOf(i); return t.d + ' ' + MON[t.m - 1] + (full === false ? '' : ' ' + t.y); }
  function iso(i) { var t = dateOf(i); return t.y + '-' + String(t.m).padStart(2, '0') + '-' + String(t.d).padStart(2, '0'); }
  function ordinal(n) { return n + '.'; }
  function ctext(a) { return a.map(function (v) { return v == null || !isFinite(v) ? '' : (Math.round(v * 1000) / 1000); }).join(','); }

  // ---------------------------------------------------------------- yükleme
  function parseCsv(txt, out) {
    var lines = txt.split('\n');
    for (var k = 1; k < lines.length; k++) {
      var L = lines[k]; if (!L) continue;
      var p = L.split(',');
      var i = dayNum(+p[0].slice(0, 4), +p[0].slice(5, 7), +p[0].slice(8, 10)) - D0;
      for (var j = 0; j < 4; j++) out.v[j][i] = p[j + 1] === '' ? NaN : +p[j + 1];
      if (i > out.last) out.last = i;
    }
  }
  function load() {
    return fetch(BASE + 'nabiz_meta.json', { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('meta'); return r.json(); }).then(function (meta) {
      var v = encodeURIComponent(meta.generated_utc || '');
      var files = [meta.archive].concat((meta.years_rolling || []).map(function (y) { return 'nabiz_' + y + '.csv'; }));
      return Promise.all([fetch(BASE + 'nabiz_clim.json?v=1').then(function (r) { if (!r.ok) throw new Error('clim'); return r.json(); })]
        .concat(files.map(function (n) { return fetch(BASE + n + (n === meta.archive ? '' : '?v=' + v)).then(function (r) { if (!r.ok) throw new Error(n); return r.text(); }); })))
        .then(function (res) { return { meta: meta, clim: res[0], csv: res.slice(1) }; });
    });
  }
  function build(raw) {
    var maxDays = 366 * 80, out = { v: [0, 1, 2, 3].map(function () { return new Float64Array(maxDays).fill(NaN); }), last: -1 };
    raw.csv.forEach(function (t) { parseCsv(t, out); });
    var N = out.last + 1;
    var d = { N: N, tmean: out.v[0].subarray(0, N), tmin: out.v[1].subarray(0, N), tmax: out.v[2].subarray(0, N), tn20: out.v[3].subarray(0, N), meta: raw.meta, clim: raw.clim };
    d.year = new Int16Array(N); d.md = new Int16Array(N); d.ystart = {};
    for (var i = 0; i < N; i++) { var t = dateOf(i); d.year[i] = t.y; d.md[i] = mdOf(t.m, t.d); if (t.m === 1 && t.d === 1) d.ystart[t.y] = i; }
    d.y0 = d.year[0]; d.y1 = d.year[N - 1];
    d.last = N - 1;
    d.through = dateOf(d.last);
    d.complete = (d.through.m === 12 && d.through.d === 31) ? d.y1 : d.y1 - 1;   // son tam yıl
    var sm = d.clim.smooth.tmean;
    d.an = new Float64Array(N); for (i = 0; i < N; i++) d.an[i] = d.tmean[i] - sm[d.md[i]];
    d.m365 = runMean(d.an, 365); d.m30 = runMean(d.an, 30);
    d.annual = {};
    for (var y = d.y0; y <= d.y1; y++) { var a = d.ystart[y], b = (d.ystart[y + 1] != null ? d.ystart[y + 1] : N) - 1; d.annual[y] = { an: mean(d.an, a, b), t: mean(d.tmean, a, b), n: b - a + 1 }; }
    var base = 0; for (y = 1991; y <= 2020; y++) base += d.annual[y].t; base /= 30;       // yıllık anomali: yıl ortalaması − 1991–2020 yıllık ortalaması (atlasla aynı tanım)
    d.baseAnnual = base;
    for (y = d.y0; y <= d.y1; y++) if (y <= d.complete) d.annual[y].an = d.annual[y].t - base;
    return d;
  }
  function mean(a, i0, i1) { var s = 0, n = 0; for (var i = i0; i <= i1; i++) if (isFinite(a[i])) { s += a[i]; n++; } return n ? s / n : NaN; }
  function runMean(a, n) {
    var o = new Float64Array(a.length).fill(NaN), s = 0, c = 0;
    for (var i = 0; i < a.length; i++) {
      if (isFinite(a[i])) { s += a[i]; c++; }
      if (i >= n && isFinite(a[i - n])) { s -= a[i - n]; c--; }
      if (i >= n - 1 && c === n) o[i] = s / n;
    }
    return o;
  }
  // aynı takvim penceresi (yıl y, md0..md1) ortalaması
  function win(series, y, md0, md1) {
    var a = D.ystart[y]; if (a == null) return NaN; var b = (D.ystart[y + 1] != null ? D.ystart[y + 1] : D.N) - 1, s = 0, n = 0;
    for (var i = a; i <= b; i++) { var m = D.md[i]; if (m >= md0 && m <= md1 && isFinite(series[i])) { s += series[i]; n++; } }
    return n ? s / n : NaN;
  }
  function winSum(series, y, md0, md1) {
    var a = D.ystart[y], b = (D.ystart[y + 1] != null ? D.ystart[y + 1] : D.N) - 1, s = 0;
    for (var i = a; i <= b; i++) { var m = D.md[i]; if (m >= md0 && m <= md1 && isFinite(series[i])) s += series[i]; }
    return s;
  }
  function winNormal(series, md0, md1, sum) { var s = 0; for (var y = 1991; y <= 2020; y++) s += sum ? winSum(series, y, md0, md1) : win(series, y, md0, md1); return s / 30; }

  // ---------------------------------------------------------------- yardımcılar: çizim
  function el(n, at, par) { var e = document.createElementNS(NS, n); for (var k in at) e.setAttribute(k, at[k]); if (par) par.appendChild(e); return e; }
  function ticks(lo, hi, n) {
    var raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, st = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p, o = [];
    for (var v = Math.ceil(lo / st) * st; v <= hi + 1e-9; v += st) o.push(Math.round(v / st) * st);
    return o;
  }
  function download(name, text) {
    var a = document.createElement('a'), u = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 500);
  }
  function width(e) { return Math.max(280, Math.floor(e.clientWidth)); }
  function lerpCol(v, lim) {
    var t = Math.max(0, Math.min(1, (v + lim) / (2 * lim))) * (DIV.length - 1), i = Math.min(DIV.length - 2, Math.floor(t)), u = t - i;
    var a = DIV[i], b = DIV[i + 1], r = [];
    for (var k = 0; k < 3; k++) r.push(Math.round(parseInt(a.substr(1 + 2 * k, 2), 16) * (1 - u) + parseInt(b.substr(1 + 2 * k, 2), 16) * u));
    return r;
  }

  // ---------------------------------------------------------------- başlık ve anahtar sayılar
  function headline() {
    var t = D.through, md1 = mdOf(t.m, t.d), y = t.y;
    var ytd = win(D.tmean, y, 0, md1), nrm = winNormal(D.tmean, 0, md1), an = ytd - nrm;
    var all = [];
    for (var yy = D.y0; yy <= y; yy++) { var w = win(D.tmean, yy, 0, md1); if (isFinite(w)) all.push([yy, w]); }
    all.sort(function (a, b) { return b[1] - a[1]; });
    var rank = 1 + all.findIndex(function (r) { return r[0] === y; }), n = all.length;
    if (y > D.complete) D.annual[y].an = an;      // bitmemiş yıl: aynı pencereye göre anomali
    D.head = { ytd: ytd, nrm: nrm, an: an, rank: rank, n: n, md1: md1, y: y };
    if (md1 < 30 && D.complete === y - 1) return yeniYil(t, an);   // ocak: birkaç günlük ortalama yıl gibi sunulmaz
    // |fark| < 0,25 °C: yıllar arası oynaklığın (~0,6–0,7 °C) çok altında; "sıcak/soğuk" demek abartı olur
    if (y === D.complete) $('baslik').textContent = Math.abs(an) < 0.25   // 31 Aralık verisi geldi: yıl tamam
      ? y + ' normale çok yakın geçti (' + f(an, 2, true) + ' °C)'
      : y + ' normalden ' + f(Math.abs(an), 2) + ' °C ' + (an >= 0 ? 'sıcak' : 'soğuk') + ' geçti';
    else $('baslik').textContent = Math.abs(an) < 0.25
      ? y + ' şimdiye kadar normale çok yakın (' + f(an, 2, true) + ' °C)'
      : y + ' şimdiye kadar normalden ' + f(Math.abs(an), 2) + ' °C ' + (an >= 0 ? 'sıcak' : 'soğuk');
    var win0 = '1 Ocak – ' + t.d + ' ' + MON[t.m - 1] + ' ' + y;
    var rk = rank === 1 ? '<b>en sıcağı</b>' : rank === n ? '<b>en soğuğu</b>' : '<b>' + rank + '. en sıcağı</b>';
    $('altBaslik').innerHTML = win0 + ' ortalaması ' + f(ytd, 2) + ' °C; aynı dönemin 1991–2020 normali ' + f(nrm, 2) + ' °C. ' + n + ' yılın ' + rk + '.';
    guncelle(y, an);
  }
  // Yılın ilk 30 gününde başlık biten yılı anlatır, yeni yılın günleri ikinci cümlededir.
  function yeniYil(t, an) {
    var g = D.complete, a = D.annual[g].an, n = 0, sira = 1;
    for (var yy = D.y0; yy <= g; yy++) { n++; if (D.annual[yy].t > D.annual[g].t) sira++; }
    $('baslik').textContent = Math.abs(a) < 0.25 ? g + ' normale çok yakın geçti (' + f(a, 2, true) + ' °C)' : g + ' normalden ' + f(Math.abs(a), 2) + ' °C ' + (a >= 0 ? 'sıcak' : 'soğuk') + ' geçti';
    $('altBaslik').innerHTML = 'Yıl ortalaması ' + f(D.annual[g].t, 2) + ' °C; 1991–2020 normali ' + f(D.baseAnnual, 2) + ' °C. ' + n + ' yılın <b>' + (sira === 1 ? 'en sıcağı' : sira === n ? 'en soğuğu' : sira + '. en sıcağı') + '</b>. '
      + (t.d === 1 ? 'Yeni yılın ilk günü' : t.y + ' yılının ilk ' + t.d + ' günü') + ' normalden ' + f(Math.abs(an), 2) + ' °C ' + (an >= 0 ? 'sıcak' : 'soğuk') + '.';
    guncelle(g, a);
  }
  function guncelle(y, an) {
    var gen = new Date(Date.parse(D.meta.generated_utc || '') + 3 * 3600e3);
    var gtxt = isFinite(gen) ? gen.getUTCDate() + ' ' + MON[gen.getUTCMonth()] + ' ' + gen.getUTCFullYear() : '';
    $('guncel').textContent = 'Her gece güncellenir, veri birkaç gün geriden gelir. Son güncelleme: ' + gtxt + '.';
    document.title = 'Türkiye’nin iklim nabzı: ' + y + ' ' + f(an, 2, true) + ' °C · İklimAnaliz';
  }
  function keys() {
    var t = D.through, L = D.last, y = t.y, md1 = D.head.md1, cells = [];
    // 1) son gün
    var dayAn = D.an[L], same = [];
    for (var i = 0; i < L; i++) if (D.md[i] === D.md[L] && isFinite(D.tmean[i])) same.push(D.tmean[i]);
    var hotter = same.filter(function (v) { return v > D.tmean[L]; }).length, colder = same.filter(function (v) { return v < D.tmean[L]; }).length, tot = same.length + 1;
    var note = hotter === 0 ? '<b>Rekor:</b> ' + y0() + '’den beri en sıcak ' + t.d + ' ' + MON[t.m - 1] : colder === 0 ? '<b>Rekor:</b> ' + y0() + '’den beri en soğuk ' + t.d + ' ' + MON[t.m - 1] : tot + ' yılın <b>' + (hotter + 1) + '. en sıcak</b> ' + t.d + ' ' + MON[t.m - 1] + ' günü.';
    function y0() { return D.y0; }
    cells.push([t.d + ' ' + MON[t.m - 1] + ', normalden sapma', f(dayAn, 2, true), '°C', 'Ortalama ' + f(D.tmean[L], 1) + ' °C. ' + note]);
    // 2) ay başından beri
    var mdm = mdOf(t.m, 1), mtd = win(D.tmean, y, mdm, md1), mn = winNormal(D.tmean, mdm, md1);
    cells.push([MON[t.m - 1] + ' ayı, normalden sapma', f(mtd - mn, 2, true), '°C', 'Ortalama ' + f(mtd, 1) + ' °C; normal ' + f(mn, 1) + ' °C.']);
    // 3) 365 gün
    cells.push(['Son 365 gün, normalden sapma', f(D.m365[L], 2, true), '°C', 'Kayıttaki en yüksek değer ' + f(maxOf(D.m365), 2, true) + ' °C.']);
    // 4) tropikal gece
    var tn = winSum(D.tn20, y, 0, md1) / 100, tnn = winNormal(D.tn20, 0, md1, true) / 100;
    cells.push(['Bu yılki tropikal gece sayısı', f(tn, 1), 'gece', 'Aynı dönemin normali ' + f(tnn, 1) + ' gece.']);
    $('anahtar').innerHTML = cells.map(function (c) { return '<div><dt>' + c[0] + '</dt><dd>' + c[1] + '<span class="u">' + c[2] + '</span><small>' + c[3] + '</small></dd></div>'; }).join('');
    function maxOf(a) { var m = -1e9; for (var i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; return m; }
  }

  // ---------------------------------------------------------------- 1) şu an
  function cubuk(y) { return D.annual[y].n < 30 ? NaN : D.annual[y].an; }   // 30 günden kısa yılın çubuğu çizilmez
  function chart1() {
    var host = $('c1'), W = width(host), H = W < 520 ? 300 : 390, m = { l: 42, r: 10, t: 10, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    host.innerHTML = ''; var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img', 'aria-hidden': 'true' }, host);
    var N = D.N, X, Y, lo, hi, ts;
    if (state.mode === 'daily') {
      lo = -10; hi = 8; for (var i = 0; i < N; i++) { if (D.an[i] < lo) lo = D.an[i]; if (D.an[i] > hi) hi = D.an[i]; }
      lo = Math.floor(lo - .5); hi = Math.ceil(hi + .5);
      X = function (i) { return m.l + (i + .5) / N * iw; };
    } else {
      lo = -2.5; hi = 2.5; var ny = D.y1 - D.y0 + 1;
      for (var y = D.y0; y <= D.y1; y++) { var a = cubuk(y); if (a < lo) lo = a; if (a > hi) hi = a; }
      lo = Math.floor(lo * 2) / 2 - .25; hi = Math.ceil(hi * 2) / 2 + .25;
      X = function (yr) { return m.l + (yr - D.y0 + .5) / ny * iw; };
    }
    Y = function (v) { return m.t + (hi - v) / (hi - lo) * ih; };
    ticks(lo, hi, 6).forEach(function (v) { el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), 'class': v === 0 ? 'zero' : 'grid' }, svg); var t = el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'class': 'ylab' }, svg); t.textContent = f(v, v % 1 ? 1 : 0, v > 0); });
    if (state.mode === 'daily') {
      for (var yr = W < 520 ? 1970 : 1960; yr <= D.y1; yr += W < 520 ? 20 : 10) { var x = X(D.ystart[yr]); el('line', { x1: x, x2: x, y1: m.t + ih, y2: m.t + ih + 4, 'class': 'axis' }, svg); var tx = el('text', { x: x, y: H - 6, 'text-anchor': 'middle' }, svg); tx.textContent = yr; }
      var x0 = X(0); el('text', { x: x0, y: H - 6, 'text-anchor': 'start' }, svg).textContent = '1950';
      // günlük: piksel sütunu başına en düşük ve en yüksek
      var cols = Math.floor(iw), up = [], dn = [];
      for (var c = 0; c < cols; c++) {
        var i0 = Math.floor(c / cols * N), i1 = Math.max(i0, Math.floor((c + 1) / cols * N) - 1), mn = 1e9, mx = -1e9;
        for (var j = i0; j <= i1; j++) { var v = D.an[j]; if (isFinite(v)) { if (v < mn) mn = v; if (v > mx) mx = v; } }
        if (mx > -1e9) { var xx = m.l + c + .5; up.push(xx.toFixed(1) + ',' + Y(mx).toFixed(1)); dn.push(xx.toFixed(1) + ',' + Y(mn).toFixed(1)); }
      }
      el('path', { d: 'M' + up.join('L') + 'L' + dn.reverse().join('L') + 'Z', fill: '#c3ccd1', stroke: '#c3ccd1', 'stroke-width': .6 }, svg);
      var p = [], s = Math.max(1, Math.round(N / (iw * 1.5)));
      for (i = 364; i < N; i += s) if (isFinite(D.m365[i])) p.push(X(i).toFixed(1) + ',' + Y(D.m365[i]).toFixed(1));
      if (isFinite(D.m365[N - 1]) && (N - 1 - 364) % s) p.push(X(N - 1).toFixed(1) + ',' + Y(D.m365[N - 1]).toFixed(1));
      el('path', { d: 'M' + p.join('L'), fill: 'none', stroke: COL.ink, 'stroke-width': 2.4, 'stroke-linejoin': 'round' }, svg);
    } else {
      var bw = Math.max(2, iw / ny - (iw / ny > 6 ? 1.5 : .6));
      for (y = D.y0; y <= D.y1; y++) {
        var v2 = cubuk(y); if (!isFinite(v2)) continue;
        var part = y > D.complete, x2 = X(y) - bw / 2;
        el('rect', { x: x2, width: bw, y: v2 >= 0 ? Y(v2) : Y(0), height: Math.max(.5, Math.abs(Y(v2) - Y(0))), fill: v2 >= 0 ? COL.warm : COL.cold, 'fill-opacity': part ? .45 : 1 }, svg);
      }
      for (yr = 1950; yr <= D.y1; yr += 10) { var xt = X(yr); el('line', { x1: xt, x2: xt, y1: m.t + ih, y2: m.t + ih + 4, 'class': 'axis' }, svg); el('text', { x: xt, y: H - 6, 'text-anchor': 'middle' }, svg).textContent = yr; }
    }
    var cur = el('line', { 'class': 'cur', y1: m.t, y2: m.t + ih, visibility: 'hidden' }, svg), dot = el('circle', { r: 4, fill: COL.ink, stroke: '#fff', 'stroke-width': 1.5, visibility: 'hidden' }, svg);
    host._g = { m: m, iw: iw, X: X, Y: Y, cur: cur, dot: dot, N: N, W: W };
    $('k1').innerHTML = state.mode === 'daily'
      ? '<span class="k"><i class="band" style="background:#c3ccd1"></i>Günlük anomali</span><span class="k"><i style="border-color:' + COL.ink + ';border-top-width:3px"></i>Son 365 günün ortalaması</span><span class="k">Sıfır: 1991–2020 normali</span>'
      : '<span class="k"><i class="band" style="background:' + COL.warm + '"></i>Normalin üstünde</span><span class="k"><i class="band" style="background:' + COL.cold + '"></i>Normalin altında</span><span class="k"><i class="band" style="background:' + COL.warm + ';opacity:.45"></i>' + D.y1 + ': şimdiye kadar</span>';
    if (state.cur1 >= 0) show1(state.cur1, true);
  }
  function show1(k, silent) {
    var host = $('c1'), g = host._g; if (!g) return;
    var ro = $('ro1'), txt;
    if (state.mode === 'daily') {
      k = Math.max(0, Math.min(D.last, k)); state.cur1 = k;
      var x = g.X(k); g.cur.setAttribute('x1', x); g.cur.setAttribute('x2', x); g.cur.setAttribute('visibility', 'visible');
      if (isFinite(D.an[k])) { g.dot.setAttribute('cx', x); g.dot.setAttribute('cy', g.Y(D.an[k])); g.dot.setAttribute('visibility', 'visible'); } else g.dot.setAttribute('visibility', 'hidden');
      txt = '<b>' + lab(k) + '</b>: ' + (isFinite(D.an[k]) ? 'anomali ' + f(D.an[k], 2, true) + ' °C, ortalama ' + f(D.tmean[k], 1) + ' °C' : 'veri yok') + (isFinite(D.m365[k]) ? '; son 365 gün ' + f(D.m365[k], 2, true) + ' °C' : '');
    } else {
      k = Math.max(D.y0, Math.min(D.y1, k)); state.cur1 = k;
      var xa = g.X(k); g.cur.setAttribute('x1', xa); g.cur.setAttribute('x2', xa); g.cur.setAttribute('visibility', 'visible'); g.dot.setAttribute('visibility', 'hidden');
      var a = D.annual[k]; txt = '<b>' + k + (k > D.complete ? ' (şimdiye kadar)' : '') + '</b>: anomali ' + f(a.an, 2, true) + ' °C, ortalama ' + f(a.t, 2) + ' °C';
    }
    ro.innerHTML = txt; ro.removeAttribute('aria-hidden'); if (!silent) ro.setAttribute('role', 'status');
  }
  function pointerIdx(host, ev) {
    var g = host._g, r = host.getBoundingClientRect(), x = (ev.clientX - r.left) * (g.W / r.width) - g.m.l;
    return x / g.iw;
  }

  // ---------------------------------------------------------------- 2) yıl bağlamında
  var ERA = [['1950-1979', '#92c5de', '1950–1979'], ['1980-1999', '#c7c9c2', '1980–1999'], ['2000-2022', '#f4a582', '2000–2022']];
  var ERACIZ = ['1950-1979', '2000-2022'];      // grafikte iki dönem; üçü de CSV'de
  var YILRENK = ['#a7311d', '#2166ac', '#00896b', '#b57f10'];   // son yıldan geriye
  function yilRenk(y) { return YILRENK[D.y1 - y] || '#7e93a0'; }
  function slotMd(s) { return s < 59 ? s : s + 1; }
  function idxOf(y, md) { if (D.ystart[y] == null) return -1; if (!isLeap(y) && md === 59) return -1; var d0 = (isLeap(y) || md < 59) ? md : md - 1, i = D.ystart[y] + d0; return i <= D.last ? i : -1; }
  function yearCurve(y) { var o = []; for (var s = 0; s < 365; s++) { var i = idxOf(y, slotMd(s)); o.push(i < 0 ? NaN : D.m30[i]); } return o; }
  function curYears() { var cy = D.y1; return [cy - 3, cy - 2, cy - 1, cy].filter(function (y) { return y >= D.y0; }); }
  function chart2() {
    var host = $('c2'), W = width(host), H = W < 520 ? 320 : 400, m = { l: 42, r: 40, t: 10, b: 26 }, iw = W - m.l - m.r, ih = H - m.t - m.b;
    host.innerHTML = ''; var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, 'aria-hidden': 'true' }, host);
    var env = D.clim.envelopes_30d_tmean_anomaly, yrs = curYears(), curves = {}, lo = 1e9, hi = -1e9;
    yrs.forEach(function (y) { curves[y] = yearCurve(y); });
    ERACIZ.map(function (k) { return [k]; }).forEach(function (e) { env[e[0]].p05.forEach(function (v) { if (v != null && v < lo) lo = v; }); env[e[0]].p95.forEach(function (v) { if (v != null && v > hi) hi = v; }); });
    yrs.forEach(function (y) { curves[y].forEach(function (v) { if (isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } }); });
    lo = Math.floor(lo - .3); hi = Math.ceil(hi + .3);
    var X = function (s) { return m.l + (s + .5) / 365 * iw; }, Y = function (v) { return m.t + (hi - v) / (hi - lo) * ih; };
    ticks(lo, hi, 6).forEach(function (v) { el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), 'class': v === 0 ? 'zero' : 'grid' }, svg); el('text', { x: m.l - 6, y: Y(v) + 4, 'text-anchor': 'end', 'class': 'ylab' }, svg).textContent = f(v, v % 1 ? 1 : 0, v > 0); });
    for (var mo = 0; mo < 12; mo++) { var s0 = MCUM[mo] - (mo > 1 ? 1 : 0), x = X(s0); el('line', { x1: x, x2: x, y1: m.t + ih, y2: m.t + ih + 4, 'class': 'axis' }, svg); if (W >= 520 || mo % 2 === 0) el('text', { x: X(s0 + 15), y: H - 6, 'text-anchor': 'middle' }, svg).textContent = MS[mo]; }
    var kenar = function (d, k) { var o = []; for (var s = 0; s < 365; s++) if (d[k][s] != null) o.push(X(s).toFixed(1) + ',' + Y(d[k][s]).toFixed(1)); return o; };
    var yeni = env[ERACIZ[1]], eski = env[ERACIZ[0]];
    el('path', { d: 'M' + kenar(yeni, 'p95').join('L') + 'L' + kenar(yeni, 'p05').reverse().join('L') + 'Z', fill: '#e3e8e9' }, svg);
    ['p95', 'p05'].forEach(function (k) { el('path', { d: 'M' + kenar(eski, k).join('L'), fill: 'none', stroke: '#7e8f99', 'stroke-width': 1.2, 'stroke-dasharray': '4 3' }, svg); });
    el('line', { x1: m.l, x2: W - m.r, y1: Y(0), y2: Y(0), 'class': 'zero' }, svg);
    var uc = [];
    yrs.forEach(function (y) {
      if (state.years[y] === false) return;
      var p = [], son = -1; curves[y].forEach(function (v, s) { if (isFinite(v)) { p.push(X(s).toFixed(1) + ',' + Y(v).toFixed(1)); son = s; } });
      if (son < 0) return;
      el('path', { d: 'M' + p.join('L'), fill: 'none', stroke: yilRenk(y), 'stroke-width': y === D.y1 ? 3.2 : 1.8, 'stroke-linejoin': 'round' }, svg);
      uc.push({ y: y, py: Y(curves[y][son]), px: X(son) });
    });
    // çizgi ucunda yıl adı; üst üste binmesin
    uc.sort(function (a, b) { return a.py - b.py; }); uc.forEach(function (u, i) { u.ty = i ? Math.max(u.py, uc[i - 1].ty + 14) : u.py; });
    var tas = uc.length ? uc[uc.length - 1].ty - (m.t + ih) : 0; if (tas > 0) uc.forEach(function (u) { u.ty -= tas; });
    uc.forEach(function (u) { if (u.px > W - m.r - 8) el('path', { d: 'M' + (u.px + 2) + ',' + u.py + 'L' + (W - m.r + 7) + ',' + u.ty, stroke: yilRenk(u.y), 'stroke-width': 1.2, fill: 'none' }, svg); var ic = u.px <= W - m.r - 8, t = el('text', { x: ic ? u.px + 6 : W - m.r + 10, y: u.ty + (ic ? 16 : 4), 'class': 'uc' }, svg); t.textContent = u.y; t.style.fill = COL.ink; t.style.fontWeight = u.y === D.y1 ? 700 : 500; });
    var cur = el('line', { 'class': 'cur', y1: m.t, y2: m.t + ih, visibility: 'hidden' }, svg);
    host._g = { m: m, iw: iw, X: X, Y: Y, cur: cur, W: W, curves: curves, yrs: yrs, env: env };
    $('k2').innerHTML = '<span class="k"><i class="band" style="background:#e3e8e9;box-shadow:inset 0 0 0 1px #c3ccd1"></i>2000–2022 aralığı</span><span class="k"><i style="border-top:1.5px dashed #7e8f99"></i>1950–1979 aralığı</span>' +
      yrs.map(function (y) { return '<button type="button" class="k" data-y="' + y + '" aria-pressed="' + (state.years[y] !== false) + '"><i style="border-color:' + yilRenk(y) + ';border-top-width:' + (y === D.y1 ? 4 : 2) + 'px"></i>' + y + '</button>'; }).join('');
    show2(state.cur2, true);
  }
  function show2(s, silent) {
    var g = $('c2')._g; if (!g) return; s = Math.max(0, Math.min(364, s)); state.cur2 = s;
    var x = g.X(s); g.cur.setAttribute('x1', x); g.cur.setAttribute('x2', x); g.cur.setAttribute('visibility', 'visible');
    var md = mdParts(slotMd(s)), parts = g.yrs.map(function (y) { var v = g.curves[y][s]; return y + ': ' + (isFinite(v) ? f(v, 2, true) : '–'); });
    var e = g.env['2000-2022'];
    $('ro2').innerHTML = '<b>' + md[1] + ' ' + MON[md[0]] + '</b> ile biten 30 gün (°C). ' + parts.join('; ') + (e.p05[s] != null ? '. 2000–2022 aralığı ' + f(e.p05[s], 1, true) + ' ile ' + f(e.p95[s], 1, true) : '');
    $('ro2').removeAttribute('aria-hidden'); if (!silent) $('ro2').setAttribute('role', 'status');
  }

  // ---------------------------------------------------------------- 3) uzun bakış
  function hmSeries() { return state.hm === 'day' ? D.an : D.m30; }
  function hmLim() { return state.hm === 'day' ? 8 : 4; }
  function heat() {
    var host = $('hm'), W = width(host), ny = D.y1 - D.y0 + 1, rh = W < 520 ? 6 : W < 900 ? 6 : 7, m = { l: 36, t: 18 }, iw = W - m.l, ih = ny * rh;
    host.style.height = (ih + m.t + 22) + 'px'; host.innerHTML = '';
    var off = document.createElement('canvas'); off.width = 366; off.height = ny; var cx = off.getContext('2d'), im = cx.createImageData(366, ny), ser = hmSeries(), lim = hmLim();
    for (var y = D.y0; y <= D.y1; y++) {
      var a = D.ystart[y], b = (D.ystart[y + 1] != null ? D.ystart[y + 1] : D.N) - 1;
      for (var i = a; i <= b; i++) {
        var p = ((y - D.y0) * 366 + D.md[i]) * 4, v = ser[i];
        if (isFinite(v)) { var c = lerpCol(v, lim); im.data[p] = c[0]; im.data[p + 1] = c[1]; im.data[p + 2] = c[2]; im.data[p + 3] = 255; } else { im.data[p] = 252; im.data[p + 1] = 252; im.data[p + 2] = 250; im.data[p + 3] = 255; }
      }
    }
    cx.putImageData(im, 0, 0);
    var dpr = window.devicePixelRatio || 1, cv = document.createElement('canvas'); cv.width = Math.round(iw * dpr); cv.height = Math.round(ih * dpr);
    cv.style.cssText = 'left:' + m.l + 'px;top:' + m.t + 'px;width:' + iw + 'px;height:' + ih + 'px'; host.appendChild(cv);
    var c2 = cv.getContext('2d'); c2.imageSmoothingEnabled = iw / 366 * dpr < 1.2; c2.drawImage(off, 0, 0, cv.width, cv.height);
    var svg = el('svg', { width: W, height: ih + m.t + 22, 'aria-hidden': 'true' }, host);
    for (y = 1950; y <= D.y1; y += 10) { el('text', { x: m.l - 6, y: m.t + (y - D.y0 + .5) * rh + 4, 'text-anchor': 'end' }, svg).textContent = y; }
    for (var mo = 0; mo < 12; mo += (W < 520 ? 2 : 1)) { var xx = m.l + (MCUM[mo] + (MCUM[mo + 1] - MCUM[mo]) / 2) / 366 * iw; el('text', { x: xx, y: m.t - 5, 'text-anchor': 'middle' }, svg).textContent = MS[mo]; }
    var box = el('rect', { fill: 'none', stroke: COL.ink, 'stroke-width': 1.5, visibility: 'hidden' }, svg);
    host._g = { m: m, iw: iw, rh: rh, ny: ny, box: box, W: W };
    var s = ''; for (var k = 0; k < 40; k++) s += lerpCol(-lim + 2 * lim * k / 39, lim).join(',') + ';';
    var cols = s.split(';').filter(Boolean).map(function (x) { return 'rgb(' + x + ')'; });
    $('ramp').innerHTML = '<span>Normalden sapma (°C)</span><div><div class="bar" style="background:linear-gradient(90deg,' + cols.join(',') + ')"></div><div class="tk"><span>' + f(-lim, 0) + '</span><span>' + f(-lim / 2, 0) + '</span><span>0</span><span>' + f(lim / 2, 0, true) + '</span><span>' + f(lim, 0, true) + '</span></div></div><span>Boş: gün ya da veri yok</span>';
    showHm(state.hmY, state.hmD, true);
  }
  function showHm(y, md, silent) {
    var g = $('hm')._g; if (!g) return; y = Math.max(D.y0, Math.min(D.y1, y)); md = Math.max(0, Math.min(365, md)); state.hmY = y; state.hmD = md;
    var i = idxOf(y, md), cw = g.iw / 366;
    g.box.setAttribute('x', g.m.l + md * cw - 1); g.box.setAttribute('y', g.m.t + (y - D.y0) * g.rh - 1); g.box.setAttribute('width', Math.max(cw, 3) + 2); g.box.setAttribute('height', g.rh + 2); g.box.setAttribute('visibility', 'visible');
    var p = mdParts(md), v = i < 0 ? NaN : hmSeries()[i];
    $('ro3').innerHTML = '<b>' + p[1] + ' ' + MON[p[0]] + ' ' + y + '</b>' + (i < 0 ? ': bu yılda böyle bir gün yok' : isFinite(v) ? ': ' + (state.hm === 'day' ? 'anomali ' : '30 günlük anomali ') + f(v, 2, true) + ' °C, günlük ortalama ' + f(D.tmean[i], 1) + ' °C' : ': veri yok');
    $('ro3').removeAttribute('aria-hidden'); if (!silent) $('ro3').setAttribute('role', 'status');
  }

  // ---------------------------------------------------------------- sıralama ve tablolar
  function ranking() {
    var ys = []; for (var y = D.y0; y <= D.complete; y++) ys.push(y);
    ys.sort(function (a, b) { return D.annual[b].an - D.annual[a].an; }); D.rankYears = ys;
    var top = ys.slice(0, 10), mx = D.annual[top[0]].an;
    $('rk').innerHTML = '<caption>1991–2020 normaline göre yıllık anomali, ' + D.y0 + '–' + D.complete + '</caption><thead><tr><th scope="col">Sıra</th><th scope="col">Yıl</th><th scope="col">Anomali</th><th scope="col">Ort. (°C)</th><th scope="col"><span class="sr">Çubuk</span></th></tr></thead><tbody>' +
      top.map(function (y, i) { return '<tr><td>' + (i + 1) + '</td><td>' + y + '</td><td>' + f(D.annual[y].an, 2, true) + ' °C</td><td>' + f(D.annual[y].t, 2) + '</td><td class="b"><span class="bar" style="width:' + (D.annual[y].an / mx * 100).toFixed(1) + '%"></span></td></tr>'; }).join('') + '</tbody>';
    $('rkNot').textContent = 'Yalnızca tamamlanmış yıllar. ' + D.y0 + ' ortalamasında 1 Ocak günü eksiktir.';
  }
  function tableHtml(head, rows) { return '<table><thead><tr>' + head.map(function (h) { return '<th scope="col">' + h + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return i ? '<td>' + c + '</td>' : '<th scope="row" style="position:static;background:none;font-weight:500;font-size:14px">' + c + '</th>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>'; }
  function tbl1() {
    var rows = [], y; for (y = D.y1; y >= D.y0; y--) rows.push([y + (y > D.complete ? ' (şimdiye kadar)' : ''), f(D.annual[y].an, 2, true), f(D.annual[y].t, 2)]);
    var rec = []; for (var i = D.last; i > D.last - 14; i--) rec.push([lab(i), f(D.an[i], 2, true), f(D.tmean[i], 1)]);
    $('d1').querySelector('.tscroll').innerHTML = '<p style="padding:6px 12px;margin:0;font-size:13px;color:#4a5f6d">Son 14 gün</p>' + tableHtml(['Gün', 'Anomali (°C)', 'Ortalama (°C)'], rec) + '<p style="padding:10px 12px 6px;margin:0;font-size:13px;color:#4a5f6d">Yıllık</p>' + tableHtml(['Yıl', 'Anomali (°C)', 'Ortalama (°C)'], rows);
  }
  function tbl2() {
    var yrs = curYears(), env = D.clim.envelopes_30d_tmean_anomaly['2000-2022'], rows = [];
    for (var mo = 0; mo < 12; mo++) { var last = MCUM[mo + 1] - 1 - (mo >= 1 ? 1 : 0), s = Math.min(364, last); rows.push([MON[mo] + ' sonu'].concat(yrs.map(function (y) { var i = idxOf(y, slotMd(s)); return i < 0 || !isFinite(D.m30[i]) ? '–' : f(D.m30[i], 2, true); }), [env.p05[s] != null ? f(env.p05[s], 1, true) + ' / ' + f(env.p95[s], 1, true) : '–'])); }
    $('d2').querySelector('.tscroll').innerHTML = tableHtml(['Ay (30 günlük anomali, °C)'].concat(yrs, ['2000–2022 %5 / %95']), rows);
  }
  function tbl3() {
    var rows = []; for (var y = D.y1; y >= D.y0; y--) { var r = [y]; for (var mo = 0; mo < 12; mo++) { var a = D.ystart[y] + (isLeap(y) ? MCUM[mo] : MCUM[mo] - (mo > 1 ? 1 : 0)), b = (isLeap(y) ? MCUM[mo + 1] : MCUM[mo + 1] - (mo > 0 ? 1 : 0)) + D.ystart[y] - 1; if (a > D.last) { r.push('–'); continue; } r.push(f(mean(D.an, a, Math.min(b, D.last)), 1, true)); } rows.push(r); }
    $('d3').querySelector('.tscroll').innerHTML = tableHtml(['Yıl'].concat(MS), rows);
  }

  // ---------------------------------------------------------------- CSV
  function csv1() {
    if (state.mode === 'annual') { var o = 'yil,anomali_C,ortalama_C,tam_yil\n'; for (var y = D.y0; y <= D.y1; y++) o += y + ',' + ctext([D.annual[y].an, D.annual[y].t]) + ',' + (y <= D.complete ? 1 : 0) + '\n'; return ['nabiz-yillik-anomali.csv', o]; }
    var s = 'tarih,anomali_C,ortalama_C,son365gun_anomali_C\n'; for (var i = 0; i < D.N; i++) s += iso(i) + ',' + ctext([D.an[i], D.tmean[i], D.m365[i]]) + '\n'; return ['nabiz-gunluk-anomali.csv', s];
  }
  function csv2() {
    var env = D.clim.envelopes_30d_tmean_anomaly, yrs = curYears(), cv = yrs.map(yearCurve), s = 'gun,' + ERA.map(function (e) { return 'p05_' + e[0] + ',p95_' + e[0]; }).join(',') + ',' + yrs.map(function (y) { return 'anomali30_' + y; }).join(',') + '\n';
    for (var k = 0; k < 365; k++) { var p = mdParts(slotMd(k)); s += String(p[1]).padStart(2, '0') + '-' + String(p[0] + 1).padStart(2, '0') + ',' + ERA.map(function (e) { return ctext([env[e[0]].p05[k], env[e[0]].p95[k]]); }).join(',') + ',' + ctext(cv.map(function (c) { return c[k]; })) + '\n'; }
    return ['nabiz-yil-baglami.csv', s];
  }
  function csv3() { var s = 'tarih,' + (state.hm === 'day' ? 'anomali_C' : 'anomali30_C') + '\n', ser = hmSeries(); for (var i = 0; i < D.N; i++) s += iso(i) + ',' + ctext([ser[i]]) + '\n'; return ['nabiz-isi-haritasi-' + state.hm + '.csv', s]; }
  function csv4() { var s = 'yil,anomali_C,ortalama_C,tam_yil,sira\n'; for (var y = D.y0; y <= D.y1; y++) s += y + ',' + ctext([D.annual[y].an, D.annual[y].t]) + ',' + (y <= D.complete ? 1 : 0) + ',' + (y <= D.complete ? D.rankYears.indexOf(y) + 1 : '') + '\n'; return ['nabiz-yillik-siralama.csv', s]; }
  function csv5() { var s = 'tarih,tmean_C,tmin_ort_C,tmax_ort_C,tropikal_gece_yuzde,anomali_C\n'; for (var i = 0; i < D.N; i++) s += iso(i) + ',' + ctext([D.tmean[i], D.tmin[i], D.tmax[i], D.tn20[i], D.an[i]]) + '\n'; return ['nabiz-turkiye-gunluk.csv', s]; }

  // ---------------------------------------------------------------- olaylar
  function wire() {
    var c1 = $('c1'), c2 = $('c2'), hm = $('hm');
    c1.addEventListener('pointermove', function (e) { if (!c1._g) return; var t = pointerIdx(c1, e); if (t < 0 || t > 1) return; show1(state.mode === 'daily' ? Math.round(t * D.N - .5) : D.y0 + Math.floor(t * (D.y1 - D.y0 + 1)), true); });
    c1.addEventListener('keydown', function (e) {
      var k = state.cur1 < 0 ? (state.mode === 'daily' ? D.last : D.y1) : state.cur1, d = state.mode === 'daily' ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -365, ArrowDown: 365 } : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 };
      if (e.key === 'Home') k = state.mode === 'daily' ? 0 : D.y0; else if (e.key === 'End') k = state.mode === 'daily' ? D.last : D.y1; else if (d[e.key]) k += d[e.key]; else return; e.preventDefault(); show1(k);
    });
    c2.addEventListener('pointermove', function (e) { if (!c2._g) return; var t = pointerIdx(c2, e); if (t >= 0 && t <= 1) show2(Math.floor(t * 365), true); });
    c2.addEventListener('keydown', function (e) { var d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -30, ArrowDown: 30, PageUp: -91, PageDown: 91 }, k = state.cur2; if (e.key === 'Home') k = 0; else if (e.key === 'End') k = 364; else if (d[e.key]) k += d[e.key]; else return; e.preventDefault(); show2(k); });
    $('k2').addEventListener('click', function (e) { var b = e.target.closest('button[data-y]'); if (!b) return; var y = +b.dataset.y; state.years[y] = state.years[y] === false; chart2(); var nb = $('k2').querySelector('button[data-y="' + y + '"]'); if (nb) nb.focus(); });
    hm.addEventListener('pointermove', function (e) { var g = hm._g; if (!g) return; var r = hm.getBoundingClientRect(), x = (e.clientX - r.left) * (g.W / r.width) - g.m.l, y = (e.clientY - r.top) - g.m.t; if (x < 0 || y < 0) return; var yr = D.y0 + Math.floor(y / g.rh), md = Math.floor(x / g.iw * 366); if (yr <= D.y1 && md <= 365) showHm(yr, md, true); });
    hm.addEventListener('keydown', function (e) { var d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0], PageUp: [0, -30], PageDown: [0, 30] }, y = state.hmY, md = state.hmD; if (e.key === 'Home') md = 0; else if (e.key === 'End') md = 365; else if (d[e.key]) { y += d[e.key][0]; md += d[e.key][1]; } else return; e.preventDefault(); showHm(y, md); });
    document.querySelectorAll('[data-m]').forEach(function (b) { b.addEventListener('click', function () { state.mode = b.dataset.m; state.cur1 = state.mode === 'daily' ? D.last : D.y1; document.querySelectorAll('[data-m]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); $('ro1').textContent = ''; chart1(); }); });
    document.querySelectorAll('[data-h]').forEach(function (b) { b.addEventListener('click', function () { state.hm = b.dataset.h; document.querySelectorAll('[data-h]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); }); heat(); }); });
    [['dl1', csv1], ['dl2', csv2], ['dl3', csv3], ['dl4', csv4], ['dl5', csv5]].forEach(function (p) { $(p[0]).addEventListener('click', function () { var r = p[1](); download(r[0], r[1]); }); });
    var once = { d1: tbl1, d2: tbl2, d3: tbl3 };
    Object.keys(once).forEach(function (id) { $(id).addEventListener('toggle', function () { if ($(id).open && once[id]) { once[id](); once[id] = null; } }); });
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { if (!D) return; chart1(); chart2(); heat(); }, 120); });
  }

  function init() {
    load().then(function (raw) {
      D = build(raw);
      if (D.N < 365 * 5) throw new Error('short');
      headline(); keys(); ranking();
      $('icerikGovde').hidden = false;
      chart1(); chart2(); heat(); wire();
      show1(D.last, true); state.cur2 = 364; var md = D.md[D.last]; state.hmY = D.y1; state.hmD = md; showHm(D.y1, md, true);
      var s2 = Math.max(0, Math.min(364, md > 59 ? md - 1 : md)); show2(s2, true);
      window.__nabiz = D;
    }).catch(function (err) {
      $('altBaslik').textContent = '';
      var d = $('durum'); d.hidden = false; d.className = 'status err';
      d.textContent = 'Veri yüklenemedi. Sayfayı yenileyin; sorun sürerse birkaç dakika sonra yeniden deneyin.';
      if (window.console) console.error('nabiz', err);
    });
  }
  init();
})();
