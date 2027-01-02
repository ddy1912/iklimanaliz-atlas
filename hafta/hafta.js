// Bu hafta ne kadar olağandışı? Veri: veri/hafta/AAGG.bin (arşiv) ve guncel.json (her gece); yazan: tubitak-era5-drive ia/hafta/paket.py. Elle yazılmış sayı yoktur.
const $ = id => document.getElementById(id), KOK = new URL('../', import.meta.url).href, AY = 'Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split(' ');
const f = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−'), sg = v => (Number(v.toFixed(1)) > 0 ? '+' : '') + f(Number(v.toFixed(1)) || 0);
const slug = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z]+/g, '-');
const al = async (u, b, o) => { const r = await fetch(KOK + u, o); if (!r.ok) throw new Error(u + ' ' + r.status); return b ? r.arrayBuffer() : r.json(); };
const de = ad => { const k = ad.toLocaleLowerCase('tr'), u = [...k].filter(c => 'aâeıiîoöuü'.includes(c)).at(-1), v = 'eiöüî'.includes(u) ? 'e' : 'a'; return ad + '’' + (['Kırklareli', 'Kocaeli'].includes(ad) ? 'nd' : 'fstkçşhp'.includes(k.at(-1)) ? 't' : 'd') + v; }; // kural: ia/provinces/ekler.mjs
const SINIF = [['Çok serin', '#2f6f95'], ['Serin', '#a9cbdb'], ['Olağan', '#f1f1ec'], ['Sıcak', '#efb08c'], ['Çok sıcak', '#b5452c']], sinif = p => (p < .05 ? 0 : p < .2 ? 1 : p <= .8 ? 2 : p <= .95 ? 3 : 4);

(async () => {
  let m, G, iller, geo; try { [m, G, iller, geo] = await Promise.all([al('veri/hafta/meta.json'), al('veri/hafta/guncel.json', 0, { cache: 'no-cache' }), al('v2/data/iller.json'), al('v2/data/geo.json')]); G = G.gun; } catch (e) { console.error(e); $('yanit').textContent = ''; $('bildirim').textContent = 'Veri açılamadı. Sayfayı yenileyin.'; return; }
  const yer = iller.map(x => x.ad).concat('Türkiye'), TR = yer.length - 1, sl = yer.map(slug), NY = m.son - m.ilk + 1, q = new URLSearchParams(location.search), kap = {};
  const st = { g: Math.max(0, G.findIndex(x => x.t === q.get('t'))), i: sl.indexOf(q.get('il')) < 0 ? TR : sl.indexOf(q.get('il')) }; if (G[st.g].t !== q.get('t')) st.g = G.length - 1;
  const gunAd = (s, yil) => { const [y, a, g] = s.split('-').map(Number); return `${g} ${AY[a - 1]}${yil ? ' ' + y : ''}`; }, geri = (s, n) => new Date(Date.parse(s) - n * 864e5).toISOString().slice(0, 10);
  let S = [], im = null, W = 0; // S[yer] = [{y, v}], son öğe bu yıl
  async function yukle() {
    const g = G[st.g], ad = g.t.slice(5).replace('-', ''), a = kap[ad] ??= new DataView(await al(`veri/hafta/${ad}.bin`, 1)), bu = +g.t.slice(0, 4);
    S = yer.map((_, i) => { const o = []; for (let k = 0; k < NY; k++) { const v = a.getInt16((i * NY + k) * 2, true); if (v !== m.bos) o.push({ y: m.ilk + k, v: v * m.olcek }); } for (const [y, v] of Object.entries(g.ara || {})) o.push({ y: +y, v: v[i] }); o.push({ y: bu, v: g.v[i] }); return o; });
  }
  const durum = i => { const s = S[i], b = s.at(-1), sicak = s.filter(x => x.v > b.v).length, n = s.length, nor = s.filter(x => x.y >= 1991 && x.y <= 2020); return { b, n, sicak, serin: n - 1 - sicak, p: (n - sicak - .5) / n, fark: b.v - nor.reduce((t, x) => t + x.v, 0) / nor.length }; };
  function cumle(i) {
    const d = durum(i), Y = m.ilk, k = sinif(d.p), yr = de(yer[i]);
    if (!d.sicak) return `${yr} ${Y}’den beri yılın bu haftası hiç bu kadar sıcak olmamıştı.`; if (!d.serin) return `${yr} ${Y}’den beri yılın bu haftası hiç bu kadar serin olmamıştı.`;
    if (k > 2) return `${yr} ${Y}’den beri yılın bu haftası ${d.sicak < 6 ? 'yalnız ' : ''}${d.sicak} yıl bundan sıcaktı.`; if (k < 2) return `${yr} ${Y}’den beri yılın bu haftası ${d.serin < 6 ? 'yalnız ' : ''}${d.serin} yıl bundan serindi.`;
    return `${yr} bu hafta olağan: ${Y}’den beri ${d.sicak} yıl bundan sıcak, ${d.serin} yıl bundan serindi.`;
  }
  function ekCumle(i) { // ilk ve son yarı: aynı sıcaklığın sıklığı
    const d = durum(i), s = S[i], h = s.length >> 1, A = s.slice(0, h), B = s.slice(-h), sic = d.p >= .5, say = a => a.filter(x => (sic ? x.v >= d.b.v : x.v <= d.b.v)).length;
    return `Yedi günün ortalaması ${f(d.b.v)} °C, 1991–2020 ortalamasından ${f(Math.abs(d.fark))} °C ${d.fark >= 0 ? 'sıcak' : 'serin'}. En az bu kadar ${sic ? 'sıcak' : 'serin'} bir hafta ${A[0].y}–${A.at(-1).y} arasında ${say(A)}, ${B[0].y}–${B.at(-1).y} arasında ${say(B)} kez görüldü.`;
  }
  // harita: sabit SVG, enlem-boylam, 39° K için en-boy oranı
  const X = l => (l - 25.5) * 40, Y = b => (42.3 - b) * 51.5, yol = r => 'M' + r.map(([a, b]) => X(a).toFixed(1) + ' ' + Y(b).toFixed(1)).join('L') + 'Z', hal = iller.map(() => []); geo.provinces.forEach((r, k) => hal[geo.prov_of_ring[k]].push(yol(r)));
  $('harita').innerHTML = `<svg viewBox="0 0 780 342" role="img" aria-label="İllerin bu haftaki sınıfı; aynı bilgi aşağıdaki listededir">${hal.map((h, i) => `<path d="${h.join('')}" data-i="${i}"><title></title></path>`).join('')}<path d="${geo.lakes.filter(r => r[0][1] > 37).map(yol).join('')}" fill="#dfeaf0" style="stroke:none;pointer-events:none"/></svg>`;
  const P = [...$('harita').querySelectorAll('path[data-i]')];
  $('lej').innerHTML = SINIF.map(([a, c]) => `<span><i style="background:${c}"></i>${a}</span>`).join('');

  function ciz() {
    const s = S[st.i], w = W, h = 250, M = { l: 34, r: 8, t: 22, b: 24 }; if (w < 100 || !s) return; const d = durum(st.i), vs = s.map(x => x.v), ham = (Math.max(...vs) - Math.min(...vs)) / 4, ad = [1, 2, 5, 10].find(x => x >= ham) || 10, lo = Math.floor(Math.min(...vs) / ad) * ad, hi = Math.ceil(Math.max(...vs) / ad) * ad, y0 = s[0].y, y1 = d.b.y;
    const X = y => M.l + (y - y0 + .5) / (y1 - y0 + 1) * (w - M.l - M.r), Y = v => M.t + (hi - v) / (hi - lo) * (h - M.t - M.b); let o = `<svg viewBox="0 0 ${w} ${h}" height="${h}" aria-hidden="true">`;
    for (let v = lo; v <= hi; v += ad) o += `<line x1="${M.l}" x2="${w - M.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d3dcdf"/><text x="${M.l - 6}" y="${Y(v) + 4}" text-anchor="end">${f(v, 0)}</text>`;
    o += `<line x1="${M.l}" x2="${w - M.r}" y1="${Y(d.b.v)}" y2="${Y(d.b.v)}" stroke="#162e40" stroke-dasharray="4 4"/>`;
    for (const x of s) { const son = x === d.b; o += `<circle cx="${X(x.y).toFixed(1)}" cy="${Y(x.v).toFixed(1)}" r="${son ? 6 : x.y === im ? 5 : 3.2}" fill="${son ? '#162e40' : x.v > d.b.v ? '#c9623f' : '#9db0b8'}"/>`; }
    for (let y = Math.ceil(y0 / 20) * 20; y <= y1 - 12; y += 20) o += `<text x="${X(y)}" y="${h - 6}" text-anchor="middle">${y}</text>`; o += `<text class="d" x="${w - M.r}" y="${h - 6}" text-anchor="end">${y1}</text><text x="0" y="12">°C</text>`;
    $('c').innerHTML = o + '</svg>'; const e = s.find(x => x.y === im) || d.b; $('ro').innerHTML = `<b>${e.y}</b> · ${f(e.v)} °C` + (e === d.b ? '' : ` · bu haftadan ${f(Math.abs(e.v - d.b.v))} °C ${e.v > d.b.v ? 'sıcak' : 'serin'}`);
    $('c').setAttribute('aria-label', `${yer[st.i]}, yılın bu haftasının ortalama sıcaklığı, ${y0}–${y1}. ${cumle(st.i)}`);
  }
  function goster() {
    const g = G[st.g], ba = geri(g.t, m.gun - 1), ayni = ba.slice(0, 7) === g.t.slice(0, 7); $('tarih').textContent = `${ayni ? +ba.slice(8) : gunAd(ba, ba.slice(0, 4) !== g.t.slice(0, 4))}–${gunAd(g.t, true)}`; $('once').disabled = !st.g; $('sonra').disabled = st.g === G.length - 1;
    const D = iller.map((_, i) => ({ i, ...durum(i) })); P.forEach((p, i) => { const k = sinif(D[i].p); p.setAttribute('fill', SINIF[k][1]); p.classList.toggle('sec', i === st.i); p.querySelector('title').textContent = `${yer[i]}: ${SINIF[k][0].toLocaleLowerCase('tr')}, normalden ${sg(D[i].fark)} °C`; }); if (st.i < TR) P[st.i].parentNode.insertBefore(P[st.i], P[st.i].parentNode.lastChild);
    $('il').value = st.i; $('yanit').textContent = cumle(st.i); $('ek').textContent = ekCumle(st.i);
    const uc = D.filter(x => sinif(x.p) === 4 || sinif(x.p) === 0).sort((a, b) => Math.abs(b.p - .5) - Math.abs(a.p - .5) || Math.abs(b.fark) - Math.abs(a.fark)); $('h-u').textContent = uc.length ? `En olağandışı iller (${uc.length})` : 'Bu hafta hiçbir ilde çok sıcak ya da çok serin sınıfına giren bir değer yok';
    $('uc').innerHTML = uc.slice(0, 12).map(x => `<li><button type="button" data-i="${x.i}"><b>${yer[x.i]}</b><span>${x.p > .5 ? (x.sicak ? `${x.sicak} yıl daha sıcaktı` : 'en sıcağı') : x.serin ? `${x.serin} yıl daha serindi` : 'en serini'}, ${sg(x.fark)} °C</span></button></li>`).join('');
    history.replaceState(null, '', '?' + new URLSearchParams({ ...(st.i < TR && { il: sl[st.i] }), ...(st.g < G.length - 1 && { t: g.t }) })); im = null; ciz();
  }
  let sayac = 0; const git = async k => { const s = ++sayac; st.g = k; try { await yukle(); if (s === sayac) goster(); } catch (e) { console.error(e); $('bildirim').textContent = 'Veri açılamadı. Sayfayı yenileyin.'; } }, sec = i => { st.i = i; goster(); };
  [TR, ...iller.keys()].forEach(i => $('il').add(new Option(yer[i], i))); $('il').addEventListener('change', e => sec(+e.target.value)); $('harita').addEventListener('click', e => { const p = e.target.closest('[data-i]'); if (p) sec(+p.dataset.i); });
  $('uc').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sec(+b.dataset.i); $('il').focus(); $('yanit').scrollIntoView({ block: 'center' }); } }); $('once').addEventListener('click', () => git(st.g - 1)); $('sonra').addEventListener('click', () => git(st.g + 1));
  const c = $('c'), isa = y => { im = y; ciz(); }; c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(), s = S[st.i]; isa(Math.max(s[0].y, Math.min(s.at(-1).y, s[0].y + Math.floor((e.clientX - r.left - 34) / (r.width - 42) * (s.at(-1).y - s[0].y + 1))))); }); c.addEventListener('pointerleave', () => isa(null)); c.addEventListener('blur', () => isa(null));
  c.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); const s = S[st.i]; isa(Math.max(s[0].y, Math.min(s.at(-1).y, (im ?? s.at(-1).y) + d))); } });
  $('kopya').addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); $('kopya').textContent = 'Kopyalandı'; } catch { $('kopya').textContent = 'Adres çubuğundan kopyalayın'; } setTimeout(() => { $('kopya').textContent = 'Bağlantıyı kopyala'; }, 2500); });
  $('metin').innerHTML = [`Son yedi günün ortalama sıcaklığı, ${m.ilk}’den bu yana her yılın aynı yedi günüyle sıralanır. En uçtaki %5 “çok sıcak” ya da “çok serin”, sonraki %15 “sıcak” ya da “serin” sayılır.`,
    'Aynı sıcaklığın eskiden ve şimdi kaç kez görüldüğü, sıklığın nasıl değiştiğini gösterir. Bunun ne kadarının insan kaynaklı olduğunu söylemez; onun için iklim modelleriyle ayrı bir çalışma gerekir.', 'Değerler ilin bütün alanının ortalamasıdır, şehir merkezinin sıcaklığı değildir.',
    'Veri yaklaşık altı gün geriden gelir ve istasyon ölçümü değil ERA5-Land yeniden analizidir. Son üç ayın değerleri kesinleşirken az da olsa değişebilir.'].map(x => `<p>${x}</p>`).join('');
  new ResizeObserver(() => { const w = Math.round(c.clientWidth); if (w !== W) { W = w; ciz(); } }).observe(c); W = Math.round(c.clientWidth); await git(st.g); document.body.dataset.hazir = '1';
})();
