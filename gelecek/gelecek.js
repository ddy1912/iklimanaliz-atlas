// Projeksiyon sayfası. Sayılar veri/gelecek/ paketinden gelir (yazan: tubitak-era5-drive ia/cmip6/nex_025/donem_uret.py ve atlas_paket.py).
// Pakette her modelin kendi değişimi durur; ortanca, aralık ve uyuşma burada hesaplanır.
import { RAMPS } from '../v2/js/colors.js?v=5';
import { createMap } from '../v2/js/map.js?v=10';
import { loadPacked, supported } from '../v2/js/paket.js?v=2';

const $ = id => document.getElementById(id), KOK = new URL('../', import.meta.url).href, VERI = KOK + 'veri/gelecek/';
const f = (v, d = 0) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−'), isa = (v, d) => { const s = f(v, d); return v > 0 && /[1-9]/.test(s) ? '+' + s : /[1-9]/.test(s) ? s : s.replace('−', ''); };
const slug = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z]+/g, '-');
const getJSON = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
function indir(ad, satir) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + satir.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' })); a.download = ad; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

const DIV = RAMPS.div, DP = RAMPS.divP, W = RAMPS.warm, SIC = [1, 1.5, 2, 2.5, 3, 4, 5, 6], GUN = [1, 5, 10, 20, 30, 45, 60, 80];
// tur: sic (°C), gun (gün/yıl), mm. ad: listede; konu/art/az: cümlede
const G = {
  TAS: { ad: 'Yıllık ortalama sıcaklık', tur: 'sic', grup: 'Sıcaklık' }, TASJJA: { ad: 'Yaz sıcaklığı (HAZ–AĞU)', tur: 'sic', grup: 'Sıcaklık' }, TASDJF: { ad: 'Kış sıcaklığı (ARA–ŞUB)', tur: 'sic', grup: 'Sıcaklık' },
  TX: { ad: 'Ortalama en yüksek sıcaklık', tur: 'sic', grup: 'Sıcaklık' }, TN: { ad: 'Ortalama en düşük sıcaklık', tur: 'sic', grup: 'Sıcaklık' },
  TX35: { ad: 'Çok sıcak gün (35 °C ve üstü)', tur: 'gun', birim: 'gün', grup: 'Gün sayıları' }, TR20: { ad: 'Tropikal gece (20 °C ve üstü)', tur: 'gun', birim: 'gece', grup: 'Gün sayıları' }, FD0: { ad: 'Don günü (0 °C’nin altı)', tur: 'gun', birim: 'gün', soguk: true, grup: 'Gün sayıları' },
  PTOT: { ad: 'Yıllık yağış', tur: 'mm', e: [-200, -100, -50, -20, 0, 20, 50, 100, 200], grup: 'Yağış' }, PDJF: { ad: 'Kış yağışı (ARA–ŞUB)', tur: 'mm', grup: 'Yağış' }, PMAM: { ad: 'İlkbahar yağışı (MAR–MAY)', tur: 'mm', grup: 'Yağış' }, PJJA: { ad: 'Yaz yağışı (HAZ–AĞU)', tur: 'mm', grup: 'Yağış' }, PSON: { ad: 'Sonbahar yağışı (EYL–KAS)', tur: 'mm', grup: 'Yağış' },
};
for (const k in G) { const g = G[k]; g.birim ||= g.tur === 'sic' ? '°C' : 'mm'; g.d = g.tur === 'sic' ? 1 : 0; g.e ||= g.tur === 'sic' ? SIC : g.tur === 'mm' ? [-100, -50, -25, -10, 0, 10, 25, 50, 100] : g.soguk ? GUN.map(x => -x).reverse() : GUN; g.renk = g.tur === 'mm' ? DP : g.soguk ? RAMPS.coldrev : W; g.sifir = { sic: .05, gun: .5, mm: 2 }[g.tur]; g.yuz = { PTOT: 100, PJJA: 25 }[k] || (g.tur === 'mm' ? 25 : 0); }
const SEN = { ssp126: ['SSP1-2.6', 'düşük salım', '#1b7f8c'], ssp245: ['SSP2-4.5', 'orta salım', '#c98a12'], ssp370: ['SSP3-7.0', 'yüksek salım', '#d0502e'], ssp585: ['SSP5-8.5', 'çok yüksek salım', '#7d1530'] };
const sirala = a => Float64Array.from(a).sort(), yuzdelik = (s, p) => { const h = (s.length - 1) * p, i = Math.floor(h); return s[i] + (h - i) * ((s[i + 1] ?? s[i]) - s[i]); };
const ozetle = a => { const s = sirala(a); return { o: yuzdelik(s, .5), a: yuzdelik(s, .1), u: yuzdelik(s, .9) }; };
const uyum = (a, o) => { let n = 0; for (const v of a) if (Math.sign(v) === Math.sign(o)) n++; return n; };

(async function main() {
  let meta, geo, iller, seri, era;
  try { if (!supported()) throw new Error('DecompressionStream yok'); meta = await getJSON(VERI + 'meta.json', { cache: 'no-cache' }); [geo, iller, seri, era] = await Promise.all([getJSON(KOK + 'v2/data/geo.json'), getJSON(KOK + 'v2/data/iller.json'), loadPacked(VERI + 'seri.ikz?v=' + meta.sha['seri.ikz']).then(b => new Int16Array(b)), loadPacked(VERI + 'era5.ikz?v=' + meta.sha['era5.ikz']).then(b => new Int16Array(b))]); }
  catch (e) { console.error(e); $('ozet').textContent = ''; $('bildirim').textContent = 'Projeksiyon verisi açılamadı. Sayfayı yenileyin; tarayıcınız eskiyse güncelleyin.'; return; }
  const N = meta.hucre, S = meta.senaryolar, M = Object.keys(meta.modeller), NM = M.length, KOD = Object.keys(meta.gostergeler), DON = meta.donemler, REF = meta.referans.join('–'), dAd = d => DON[d].join('–');
  const cells = { N, step: .25, lat: Float64Array.from(meta.iy, y => 34.125 + .25 * y), lon: Float64Array.from(meta.ix, x => 24.125 + .25 * x), mask: new Uint8Array(N).fill(1) }, izgara = new Map(meta.iy.map((y, c) => [y * 100 + meta.ix[c], c]));
  cells.at = (lon, lat) => izgara.get(Math.floor((lat - 34) / .25) * 100 + Math.floor((lon - 24) / .25)) ?? -1;
  const agi = c => Math.cos(cells.lat[c] * Math.PI / 180), prov = meta.il.map(x => x[0][0]), ilA = iller.map(() => []); meta.il.forEach((x, c) => x.forEach(([p, v]) => ilA[p].push([c, v * agi(c)]))); const trA = meta.pay.map((v, c) => [c, v * agi(c)]);
  const q = new URLSearchParams(location.search), slugs = iller.map(x => slug(x.ad)), st = { g: G[q.get('g')] ? q.get('g') : 'TASJJA', s: Math.max(0, S.includes(q.get('s')) ? S.indexOf(q.get('s')) : S.indexOf('ssp245')), d: Math.max(0, DON.findIndex(d => d[0] === +(q.get('d') || 2041))), il: q.get('il') === 'turkiye' ? -1 : Math.max(slugs.indexOf('ankara'), 0), c: -1, tik: 'il' };
  if (slugs.includes(q.get('il'))) st.il = slugs.indexOf(q.get('il'));
  const kc = /^(\d+)-(\d+)$/.exec(q.get('h') || ''); if (kc) { const c = izgara.get(+kc[1] * 100 + +kc[2]) ?? -1; if (c >= 0) { st.c = c; st.il = prov[c]; st.tik = 'hucre'; } }

  // ---- veri: a[senaryo][model][0 referans | 1–4 değişim][hücre] ----
  const bellek = new Map(), al = k => { if (!bellek.has(k)) { const p = loadPacked(`${VERI}${k}.ikz?v=${meta.sha[k + '.ikz']}`).then(b => new Int16Array(b)); p.catch(() => bellek.delete(k)); bellek.set(k, p); } return bellek.get(k); };
  let A = null; const olcek = () => meta.gostergeler[st.g], sat = (s, m, r) => ((s * NM + m) * 5 + r) * N;
  const hucreM = (s, d, c) => M.map((_, m) => A[sat(s, m, d) + c] * olcek()), alanM = (s, d, w) => M.map((_, m) => { const o = sat(s, m, d); let t = 0, n = 0; for (const [c, v] of w) { t += A[o + c] * v; n += v; } return t / n * olcek(); });
  const yerM = (s, d) => (st.c >= 0 ? hucreM(s, d, st.c) : alanM(s, d, st.il >= 0 ? ilA[st.il] : trA)), yerAd = () => (st.c >= 0 ? `${iller[st.il].ad} ilinde bir hücre` : st.il >= 0 ? iller[st.il].ad : 'Türkiye');
  const eraY = () => { const o = KOD.indexOf(st.g) * N; if (st.c >= 0) return era[o + st.c] * olcek(); let t = 0, n = 0; for (const [c, v] of st.il >= 0 ? ilA[st.il] : trA) { t += era[o + c] * v; n += v; } return t / n * olcek(); };
  const g = () => G[st.g], tam = (v, isaret) => (isaret ? isa(v, g().d) : f(v, g().d)) + ' ' + g().birim, onda = () => (g().tur === 'gun' ? 1 : g().d);

  // ---- harita ----
  const cls = new Uint8Array(N), sig = new Uint8Array(N), ort = new Float32Array(N), say = new Uint8Array(N); let BOL = null;
  const harita = createMap($('map'), { geo, cells, reliefUrl: KOK + 'v2/assets/relief.webp', labels: iller.map((x, r) => ({ name: x.ad, lon: x.lon, lat: x.lat, rank: ['İstanbul', 'Ankara', 'İzmir', 'Konya', 'Antalya', 'Adana', 'Erzurum', 'Van', 'Diyarbakır', 'Samsun', 'Trabzon', 'Sivas', 'Bursa', 'Şanlıurfa', 'Kars', 'Muğla'].indexOf(x.ad) + 1 || 30 + r })),
    tipText: c => `${iller[prov[c]].ad}: ${tam(ort[c], 1)}` + (sig[c] ? '' : ` (${NM} modelin ${say[c]}’i aynı yönde)`.replace(/(\d+)’i/, (_, n) => `${n} tanesi`)),
    onPick: c => { st.il = prov[c]; st.c = st.tik === 'hucre' ? c : -1; yer(); }, onNudge: (dx, dy) => { if (st.c < 0) return; const c = izgara.get((meta.iy[st.c] - dy) * 100 + meta.ix[st.c] + dx); if (c >= 0) { st.c = c; st.il = prov[c]; yer(); } } });
  function boya() {
    const e = g().e, ol = olcek(), buf = new Float64Array(NM); let zayif = false;
    for (let c = 0; c < N; c++) {
      for (let m = 0; m < NM; m++) buf[m] = A[sat(st.s, m, st.d + 1) + c] * ol;
      const o = yuzdelik(sirala(buf), .5); ort[c] = o; let k = 0; while (k < e.length && o >= e[k]) k++; cls[c] = k; say[c] = uyum(buf, o); sig[c] = Math.abs(o) < g().sifir || say[c] >= .8 * NM ? 1 : 0; if (!sig[c]) zayif = true;
    }
    BOL = { cls, palette: g().renk, sig }; harita.setLayer(BOL); $('png').disabled = false;
    $('lej').innerHTML = `<li>${g().birim}</li><li class="skala" aria-hidden="true">${g().renk.slice(0, e.length + 1).map((r, i) => `<span style="--c:${r}"><b>${i < e.length ? isa(e[i], e[i] % 1 ? 1 : 0) : ''}</b></span>`).join('')}</li>` + (zayif ? '<li><i class="kare soluk"></i>Modeller yönde anlaşamıyor</li>' : '');
  }

  // ---- yazılar ----
  function ozetYaz() {
    const m = alanM(st.s, st.d + 1, trA), z = ozetle(m), k = g(), R = ozetle(alanM(st.s, 0, trA)).o, yon = z.o > 0, anlam = uyum(m, z.o) >= .8 * NM && Math.abs(z.o) >= k.sifir, d = dAd(st.d);
    const mik = f(Math.abs(z.o), k.d) + ' ' + k.birim, ad = k.ad.replace(/ \(.*/, '').toLocaleLowerCase('tr');
    $('baslik').textContent = `${d}: ` + (!anlam ? `${ad} için net bir yön yok` : k.tur === 'sic' ? `${ad} ${mik} ${yon ? 'daha yüksek' : 'daha düşük'}` : k.tur === 'gun' ? `yılda ${f(Math.abs(z.o))} ${{ TX35: 'çok sıcak gün', TR20: 'tropikal gece', FD0: 'don günü' }[st.g]} ${yon ? 'daha' : 'az'}` : `${ad} ${mik} ${yon ? 'daha fazla' : 'daha az'}`);
    $('ozet').textContent = `Türkiye ortalaması, ${SEN[S[st.s]][1]} senaryosu (${SEN[S[st.s]][0].replace('-', '\u2060-\u2060')}), ${REF} ortalamasına göre. ${NM} modelin ortancası ${tam(z.o, 1)}; modellerin çoğu ${isa(z.a, k.d)} ile ${isa(z.u, k.d)} arasında.` + (k.tur === 'mm' && R >= k.yuz ? ` Bu, ${REF} yağışının %${f(Math.abs(z.o / R * 100))} kadarı.` : '');
  }
  function yerYaz() {
    const m = yerM(st.s, st.d + 1), z = ozetle(m), k = g(), r = ozetle(yerM(st.s, 0)).o, n = uyum(m, z.o), w = 360, h = 58, lo = Math.min(0, ...m), hi = Math.max(0, ...m), b = (hi - lo) * .06 || 1, X = v => 10 + (v - lo + b) / (hi - lo + 2 * b) * (w - 20);
    $('yDeger').textContent = tam(z.o, 1); $('yAralik').textContent = `${yerAd()}, ${dAd(st.d)}. Modellerin çoğu ${isa(z.a, k.d)} ile ${isa(z.u, k.d)} arasında.`;
    $('yNokta').innerHTML = `<svg viewBox="0 0 ${w} ${h}"><line x1="10" x2="${w - 10}" y1="26" y2="26" stroke="#a4b4bc"/><line x1="${X(0)}" x2="${X(0)}" y1="10" y2="40" stroke="#162e40"/><text x="${X(0)}" y="54" text-anchor="${X(0) < 40 ? 'start' : X(0) > w - 40 ? 'end' : 'middle'}">değişim yok</text>` + m.map((v, i) => `<circle cx="${X(v).toFixed(1)}" cy="26" r="5.5" fill="${meta.modeller[M[i]].yuksek_ecs ? 'none' : SEN[S[st.s]][2]}" fill-opacity=".6" stroke="${SEN[S[st.s]][2]}" stroke-width="1.4"><title>${M[i]}: ${tam(v, 1)}</title></circle>`).join('') + `<line x1="${X(z.o)}" x2="${X(z.o)}" y1="12" y2="40" stroke="#a7311d" stroke-width="2.5"/></svg>`;
    $('yNokta').setAttribute('aria-label', `${NM} modelin değişimi: ` + m.map((v, i) => `${M[i]} ${tam(v, 1)}`).join(', '));
    $('yNot').textContent = `Her nokta bir model, kırmızı çizgi ortanca. ${NM} modelin ${n} tanesi aynı yönde.` + ` ${REF} ortalaması modellerde ${f(r, onda())}, atlasta (ERA5-Land) ${f(eraY(), onda())} ${k.birim}.`;
  }
  function tablo() {
    const k = g(); $('h-tablo').textContent = `${yerAd()}: senaryolar ve dönemler`; $('p-tablo').textContent = `${k.ad}, ${REF} ortalamasından fark. Büyük sayı ${NM} modelin ortancası, altındaki aralık modellerin ortadaki %80’i.`;
    $('t1').innerHTML = `<table><thead><tr><th scope="col">Senaryo</th>${DON.map((_, d) => `<th scope="col">${dAd(d)}</th>`).join('')}</tr></thead><tbody>` + S.map((s, i) => `<tr><th scope="row">${SEN[s][0]}<small>${SEN[s][1]}</small></th>` + DON.map((_, d) => { const z = ozetle(yerM(i, d + 1)); return `<td><button type="button" data-s="${i}" data-d="${d}" aria-pressed="${i === st.s && d === st.d}">${tam(z.o, 1)}<small>${isa(z.a, k.d)} … ${isa(z.u, k.d)}</small></button></td>`; }).join('') + '</tr>').join('') + '</tbody></table>';
  }

  // ---- Türkiye serisi: 20 yıllık kayan ortalamanın her modelin kendi 1991–2020 ortalamasından farkı ----
  const Y0 = 1991, NY = 110, PEN = 20; let CZ = null, W1 = 0, im = null;
  function seriHazirla() {
    const gi = KOD.indexOf(st.g), ol = olcek(), y = []; for (let e = PEN - 1; e < NY; e++) y.push(Y0 + e);
    CZ = { y, s: S.map((_, s) => { const mm = M.map((_, m) => { const o = ((gi * S.length + s) * NM + m) * NY, a = seri.subarray(o, o + NY); let r = 0; for (let i = 0; i < 30; i++) r += a[i]; r /= 30; let t = 0; const c = []; for (let i = 0; i < NY; i++) { t += a[i]; if (i >= PEN) t -= a[i - PEN]; if (i >= PEN - 1) c.push((t / PEN - r) * ol); } return c; }); return y.map((_, i) => ozetle(mm.map(c => c[i]))); }) };
  }
  function seriCiz() {
    if (!CZ || W1 < 120) return; const w = W1, h = w < 520 ? 250 : 330, L = 48, R = w < 520 ? 10 : 92, T = 12, B = 26, tum = CZ.s.map((s, i) => s.map(z => (i === st.s ? [z.a, z.u] : [z.o]))).flat(2), lo = Math.min(0, ...tum), hi = Math.max(0, ...tum), ad = [.2, .5, 1, 2, 5, 10, 20, 25, 50, 100, 200].find(x => (hi - lo) / x <= 6) || 500, y0 = Math.floor(lo / ad) * ad, y1 = Math.ceil(hi / ad) * ad;
    const X = i => L + i / (CZ.y.length - 1) * (w - L - R), Y = v => T + (y1 - v) / (y1 - y0) * (h - T - B); let s = `<svg viewBox="0 0 ${w} ${h}" height="${h}" aria-hidden="true">`;
    for (let v = y0; v <= y1 + 1e-9; v += ad) s += `<line x1="${L}" x2="${w - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${Math.abs(v) < 1e-9 ? '#162e40' : '#d3dcdf'}"/><text x="${L - 7}" y="${Y(v) + 4}" text-anchor="end">${isa(v, ad < 1 ? 1 : 0)}</text>`;
    CZ.y.forEach((y, i) => { if (y % 20 === 0) s += `<text x="${X(i)}" y="${h - 6}" text-anchor="${i === CZ.y.length - 1 ? 'end' : 'middle'}">${y}</text>`; });
    const z = CZ.s[st.s], yol = (f_, a = CZ.y.keys()) => [...a].map(i => `${X(i).toFixed(1)} ${Y(f_(i)).toFixed(1)}`).join('L'); s += `<path d="M${yol(i => z[i].u)}L${yol(i => z[i].a, [...CZ.y.keys()].reverse())}Z" fill="${SEN[S[st.s]][2]}" fill-opacity=".16"/>`;
    S.forEach((k, j) => { s += `<path d="M${yol(i => CZ.s[j][i].o)}" fill="none" stroke="${SEN[k][2]}" stroke-width="${j === st.s ? 3 : 1.6}"/>`; });
    if (R > 50) { const e = S.map((k, j) => ({ k, y: Y(CZ.s[j].at(-1).o) + 4 })).sort((a, b) => a.y - b.y); e.forEach((x, i) => { if (i && x.y < e[i - 1].y + 15) x.y = e[i - 1].y + 15; s += `<text x="${w - R + 8}" y="${x.y}" style="fill:${SEN[x.k][2]};font-weight:600">${SEN[x.k][0]}</text>`; }); }
    if (im != null) s += `<line x1="${X(im)}" x2="${X(im)}" y1="${T}" y2="${h - B}" stroke="#162e40" stroke-dasharray="2 3"/>`; $('c1').innerHTML = s + '</svg>'; $('c1')._x = x => Math.max(0, Math.min(CZ.y.length - 1, Math.round((x - L) / (w - L - R) * (CZ.y.length - 1))));
    const i = im ?? CZ.y.length - 1; $('ro').innerHTML = `<b>${CZ.y[i] - PEN + 1}–${CZ.y[i]}</b> · ` + S.map((k, j) => `${SEN[k][0]} ${tam(CZ.s[j][i].o, 1)}`).join(' · ');
  }
  const git = i => { im = i; seriCiz(); };
  $('c1').addEventListener('pointermove', e => $('c1')._x && git($('c1')._x(e.clientX - $('c1').getBoundingClientRect().left))); $('c1').addEventListener('pointerleave', () => git(null)); $('c1').addEventListener('blur', () => git(null));
  $('c1').addEventListener('keydown', e => { const a = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 10, ArrowDown: -10 }[e.key]; if (a) { e.preventDefault(); git(Math.max(0, Math.min(CZ.y.length - 1, (im ?? CZ.y.length - 1) + a))); } });
  new ResizeObserver(() => { const w = Math.round($('c1').clientWidth); if (w && w !== W1) { W1 = w; seriCiz(); } }).observe($('c1'));

  // ---- durum ----
  function adres() { const p = new URLSearchParams({ g: st.g, s: S[st.s], d: DON[st.d][0] }); if (st.c >= 0) p.set('h', `${meta.iy[st.c]}-${meta.ix[st.c]}`); else p.set('il', st.il >= 0 ? slugs[st.il] : 'turkiye'); history.replaceState(null, '', '?' + p); }
  function esitle() {
    $('gosterge').value = st.g; $('il').value = st.il; document.querySelectorAll('#senaryo button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.s === st.s))); document.querySelectorAll('#donem button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.d === st.d)));
    document.querySelectorAll('[data-tik]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tik === st.tik))); document.title = `${g().ad}, ${dAd(st.d)}, ${SEN[S[st.s]][0]} · Türkiye projeksiyonları · İklimAnaliz`; adres();
  }
  function yer() { esitle(); harita.setSelected(st.c, st.c >= 0 ? -1 : st.il); if (A) { yerYaz(); tablo(); } }
  function hepsi() { boya(); ozetYaz(); yer(); $('p-seri').textContent = `${g().ad}: 20 yıllık ortalamaların her modelin kendi ${REF} ortalamasından farkı. Çizgiler ortanca, bant seçili senaryoda modellerin ortadaki %80’i. Yıl, 20 yıllık dönemin son yılıdır.`; $('c1').setAttribute('aria-label', `Türkiye ortalaması, ${g().ad}, dört senaryo. Sol ve sağ ok yılı değiştirir.`); seriCiz(); document.body.dataset.hazir = `${st.g}_${S[st.s]}_${DON[st.d][0]}`; }
  let no = 0; async function gosterge() { const n = ++no; esitle(); $('png').disabled = true; let a; try { a = await al(st.g); } catch (e) { console.error(e); if (n === no) $('bildirim').textContent = 'Gösterge dosyası yüklenemedi. Yeniden deneyin.'; return; } if (n !== no) return; $('bildirim').textContent = ''; A = a; seriHazirla(); hepsi(); }
  for (const ad of new Set(KOD.map(k => G[k].grup))) { const o = document.createElement('optgroup'); o.label = ad; for (const k in G) if (G[k].grup === ad && KOD.includes(k)) o.append(new Option(G[k].ad, k)); $('gosterge').append(o); }
  $('senaryo').innerHTML = S.map((s, i) => `<button type="button" data-s="${i}" title="${SEN[s][1]}">${SEN[s][0]}</button>`).join(''); $('donem').innerHTML = DON.map((_, d) => `<button type="button" data-d="${d}">${dAd(d)}</button>`).join('');
  $('il').add(new Option('Türkiye', -1)); iller.forEach((x, j) => $('il').add(new Option(x.ad, j)));
  $('gosterge').addEventListener('change', e => { st.g = e.target.value; gosterge(); }); const sec = e => { const b = e.target.closest('button'); if (!b || !A) return null; if (b.dataset.s) st.s = +b.dataset.s; if (b.dataset.d) st.d = +b.dataset.d; hepsi(); return b; };
  $('senaryo').addEventListener('click', sec); $('donem').addEventListener('click', sec); $('t1').addEventListener('click', e => { const b = sec(e); if (b) $('t1').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); });
  $('il').addEventListener('change', e => { st.il = +e.target.value; st.c = -1; st.tik = 'il'; yer(); });
  document.querySelectorAll('[data-tik]').forEach(b => b.addEventListener('click', () => { st.tik = b.dataset.tik; if (st.tik === 'il') st.c = -1; else if (st.c < 0) { const j = st.il < 0 ? slugs.indexOf('ankara') : st.il; let c = cells.at(iller[j].lon, iller[j].lat); if (c < 0) c = ilA[j][0][0]; st.c = c; st.il = prov[c]; } yer(); }));
  const kay = `# Kaynak: ${meta.kaynak}; ${NM} model; iklimanaliz.com.tr; referans ${meta.referans.join('-')}`, nk = v => v.toFixed(g().d + 1), dosya = () => (st.c >= 0 ? `${cells.lat[st.c]}K_${cells.lon[st.c]}D` : st.il >= 0 ? slugs[st.il] : 'turkiye');
  $('csvYer').addEventListener('click', () => A && indir(`iklimanaliz_projeksiyon_${st.g}_${dosya()}.csv`, [kay, `# ${g().ad}, degisim, ${g().birim}`, 'senaryo,donem,ortanca,p10,p90,' + M.join(','), ...S.flatMap((s, i) => DON.map((d, j) => { const m = yerM(i, j + 1), z = ozetle(m); return [s, d.join('-'), nk(z.o), nk(z.a), nk(z.u), ...m.map(nk)].join(','); }))]));
  $('csvSeri').addEventListener('click', () => CZ && indir(`iklimanaliz_projeksiyon_seri_${st.g}.csv`, [kay, `# ${g().ad}, Turkiye, 20 yillik ortalama degisim, ${g().birim}`, 'donem,' + S.flatMap(s => [s + '_ortanca', s + '_p10', s + '_p90']).join(','), ...CZ.y.map((y, i) => `${y - PEN + 1}-${y},` + CZ.s.flatMap(s => [s[i].o, s[i].a, s[i].u].map(nk)).join(','))]));
  $('png').addEventListener('click', async () => { $('png').disabled = true; try { const k = g(); await (await import('../v2/js/png.js?v=3')).indir({ baslik: `${k.ad}: ${dAd(st.d)}`, alt: `${SEN[S[st.s]][0]} (${SEN[S[st.s]][1]}). ${REF} ortalamasından fark, ${NM} modelin ortancası.`, dikkat: '', birim: k.birim, palette: k.renk.slice(0, k.e.length + 1), edges: k.e.map(x => isa(x, x % 1 ? 1 : 0)), katman: { cls: cls.slice(), palette: k.renk, sig: sig.slice() }, bos: '', soluk: sig.includes(0) ? 'Yön belirsiz' : '', uyari: 'Senaryoya bağlıdır, tahmin değildir.', kaynak: 'NASA NEX-GDDP-CMIP6 v2.0 · iklimanaliz.com.tr · Sınırlar: Natural Earth', dosya: `iklimanaliz_projeksiyon_${st.g}_${S[st.s]}_${DON[st.d].join('-')}.png` }, harita); } catch (e) { console.error(e); $('bildirim').textContent = 'Görsel hazırlanamadı. Yeniden deneyin.'; } $('png').disabled = false; });

  $('cizgiler').innerHTML = S.map(s => `<li><i style="background:${SEN[s][2]}"></i>${SEN[s][0]}, ${SEN[s][1]}</li>`).join('');
  const esikMetni = () => { const tr = k => { const o = KOD.indexOf(k), s = S.indexOf('ssp245'), ol = meta.gostergeler[k], T0 = (o * S.length + s) * NM, m = M.map((_, j) => { let t = 0; for (let y = 0; y < 30; y++) t += seri[(T0 + j) * NY + y]; return t / 30 * ol; }); let t = 0, n = 0; for (const [c, v] of trA) { t += era[o * N + c] * v; n += v; } return [ozetle(m).o, t / n * ol]; };
    const [a, b] = tr('TX35'), [c, d] = tr('PTOT'); return `Bu yüzden iki yerdeki mutlak değerler tutmaz, burada değişim okunur. Fark en çok 35 °C üstü günlerde önemlidir: 1991–2020’de Türkiye ortalaması modellerde yılda ${f(a, 1)}, atlasta ${f(b, 1)} gündür. Başlangıç değeri değişince aynı ısınmanın getirdiği gün artışı da değişir; gün sayılarındaki artışı kesin sayı değil, büyüklük olarak okuyun. Yıllık yağışta ortalamalar ${f(c)} ve ${f(d)} mm’dir.`; };
  const yuk = M.filter(m => meta.modeller[m].yuksek_ecs);
  $('okuMetin').innerHTML = ['Bu sayfa hava tahmini değildir. Dünyanın sera gazı salımı dört ayrı yol izlerse iklimin nasıl değişebileceğini gösterir. Senaryolara olasılık atanmamıştır.',
    `Her modelin geleceği kendi ${REF} ortalamasıyla karşılaştırılır; sonra ${NM} modelin ortancası alınır. “Modellerin çoğu” dediğimiz aralık 10. ile 90. yüzdelik arasıdır, güven aralığı değildir. Haritada soluk ve noktalı hücrelerde modellerin %80’i aynı yönde birleşmez.`,
    `Açık daire ile gösterilen ${yuk.length} model (${yuk.join(', ')}) karbondioksit artışına diğerlerinden daha güçlü ısınarak yanıt verir. Çıkarılmadılar, yalnız işaretlendiler.`,
    `Veri 0,25° (yaklaşık 25 km) ızgarada istatistiksel ölçek küçültmedir; vadi, kıyı ve şehir etkisini göstermez. Geçmişe göre düzeltildiği gözlem seti atlastaki ERA5-Land’den farklıdır. ${esikMetni()}`,
    `${REF} ortalaması 1991–2014 tarihsel koşu ile aynı senaryonun 2015–2020 yıllarının birleşimidir. Kış, aynı takvim yılının ocak, şubat ve aralık aylarıdır.`].map(x => `<p>${x}</p>`).join('');
  $('sinif').innerHTML = M.map(m => `<li><span>${m}</span><span>${f(meta.modeller[m].ecs, 1)} °C</span></li>`).join('') + '<li class="uzun">Sağdaki sayı, karbondioksit iki katına çıktığında modelin uzun dönemde verdiği küresel ısınmadır (<a href="https://doi.org/10.1029/2019GL085782">Zelinka vd. 2020</a>).</li>';
  await gosterge();
})();
