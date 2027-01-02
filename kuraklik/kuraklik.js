// Kuraklık sayfası. Bütün sayılar ve cümleler veri/kuraklik/ paketinden üretilir (yazan: tubitak-era5-drive ia/drought/build.py).
import * as core from '../v2/js/core.js?v=5';
import { RAMPS } from '../v2/js/colors.js?v=5';
import { createMap } from '../v2/js/map.js?v=9';
import { loadPacked, supported } from '../v2/js/paket.js?v=2';

const $ = id => document.getElementById(id), KOK = new URL('../', import.meta.url).href, SPEI = new URLSearchParams(location.search).get('g') === 'spei', VERI = KOK + (SPEI ? 'veri/kuraklik-spei/' : 'veri/kuraklik/'), AD = SPEI ? 'SPEI' : 'SPI', MISS = core.MISSING;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const D = RAMPS.divP, RENK = [D[1], D[2], D[3], '#f4f4ee', D[6], D[7], D[8]], BOS = '#bcc4c5';
const SINIF = ['aşırı kurak', 'şiddetli kurak', 'orta kurak', 'normale yakın', ...(SPEI ? ['orta nemli', 'çok nemli', 'aşırı nemli'] : ['orta yağışlı', 'çok yağışlı', 'aşırı yağışlı'])];
const GUVEN = 1979; // ay ay kuraklık bu yıldan sonra GPCC ile belirgin biçimde daha iyi uyuşur (tubitak-era5-drive ia/validation/sonuc/spi_gpcc.csv)
const f = (v, d = 0) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace('-', '−');
const buyuk = s => s.charAt(0).toLocaleUpperCase('tr') + s.slice(1), slug = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z]+/g, '-');
const ek = n => { // %34’ü, %6’sı
  if (n === 0) return 'ı'; if (n % 10) return ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'][n % 10];
  return n === 100 ? 'ü' : ['', 'u', 'si', 'u', 'ı', 'si', 'ı', 'i', 'i', 'ı'][n / 10];
};
const yuzde = v => { const n = Math.round(v); return v > 0 && v < 1 ? '%1’inden azı' : v < 100 && n === 100 ? '%99’undan fazlası' : `%${n}’${ek(n)}`; };
const getJSON = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const getBuf = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); };
function indir(ad, satir) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + satir.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' })); a.download = ad;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// Aylık seri grafiği. Değerler sıfırdan (ya da tabandan) alan olarak çizilir; renk değere göre sınıf sınırlarında değişir.
let gid = 0;
function grafik(host, { gez, sec }) {
  const id = 'k' + (++gid); let m = null, W = 0, im = null;
  const M = { l: 40, r: 8, t: 10, b: 24 };
  function ciz() {
    if (!m || W < 120) return;
    const H = W < 520 ? 210 : 260, n = m.n - m.bas, pw = W - M.l - M.r, ph = H - M.t - M.b, X = i => M.l + (i - m.bas) / n * pw, Y = v => M.t + (m.ust - v) / (m.ust - m.alt) * ph;
    let s = `<svg viewBox="0 0 ${W} ${H}" height="${H}" aria-hidden="true" focusable="false"><defs>`;
    for (const [g, dur] of m.gecis.entries()) { // dur: [[değer, renk]…] yukarıdan aşağıya
      s += `<linearGradient id="${id}${g}" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="${M.t}" y2="${M.t + ph}">`;
      for (const [a, b, c] of dur) s += `<stop offset="${(m.ust - a) / (m.ust - m.alt)}" stop-color="${c}"/><stop offset="${(m.ust - b) / (m.ust - m.alt)}" stop-color="${c}"/>`;
      s += '</linearGradient>';
    }
    s += '</defs>';
    const b0 = m.bas, b1 = Math.min(m.n, (GUVEN - m.y0) * 12);
    if (b1 > b0) s += `<rect x="${X(b0)}" y="${M.t}" width="${X(b1) - X(b0)}" height="${ph}" fill="#e6eaeb"/>`;
    for (const v of m.cizgi) s += `<line x1="${M.l}" x2="${W - M.r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d3dcdf"/><text x="${M.l - 6}" y="${Y(v) + 4}" text-anchor="end">${m.et(v)}</text>`;
    const y0 = Math.floor(m.bas / 12), y1 = Math.ceil(m.n / 12), her = y1 - y0 > 15 ? (W < 520 ? 20 : 10) : W < 520 ? 3 : 1;
    for (let y = y0; y < y1; y++) { const yil = y + m.y0; if (yil % her || y * 12 < m.bas) continue; s += `<text x="${X(y * 12)}" y="${H - 6}" text-anchor="${y * 12 === m.bas ? 'start' : 'middle'}">${yil}</text><line x1="${X(y * 12)}" x2="${X(y * 12)}" y1="${M.t + ph}" y2="${M.t + ph + 4}" stroke="#4a5f6d"/>`; }
    m.dizi.forEach((v, g) => {
      let d = '', ac = false; const t = Y(m.taban).toFixed(1);
      for (let i = m.bas; i < m.n; i++) { const ok = v[i] === v[i] && v[i] != null; if (ok) d += (ac ? 'V' : `M${X(i).toFixed(2)} ${t}V`) + Y(v[i]).toFixed(1) + 'H' + X(i + 1).toFixed(2); else if (ac) d += `V${t}Z`; ac = ok; }
      s += `<path d="${d}${ac ? `V${t}Z` : ''}" fill="url(#${id}${g})"/>`;
    });
    s += `<line x1="${M.l}" x2="${W - M.r}" y1="${Y(m.taban)}" y2="${Y(m.taban)}" stroke="#162e40"/>`;
    const cz = (i, k) => i == null || i < m.bas || i >= m.n ? '' : `<line x1="${X(i + .5)}" x2="${X(i + .5)}" y1="${M.t}" y2="${M.t + ph}" stroke="#162e40" stroke-width="1.2"${k ? ' stroke-dasharray="2 3"' : ''}/>`;
    host.innerHTML = s + cz(m.secili) + (im !== m.secili ? cz(im, 1) : '') + '</svg>';
  }
  const yer = e => { const r = host.getBoundingClientRect(); return Math.max(m.bas, Math.min(m.n - 1, Math.floor(m.bas + (e.clientX - r.left - M.l) / (W - M.l - M.r) * (m.n - m.bas)))); };
  const git = i => { im = i; gez(i); ciz(); };
  host.addEventListener('pointermove', e => m && git(yer(e))); host.addEventListener('pointerleave', () => git(null)); host.addEventListener('blur', () => git(null));
  host.addEventListener('click', e => m && sec(yer(e)));
  host.addEventListener('keydown', e => {
    if (!m) return; const a = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: 12, ArrowDown: -12 }[e.key];
    if (a || e.key === 'Home' || e.key === 'End') { e.preventDefault(); const i = im ?? m.secili; git(e.key === 'Home' ? m.bas : e.key === 'End' ? m.n - 1 : Math.max(m.bas, Math.min(m.n - 1, i + a))); }
    else if ((e.key === 'Enter' || e.key === ' ') && im != null) { e.preventDefault(); sec(im); }
  });
  new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w && w !== W) { W = w; ciz(); } }).observe(host);
  return x => { m = x; W = Math.round(host.clientWidth) || W; ciz(); };
}

(async function main() {
  let meta, cells, prov, geo, iller, tur, il;
  try {
    if (!supported()) throw new Error('DecompressionStream yok');
    meta = await getJSON(VERI + 'meta.json', { cache: 'no-cache' });
    const v = '?v=' + meta.v, guncel = +meta.last.slice(0, 4) > meta.archive_last_year; let cb, pb, ia, ig;
    [cb, pb, geo, iller, tur, ia, ig] = await Promise.all([getBuf(KOK + 'veri/indisler/cells.bin'), getBuf(KOK + 'veri/indisler/province_of_cell.bin'), getJSON(KOK + 'v2/data/geo.json'), getJSON(KOK + 'v2/data/iller.json'), getJSON(VERI + 'turkiye.json' + v), loadPacked(VERI + 'iller.ikz' + v), guncel ? loadPacked(VERI + 'iller_guncel.ikz' + v) : null]);
    cells = core.parseCells(cb); prov = core.parseProvinces(pb, cells.N); il = [new Int16Array(ia), ig && new Int16Array(ig)];
  } catch (e) { console.error(e); $('ozet').textContent = ''; $('bildirim').textContent = 'Kuraklık verisi açılamadı. Sayfayı yenileyin; tarayıcınız eskiyse güncelleyin.'; return; }

  const Y0 = +meta.first.slice(0, 4), SON = (+meta.last.slice(0, 4) - Y0) * 12 + +meta.last.slice(5) - 1, n = SON + 1, ARSIV = (meta.archive_last_year - Y0 + 1) * 12, NIL = iller.length, ADIM = meta.step;
  const TR = core.maskCells(cells), sira = new Int32Array(cells.N).fill(-1); TR.forEach((c, i) => { sira[c] = i; });
  const ilHuc = iller.map(() => []); TR.forEach((c, i) => ilHuc[prov[c]].push(i)); // il → TR sırası (paketteki sütun düzeni)
  const E = meta.classes.map(t => Math.round(t / ADIM)), sinif = q => (q === MISS ? 7 : q <= -E[2] ? 0 : q <= -E[1] ? 1 : q <= -E[0] ? 2 : q < E[0] ? 3 : q < E[1] ? 4 : q < E[2] ? 5 : 6);
  const ayAd = i => AYLAR[i % 12] + ' ' + (Y0 + Math.floor(i / 12)), iso = i => `${Y0 + Math.floor(i / 12)}-${String(i % 12 + 1).padStart(2, '0')}`;
  const donem = i => { const a = i - st.k + 1; return st.k === 1 ? ayAd(i) : (Math.floor(a / 12) === Math.floor(i / 12) ? AYLAR[a % 12] : ayAd(a)) + '–' + ayAd(i); };
  const spi = q => (Math.abs(q) >= Math.round(meta.limit / ADIM) ? `${f(q * ADIM)} ve ${q < 0 ? 'altı' : 'üstü'}` : f(q * ADIM, 2)), kare = c => `<i class="kare" style="background:${c}"></i>`;
  const iller_ = (k, j) => { // ilin bütün serisi (int16)
    const s = meta.scales.indexOf(k) * NIL + j, g = n - ARSIV, o = new Int16Array(n); o.set(il[0].subarray(s * ARSIV, (s + 1) * ARSIV)); if (g > 0) o.set(il[1].subarray(s * g, (s + 1) * g), ARSIV); return o;
  };
  const q = new URLSearchParams(location.search), slugs = iller.map(x => slug(x.ad)), mt = /^(\d{4})-(\d\d)$/.exec(q.get('t') || '');
  const st = { k: meta.scales.includes(+q.get('k')) ? +q.get('k') : 3, i: SON, il: Math.max(0, slugs.indexOf('ankara')), c: -1, tik: 'il', ara: 0 };
  if (mt && +mt[2] >= 1 && +mt[2] <= 12) st.i = Math.max(0, Math.min(SON, (+mt[1] - Y0) * 12 + +mt[2] - 1));
  if (slugs.includes(q.get('il'))) st.il = slugs.indexOf(q.get('il'));
  if (q.get('h') && sira[+q.get('h')] >= 0) { st.c = +q.get('h'); st.il = prov[st.c]; st.tik = 'hucre'; }

  // ---- paket okuma ----
  const bellek = new Map(), al = u => { if (!bellek.has(u)) { const p = loadPacked(VERI + u + '?v=' + meta.v).then(b => new Int16Array(b)); p.catch(() => bellek.delete(u)); bellek.set(u, p); if (bellek.size > 60) bellek.delete(bellek.keys().next().value); } return bellek.get(u); };
  const yilDosya = (k, i) => al(`harita/${k}_${Y0 + Math.floor(i / 12)}.ikz`);
  async function hucreSeri(k, c) {
    const j = prov[c], o = new Int16Array(n), s = ilHuc[j].indexOf(sira[c]), [a, g] = await Promise.all([al(`hucre/${k}_${String(j).padStart(2, '0')}.ikz`), n > ARSIV ? yilDosya(k, SON) : null]);
    o.set(a.subarray(s * ARSIV, (s + 1) * ARSIV)); for (let i = ARSIV; i < n; i++) o[i] = g[(i - ARSIV) * TR.length + sira[c]]; return o;
  }

  // ---- harita ----
  const cls = new Uint8Array(cells.N).fill(255), palet = [...RENK, BOS]; let deger = null, bosVar = false;
  const harita = createMap($('map'), {
    geo, cells, reliefUrl: KOK + 'v2/assets/relief.webp', labels: iller.map((x, r) => ({ name: x.ad, lon: x.lon, lat: x.lat, rank: ['İstanbul', 'Ankara', 'İzmir', 'Konya', 'Antalya', 'Adana', 'Erzurum', 'Van', 'Diyarbakır', 'Samsun', 'Trabzon', 'Sivas', 'Bursa', 'Kars', 'Şanlıurfa', 'Kayseri', 'Eskişehir', 'Gaziantep'].indexOf(x.ad) + 1 || 40 + r })).sort((a, b) => a.rank - b.rank),
    tipText: c => iller[prov[c]].ad + ': ' + (deger && deger[c] !== MISS ? `${SINIF[cls[c]]} (${spi(deger[c])})` : bosYazi()),
    onPick: c => { st.il = prov[c]; st.c = st.tik === 'hucre' ? c : -1; secimDegisti(); },
    onNudge: (dx, dy) => { if (st.c < 0) return; const x = cells.ix[st.c] + dx, y = cells.iy[st.c] + dy, c = x < 0 || y < 0 || x >= core.GRID.nlon || y >= core.GRID.nlat ? -1 : cells.grid[y * core.GRID.nlon + x]; if (c >= 0 && cells.mask[c]) { st.c = c; st.il = prov[c]; secimDegisti(); } },
  });
  const erken = () => st.i < st.k - 1, bosYazi = () => (erken() ? `veri ${Y0} yılında başlıyor` : 'kuru mevsim');

  // ---- yazılar ----
  const T = () => tur[st.k];
  function durum() {
    const kurak = T().kurak[st.i], gec = T().gecerli[st.i], ay = ayAd(st.i);
    if (kurak == null) { $('baslik').textContent = ay; $('ozet').textContent = erken() ? `Seri ${ayAd(0)} ayında başladığı için ${st.k} aylık değer henüz hesaplanamıyor.` : 'Bu ay bütün ülke kuru mevsimde.'; }
    else {
      $('baslik').textContent = `${ay}: ` + (kurak === 0 ? 'Türkiye’de kurak alan yok denecek kadar az' : (gec < 99.5 ? 'değerlendirilen alanın ' : 'Türkiye’nin ') + `${yuzde(kurak)} kurak`);
      const s = T().siddetli[st.i];
      $('ozet').textContent = `${donem(st.i)} ${SPEI ? 'döneminde yağış ile buharlaşma talebinin farkı' : 'yağışı'}, aynı ${st.k === 1 ? 'ayın' : 'ayların'} ${meta.reference.join('–')} değerleriyle karşılaştırıldı.` + (s >= 1 ? ` Alanın ${yuzde(s)} şiddetli ya da aşırı kurak.` : '') + (gec < 99.5 ? ` Bu dönem zaten kuru geçen yerler (alanın ${yuzde(100 - gec)}) hesaba katılmadı.` : '');
    }
    const L = iller.map((x, j) => ({ j, ad: x.ad, q: iller_(st.k, j)[st.i] })).filter(x => x.q !== MISS).sort((a, b) => a.q - b.q || a.ad.localeCompare(b.ad, 'tr')), kr = L.filter(x => x.q <= -E[0]), say = 10;
    $('ilBas').hidden = !L.length; $('ilBas').textContent = kr.length ? `Kurak iller: ${kr.length}` : 'Kurak il yok'; const G = kr.length ? kr.slice(0, say) : L.slice(0, 3);
    $('iller').innerHTML = G.map(x => `<li><button type="button" data-il="${x.j}">${kare(RENK[sinif(x.q)])}<span>${x.ad}</span><span>${SINIF[sinif(x.q)]}, ${spi(x.q)}</span></button></li>`).join('');
    $('not').textContent = !L.length ? '' : (kr.length > say ? `${kr.length - say} kurak il daha var; tamamı aşağıdaki tabloda. ` : kr.length ? '' : 'Listede en düşük değerli üç il var. ') + (st.i === SON ? 'Son ayların verisi ön üründür, sonradan az değişebilir.' : st.i < (GUVEN - Y0) * 12 ? '1979 öncesinin yağış verisi daha belirsizdir.' : '');
    $('tablo').querySelector('.tscroll').innerHTML = `<table><thead><tr><th scope="col">İl</th><th scope="col">${AD}</th><th scope="col">Durum</th></tr></thead><tbody>` + [...L, ...iller.map((x, j) => ({ j, ad: x.ad })).filter(x => !L.some(y => y.j === x.j))].map(x => `<tr><td>${x.ad}</td><td>${x.q == null ? '–' : spi(x.q)}</td><td>${x.q == null ? bosYazi() : SINIF[sinif(x.q)]}</td></tr>`).join('') + '</tbody></table>';
    $('p-tr').textContent = `Son ${st.k} ayın ${SPEI ? 'yağış ve buharlaşma dengesine' : 'yağışına'} göre kurak alanın payı. Koyu renkler şiddetli ve aşırı kurak alanı gösterir.`;
  }
  const oku2 = i => { const t = T(), k = t.kurak[i]; $('ro2').innerHTML = `<b>${ayAd(i)}</b> · ` + (k == null ? 'değer yok' : `kurak %${f(k, 1)}, bunun içinde şiddetli %${f(t.siddetli[i], 1)}, aşırı %${f(t.asiri[i], 1)}`); };
  let S = null, sAd = '';
  const oku1 = i => { $('ro1').innerHTML = S ? `<b>${ayAd(i)}</b> · ` + (S[i] === MISS ? (i < st.k - 1 ? `veri ${Y0} yılında başlıyor` : 'kuru mevsim, değer yok') : `${SINIF[sinif(S[i])]} (${spi(S[i])})`) : ''; };
  const g1 = grafik($('c1'), { gez: i => oku1(i ?? st.i), sec: i => ayaGit(i) }), g2 = grafik($('c2'), { gez: i => oku2(i ?? st.i), sec: i => ayaGit(i) });
  const bas = () => (st.ara ? Math.max(0, n - st.ara * 12) : 0), R = i => RENK[i], C = meta.classes, lim = meta.limit;
  function golge() { const y = bas() >= (GUVEN - Y0) * 12; $('golge1').hidden = $('golge2').hidden = y; }
  function grafik1() {
    golge();
    if (!S) return; const v = Float32Array.from(S, x => (x === MISS ? NaN : x * ADIM));
    g1({ n, bas: bas(), y0: Y0, ust: lim, alt: -lim, taban: 0, cizgi: [-3, -2, -1, 0, 1, 2, 3], et: x => f(x), secili: st.i, dizi: [v], gecis: [[[lim, C[2], R(6)], [C[2], C[1], R(5)], [C[1], C[0], R(4)], [C[0], -C[0], '#b4bfc2'], [-C[0], -C[1], R(2)], [-C[1], -C[2], R(1)], [-C[2], -lim, R(0)]]] }); oku1(st.i);
  }
  function grafik2() { const t = T(), duz = c => [[100, 0, c]]; g2({ n, bas: bas(), y0: Y0, ust: 100, alt: 0, taban: 0, cizgi: [0, 25, 50, 75, 100], et: x => '%' + x, secili: st.i, dizi: [t.kurak, t.siddetli, t.asiri], gecis: [duz(R(2)), duz(R(1)), duz(R(0))] }); oku2(st.i); }

  // ---- durum değişimleri ----
  let hNo = 0, sNo = 0;
  async function haritaYukle() {
    const no = ++hNo; $('png').disabled = true;
    let a; try { a = await yilDosya(st.k, st.i); } catch (e) { console.error(e); if (no === hNo) { cls.fill(255); harita.setLayer({ cls, palette: palet }); $('bildirim').textContent = 'Bu ayın haritası yüklenemedi. Yeniden deneyin.'; } return; }
    if (no !== hNo) return; $('bildirim').textContent = '';
    deger = new Int16Array(cells.N).fill(MISS); const o = st.i % 12 * TR.length; bosVar = false;
    TR.forEach((c, j) => { deger[c] = a[o + j]; cls[c] = sinif(a[o + j]); if (cls[c] === 7) bosVar = true; });
    harita.setLayer({ cls, palette: palet }); $('png').disabled = erken();
    $('lej').innerHTML = SINIF.map((s, i) => `<li>${kare(RENK[i])}${buyuk(s)}</li>`).join('') + (bosVar ? `<li>${kare(BOS)}${buyuk(bosYazi())}</li>` : ''); document.body.dataset.hazir = `${st.k}_${iso(st.i)}`;
  }
  async function seriYukle() {
    const no = ++sNo, k = st.k, c = st.c; let s;
    try { s = c >= 0 ? await hucreSeri(k, c) : iller_(k, st.il); } catch (e) { console.error(e); if (no === sNo) $('bildirim').textContent = 'Hücre serisi yüklenemedi. Yeniden deneyin.'; return; }
    if (no !== sNo) return; S = s; const ad = iller[st.il].ad; sAd = c >= 0 ? `${slugs[st.il]}_${cells.lat[c].toFixed(1)}K_${cells.lon[c].toFixed(1)}D` : slugs[st.il];
    $('h-seri').textContent = c >= 0 ? `${ad} ilinde seçilen hücre` : ad;
    let en = -1; for (let i = k - 1; i < n; i++) if (S[i] !== MISS && (en < 0 || S[i] < S[en])) en = i;
    $('p-seri').textContent = (c >= 0 ? `${f(cells.lat[c], 1)}° K, ${f(cells.lon[c], 1)}° D. ` : '') + `Son ${k} ayın ${SPEI ? 'yağış ve buharlaşma dengesi' : 'yağış durumu'}, ${Y0}’den bugüne. ` + (S[en] * ADIM <= -meta.limit ? `Ölçeğin alt sınırına (${f(-meta.limit)}) en son ${donem(S.lastIndexOf(S[en]))} döneminde indi.` : `${Y0}’den bu yana en kurak dönem: ${donem(en)} (${spi(S[en])}).`);
    $('c1').setAttribute('aria-label', `${$('h-seri').textContent}, aylık kuraklık grafiği. Sol ve sağ ok bir ay, yukarı ve aşağı ok bir yıl kaydırır; Enter o ayı haritada açar.`); grafik1();
  }
  function adres() { const p = new URLSearchParams({ ...(SPEI && { g: 'spei' }), k: st.k }); if (st.i !== SON) p.set('t', iso(st.i)); if (st.c >= 0) p.set('h', st.c); else p.set('il', slugs[st.il]); history.replaceState(null, '', '?' + p); SPEI ? p.delete('g') : p.set('g', 'spei'); $(SPEI ? 'gSpi' : 'gSpei').href = '?' + p; }
  function esitle() {
    document.querySelectorAll('#olcek button').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.k === st.k)));
    document.querySelectorAll('[data-tik]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tik === st.tik)));
    document.querySelectorAll('[data-ara]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.ara === st.ara)));
    $('yil').value = Math.floor(st.i / 12); [...$('ay').options].forEach((o, m) => { o.disabled = Math.floor(st.i / 12) * 12 + m > SON; }); $('ay').value = st.i % 12;
    $('once').disabled = st.i === 0; $('sonra').disabled = $('enson').disabled = st.i === SON; $('il').value = st.il; adres();
  }
  const ayaGit = i => { st.i = Math.max(0, Math.min(SON, i)); esitle(); durum(); grafik1(); grafik2(); return haritaYukle(); };
  function secimDegisti() { esitle(); harita.setSelected(st.c, st.c >= 0 ? -1 : st.il); if (st.c >= 0) harita.flyTo(cells.lon[st.c], cells.lat[st.c]); return seriYukle(); }

  // ---- denetimler ----
  $(SPEI ? 'gSpei' : 'gSpi').setAttribute('aria-current', 'true'); if (SPEI) $('etOlcek').textContent = 'Dönem';
  $('olcek').innerHTML = meta.scales.map(k => `<button type="button" data-k="${k}">${k} ay</button>`).join('');
  $('ay').innerHTML = AYLAR.map((a, m) => `<option value="${m}">${a}</option>`).join('');
  for (let y = Math.floor(SON / 12); y >= 0; y--) $('yil').add(new Option(Y0 + y, y));
  iller.forEach((x, j) => $('il').add(new Option(x.ad, j)));
  $('olcek').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.k = +b.dataset.k; ayaGit(st.i); seriYukle(); } });
  $('ay').addEventListener('change', e => ayaGit(Math.floor(st.i / 12) * 12 + +e.target.value)); $('yil').addEventListener('change', e => ayaGit(+e.target.value * 12 + st.i % 12));
  $('once').addEventListener('click', () => ayaGit(st.i - 1)); $('sonra').addEventListener('click', () => ayaGit(st.i + 1)); $('enson').addEventListener('click', () => { ayaGit(SON); $('once').focus(); });
  $('il').addEventListener('change', e => { st.il = +e.target.value; st.c = -1; st.tik = 'il'; secimDegisti(); });
  $('iller').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.il = +b.dataset.il; st.c = -1; st.tik = 'il'; secimDegisti(); } });
  document.querySelectorAll('[data-tik]').forEach(b => b.addEventListener('click', () => { st.tik = b.dataset.tik; if (st.tik === 'il') st.c = -1; else if (st.c < 0) st.c = core.cellAt(cells, iller[st.il].lon, iller[st.il].lat); if (st.c >= 0 && sira[st.c] < 0) st.c = TR[ilHuc[st.il][0]]; if (st.c >= 0) st.il = prov[st.c]; secimDegisti(); }));
  document.querySelectorAll('[data-ara]').forEach(b => b.addEventListener('click', () => { st.ara = +b.dataset.ara; esitle(); grafik1(); grafik2(); }));
  const kaynak = '# Kaynak: ERA5-Land (Copernicus), iklimanaliz.com.tr; ' + AD + ', referans ' + meta.reference.join('-'), nokta = x => (x === MISS ? '' : (x * ADIM).toFixed(2));
  $('csvSeri').addEventListener('click', () => S && indir(`iklimanaliz_${SPEI ? 'spei_' : ''}kuraklik_${sAd}_${st.k}ay.csv`, [kaynak, `ay,${AD.toLowerCase()}_` + st.k, ...Array.from(S, (x, i) => iso(i) + ',' + nokta(x))]));
  $('csvTr').addEventListener('click', () => { const t = T(), b = x => (x == null ? '' : x); indir(`iklimanaliz_${SPEI ? 'spei_' : ''}kurak_alan_${st.k}ay.csv`, [kaynak, 'ay,kurak_yuzde,siddetli_yuzde,asiri_yuzde,degerlendirilen_alan_yuzde', ...t.kurak.map((x, i) => [iso(i), b(x), b(t.siddetli[i]), b(t.asiri[i]), t.gecerli[i]].join(','))]); });
  $('csvIl').addEventListener('click', () => indir(`iklimanaliz_${SPEI ? 'spei_' : ''}kuraklik_iller_${st.k}ay_${iso(st.i)}.csv`, [kaynak, `il,${AD.toLowerCase()}_` + st.k + ',durum', ...iller.map((x, j) => { const v = iller_(st.k, j)[st.i]; return [x.ad, nokta(v), v === MISS ? '' : SINIF[sinif(v)]].join(','); })]));
  $('png').addEventListener('click', async () => {
    $('png').disabled = true; const k = T().kurak[st.i];
    try {
      await (await import('../v2/js/png.js?v=3')).indir({ baslik: `Kuraklık durumu, son ${st.k} ay: ${donem(st.i)}`, alt: `${SPEI ? 'Yağış eksi buharlaşma talebinin' : 'Yağışın'} ${meta.reference.join('–')} dönemine göre durumu (${AD}). ` + (k ? `Alanın ${yuzde(k)} kurak.` : 'Kurak alan yok denecek kadar az.'), dikkat: st.i < (GUVEN - Y0) * 12 ? '1979 öncesinin yağış verisi daha belirsizdir.' : '', birim: AD, palette: RENK, edges: [...C.map(x => -x).reverse(), ...C].map(x => f(x, 1)), katman: { cls: cls.slice(), palette: palet }, bos: bosVar ? buyuk(bosYazi()) : '', bosRenk: BOS, soluk: '',
        uyari: 'Eksi değerler kurak, artı değerler ' + (SPEI ? 'nemli.' : 'yağışlı.'), kaynak: 'ERA5-Land, Copernicus · iklimanaliz.com.tr · Sınırlar: Natural Earth', dosya: `iklimanaliz_${SPEI ? 'spei_' : ''}kuraklik_${st.k}ay_${iso(st.i)}.png` }, harita);
    } catch (e) { console.error(e); $('bildirim').textContent = 'Görsel hazırlanamadı. Yeniden deneyin.'; }
    $('png').disabled = false;
  });

  $('okuMetin').innerHTML = (SPEI ? [`Harita, son 1, 3, 6, 12 ya da 24 ayda düşen yağıştan havanın buharlaşma talebi çıkarıldığında kalan farkın, o yer ve o mevsim için ne kadar olağan dışı olduğunu gösterir. Eksi değer olağandan kuru, artı değer olağandan nemli demektir.`,
    'Yağış normal olsa bile sıcak, güneşli, rüzgârlı ya da kuru havalı bir dönem burada kurak görünebilir. Yalnız yağışa bakan haritayla farkı budur.',
    'Buharlaşma talebi gerçekleşen buharlaşma değildir: iyi sulanan bir çimin kaybedeceği sudur. Toprak kuruysa gerçek kayıp daha azdır, bu yüzden uzun süreli eğilimler kuraklaşmayı olduğundan büyük gösterebilir.',
    'Veri, istasyon ölçümü değil ERA5-Land yeniden analizidir.',
    'Yöntem: Standartlaştırılmış Yağış-Evapotranspirasyon İndisi, SPEI (<a href="https://doi.org/10.1175/2009JCLI2909.1">Vicente-Serrano vd. 2010</a>, <a href="https://doi.org/10.1002/joc.3887">Beguería vd. 2014</a>); talep FAO-56 Penman-Monteith ile günlük hesaplandı.'] : [`Harita, son 1, 3, 6, 12 ya da 24 ayda düşen yağışın o yer ve o mevsim için ne kadar olağan dışı olduğunu gösterir. Eksi değer olağandan kuru, artı değer olağandan yağışlı demektir. Kısa dönemler tarım, uzun dönemler su kaynakları için daha anlamlıdır.`,
    `Zaten çok az yağış düşen mevsimlerde birkaç milimetrelik fark büyük görünür; ${meta.reference.join('–')} ortalaması ayda ${meta.dry_mm_per_month} mm’nin altında kalan dönemler bu yüzden gri bırakıldı.`,
    'Bu hesap yalnız yağışa bakar. Sıcağın artırdığı buharlaşma talebi için yukarıdan “Yağış ve buharlaşma” seçilebilir.',
    'Yağış, istasyon ölçümü değil ERA5-Land yeniden analizidir.',
    'Yöntem: Standartlaştırılmış Yağış İndisi, SPI (McKee vd. 1993; sıfır yağış için <a href="https://doi.org/10.1002/joc.4267">Stagge vd. 2015</a>).']).map(x => `<p>${x}</p>`).join('');
  const ar = (a, b) => `${f(a, 1)} ile ${f(b, 1)}`; $('sinif').innerHTML = [`${f(-C[2], 1)} ve altı`, ar(-C[2], -C[1]), ar(-C[1], -C[0]), ar(-C[0], C[0]), ar(C[0], C[1]), ar(C[1], C[2]), `${f(C[2], 1)} ve üstü`].map((a, i) => `<li>${kare(RENK[i])}<span>${buyuk(SINIF[i])}</span><span>${a}</span></li>`).join('');
  $('c2').setAttribute('aria-label', 'Türkiye’de kurak alanın payı, aylık. Sol ve sağ ok bir ay, yukarı ve aşağı ok bir yıl kaydırır; Enter o ayı haritada açar.');
  await Promise.all([ayaGit(st.i), secimDegisti()]);
})();
