// Doğduğun yıldan bugüne. Sayılar veri/dogum/iller.json'dan (yazan: tubitak-era5-drive ia/dogum/uret.py); elle yazılmış sayı yoktur.
const $ = id => document.getElementById(id), ON = 10, GUVEN = 1979;
const f = (v, d = 0) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−'), sg = (v, d) => (Number(v.toFixed(d)) > 0 ? '+' : '') + f(Number(v.toFixed(d)) || 0, d);
const slug = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z]+/g, '-');
const G = {
  TX30: { ad: 'Sıcak gün', uzun: 'En yüksek sıcaklığın 30 °C ve üstüne çıktığı gün sayısı', b: 'gün', d: 0, sicak: 1 },
  TR: { ad: 'Tropikal gece', uzun: 'En düşük sıcaklığın 20 °C’yi aştığı gün sayısı', b: 'gece', d: 0, sicak: 1 },
  FD: { ad: 'Don günü', uzun: 'En düşük sıcaklığın 0 °C’nin altına indiği gün sayısı', b: 'gün', d: 0, sicak: -1 },
  TMEAN: { ad: 'Yıllık ortalama sıcaklık', uzun: 'Yıllık ortalama sıcaklık', b: '°C', d: 1, sicak: 1 },
};
const ort = a => a.reduce((x, y) => x + y, 0) / a.length;

(async () => {
  let D; try { const r = await fetch('../veri/dogum/iller.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); D = await r.json(); } catch (e) { console.error(e); $('yanit').textContent = ''; $('bildirim').textContent = 'Veri açılamadı. Sayfayı yenileyin.'; return; }
  const Y0 = D.ilk, Y1 = D.son, SONY = Y1 - 2 * ON + 1, q = new URLSearchParams(location.search), sl = D.yer.map(slug); // ilk on yıl ile son on yıl çakışmasın
  const st = { y: Math.max(Y0, Math.min(SONY, +q.get('y') || 1985)), i: Math.max(0, sl.indexOf(sl.includes(q.get('il')) ? q.get('il') : 'ankara')), g: G[q.get('g')] ? q.get('g') : 'TX30' };
  for (let y = SONY; y >= Y0; y--) $('yil').add(new Option(y, y)); D.yer.forEach((a, i) => $('il').add(new Option(a, i)));
  const don = (k, i) => { const s = D.seri[k][i], a = st.y - Y0; return [ort(s.slice(a, a + ON)), ort(s.slice(-ON))]; };

  const de = ad => { const k = ad.toLocaleLowerCase('tr'), u = [...k].filter(c => 'aâeıiîoöuü'.includes(c)).at(-1), v = 'eiöüî'.includes(u) ? 'e' : 'a'; return ad + '’' + (['Kırklareli', 'Kocaeli'].includes(ad) ? 'nd' : 'fstkçşhp'.includes(k.at(-1)) ? 't' : 'd') + v; }; // kural: ia/provinces/ekler.mjs
  function cumle() {
    const yer = de(D.yer[st.i]), geri = `Hayatının ilk on yılında ${yer} `, R = Math.round, say = (v, ad) => (R(v) < 1 ? `neredeyse hiç ${ad} yoktu` : `yılda ortalama ${f(v)} ${ad} vardı`);
    for (const [k, ad, yon] of [['TX30', 'sıcak gün', 1], ['TR', 'tropikal gece', 1], ['FD', 'don günü', -1]]) { const [a, b] = don(k, st.i); if (yon * (R(b) - R(a)) >= 3) return `${geri}${say(a, ad)}. Son on yılda ${f(b)}.`; }
    const [t, u] = don('TMEAN', st.i); return `${geri}yıllık ortalama sıcaklık ${f(t, 1)} °C idi. Son on yılda ${f(u, 1)} °C.`;
  }
  let W = 0, im = null;
  function ciz() {
    const g = G[st.g], s = D.seri[st.g][st.i], n = s.length, w = W, h = w < 560 ? 250 : 320, M = { l: 38, r: 6, t: 26, b: 26 }; if (w < 100) return;
    const [a, b] = don(st.g, st.i), sicaklik = g.b === '°C', hi0 = Math.max(...s), lo0 = sicaklik ? Math.min(...s) : 0, ham = (hi0 - lo0 || 1) / 4, us = 10 ** Math.floor(Math.log10(ham)), ad = [1, 2, 5, 10].map(x => x * us).find(x => x >= ham), lo = Math.floor(lo0 / ad) * ad, hi = Math.max(Math.ceil(hi0 / ad) * ad, lo + ad);
    const X = i => M.l + i / n * (w - M.l - M.r), Y = v => M.t + (hi - v) / (hi - lo) * (h - M.t - M.b), k = st.y - Y0, bw = Math.max(1, (w - M.l - M.r) / n - 1); let o = `<svg viewBox="0 0 ${w} ${h}" height="${h}" aria-hidden="true">`;
    for (let v = lo; v <= hi + 1e-9; v += ad) o += `<line x1="${M.l}" x2="${w - M.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d3dcdf"/><text x="${M.l - 6}" y="${Y(v) + 4}" text-anchor="end">${f(v, ad < 1 ? 1 : 0)}</text>`;
    s.forEach((v, i) => { const ilk = i >= k && i < k + ON, son = i >= n - ON; o += `<rect x="${X(i).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(0, Y(lo) - Y(v)).toFixed(1)}" fill="${ilk ? '#2f7f9e' : son ? '#b5452c' : i < k ? '#e1e6e7' : '#b4bfc2'}"${im === i ? ' stroke="#162e40" stroke-width="1.5"' : ''}/>`; });
    const cz = (i, v, c, t, uc) => `<line x1="${X(i)}" x2="${X(i + ON)}" y1="${Y(v)}" y2="${Y(v)}" stroke="#162e40" stroke-width="2"/><text class="d" x="${uc ? w - M.r : Math.min(X(i), w - 200)}" y="14" text-anchor="${uc ? 'end' : 'start'}" style="fill:${c}">${t}</text>`;
    const dar = w < 560; o += cz(k, a, '#22647e', (dar ? '' : 'İlk on yılın: ') + f(a, g.d), false) + cz(n - ON, b, '#9c3721', (dar ? '' : 'Son on yıl: ') + f(b, g.d), true);
    for (let y = Math.ceil(Y0 / 10) * 10, her = dar ? 20 : 10; y <= Y1; y += her) o += `<text x="${X(y - Y0 + .5)}" y="${h - 7}" text-anchor="${y === Y0 ? 'start' : 'middle'}">${y}</text>`;
    $('c').innerHTML = o + '</svg>';
    const i = im ?? n - 1; $('ro').innerHTML = `<b>${Y0 + i}</b> · ${f(s[i], g.d)} ${g.b}` + (Y0 + i >= st.y ? ` · ${Y0 + i - st.y === 0 ? 'doğduğun yıl' : Y0 + i - st.y + ' yaşındaydın'}` : ' · sen doğmadan önce');
    $('c').setAttribute('aria-label', `${D.yer[st.i]}, ${g.uzun}, ${Y0}–${Y1}. İlk on yılının ortalaması ${f(a, g.d)}, son on yılın ${f(b, g.d)} ${g.b}.`);
  }
  function guncelle() {
    $('yil').value = st.y; $('il').value = st.i; $('yanit').textContent = cumle(); $('b1').textContent = `İlk on yılın (${st.y}–${st.y + ON - 1})`; $('b2').textContent = `Son on yıl (${Y1 - ON + 1}–${Y1})`;
    $('kiyas').tBodies[0].innerHTML = Object.entries(G).map(([k, g]) => { const [a, b] = don(k, st.i); return `<tr${k === st.g ? ' aria-current="true"' : ''}><th scope="row"><button type="button" data-g="${k}" aria-pressed="${k === st.g}">${g.ad}</button></th><td>${f(a, g.d)}${g.b === '°C' ? ' °C' : ''}</td><td>${f(b, g.d)}${g.b === '°C' ? ' °C' : ''}</td><td>${sg(Number(b.toFixed(g.d)) - Number(a.toFixed(g.d)), g.d)}</td></tr>`; }).join('');
    $('h-g').textContent = `${G[st.g].uzun}, ${D.yer[st.i]}`; history.replaceState(null, '', '?' + new URLSearchParams({ y: st.y, il: sl[st.i], ...(st.g !== 'TX30' && { g: st.g }) })); im = null; ciz();
  }
  $('soru').addEventListener('submit', e => e.preventDefault());
  $('yil').addEventListener('change', e => { st.y = +e.target.value; guncelle(); }); $('il').addEventListener('change', e => { st.i = +e.target.value; guncelle(); });
  $('kiyas').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.g = b.dataset.g; guncelle(); $('kiyas').querySelector(`[data-g=${st.g}]`).focus(); } });
  const c = $('c'), n = Y1 - Y0 + 1, git = i => { im = i == null ? null : Math.max(0, Math.min(n - 1, i)); ciz(); };
  c.addEventListener('pointermove', e => { const r = c.getBoundingClientRect(); git(Math.floor((e.clientX - r.left - 38) / (r.width - 44) * n)); }); c.addEventListener('pointerleave', () => git(null)); c.addEventListener('blur', () => git(null));
  c.addEventListener('keydown', e => { const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); git((im ?? n - 1) + d); } });
  $('kopya').addEventListener('click', async () => { try { await navigator.clipboard.writeText(location.href); $('kopya').textContent = 'Kopyalandı'; } catch { $('kopya').textContent = 'Adres çubuğundan kopyalayın'; } setTimeout(() => { $('kopya').textContent = 'Bağlantıyı kopyala'; }, 2500); });
  $('metin').innerHTML = [`Tek bir yıl rastgele sıcak ya da serin olabilir. Bu yüzden doğduğun yıl değil, ilk on yılın ile son on yıl karşılaştırılır. Bu iki dönem çakışmasın diye liste ${SONY} yılında biter.`,
    'Değerler ilin bütün alanının ortalamasıdır; dağlar ve kıyılar birlikte sayılır. Şehir merkezi bundan daha sıcak ya da serin olabilir.',
    'Sıcak gün sayısı istasyonlarda çoğu yerde daha yüksektir, don günü ise daha düşüktür. İki dönem arasındaki fark, sayıların kendisinden daha güvenilirdir.',
    `${GUVEN} öncesinin verisi daha belirsizdir; o yıllarda doğanlar için karşılaştırma daha az kesindir.`, 'Veri, istasyon ölçümü değil ERA5-Land yeniden analizidir.'].map(x => `<p>${x}</p>`).join('');
  new ResizeObserver(() => { const w = Math.round(c.clientWidth); if (w !== W) { W = w; ciz(); } }).observe(c); W = Math.round(c.clientWidth); guncelle(); document.body.dataset.hazir = '1';
})();
