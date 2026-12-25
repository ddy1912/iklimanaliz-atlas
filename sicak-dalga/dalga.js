// Sıcak hava dalgaları sayfası. Veri: veri/dalga/arsiv.json (kapanmış yıllar), guncel.json (arşivden sonraki yıllar, her gece yenilenir),
// harita/<yıl>.ikz (olay başına üç satır: şiddet 0,01; gün; en yüksek sıcaklık 0,1 °C; yalnız dalga seçilince iner).
import { parseCells, parseProvinces } from '../v2/js/core.js?v=5';
import { classify } from '../v2/js/colors.js?v=5';

const $ = id => document.getElementById(id), KOK = new URL('../', import.meta.url), V = new URL('veri/dalga/', KOK);
const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const AYK = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'], BAS = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335, 366];
const f = (v, d = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const p = s => ({ y: +s.slice(0, 4), m: +s.slice(5, 7), d: +s.slice(8, 10) }), gunNo = s => { const t = p(s); return BAS[t.m - 1] + t.d - 1; }; // artık yıl takvimi
const gun = (s, yil = true) => { const t = p(s); return `${t.d} ${AY[t.m - 1]}${yil ? ' ' + t.y : ''}`; };
const aralik = (a, b, yil = true) => { const s = p(a), t = p(b); return s.m === t.m && s.y === t.y ? `${s.d}–${gun(b, yil)}` : `${gun(a, yil && s.y !== t.y)} – ${gun(b, yil)}`; };
const ort = a => a.reduce((x, y) => x + y, 0) / a.length;
// çizelge: şiddet sınıfları (Türkiye geneli) ve harita sınıfları (hücre); sabit oldukları için dalgalar birbiriyle karşılaştırılabilir
const RENK = ['#eac79f', '#f0a45c', '#e4702c', '#c4331d', '#8c0f22', '#45000f'], SINIR = [.5, 1, 2, 4, 8];
const YOR = ['#ffffcc', '#ffeda0', '#fed976', '#feb24c', '#fd8d3c', '#fc4e2a', '#e31a1c', '#bd0026', '#800026'];
const KATMAN = [
  { ad: 'Şiddet', baslik: 'Şiddet (HWMId’ye dayalı), dalga boyunca toplam', birim: 'puan', olcek: .01, d: 1, e: [1, 2, 4, 6, 9, 12, 16, 22], metin: v => 'şiddet ' + f(v), dosya: 'siddet' },
  { ad: 'Gün sayısı', baslik: 'Dalga içinde geçen gün', birim: 'gün', olcek: 1, d: 0, e: [4, 6, 8, 10, 12, 15, 18, 22], metin: v => v + ' gün', dosya: 'gun' },
  { ad: 'En yüksek sıcaklık', baslik: 'Dalga günlerinin en yüksek sıcaklığı (°C)', birim: '°C', olcek: .1, d: 0, e: [20, 24, 28, 32, 35, 38, 41, 44], metin: v => f(v) + ' °C', dosya: 'sicaklik' },
];
const sinif = v => { let k = 0; while (k < SINIR.length && v >= SINIR[k]) k++; return k; };
let D, st = { id: null, k: 0, il: -1 }, uzer = -1, harita = null, istek = 0;

const json = async (n, o) => { const r = await fetch(new URL(n, V), o); if (!r.ok) throw new Error(n + ' ' + r.status); return r.json(); };
async function yukle() {
  const [a, g] = await Promise.all([json('arsiv.json', { cache: 'no-cache' }), json('guncel.json', { cache: 'no-cache' })]);
  const yeni = g.olaylar.filter(o => o.yil > a.son_yil).map(o => ({ ...o, kesinDegil: true })); // yıllık bakımda arşive giren yıl iki kez sayılmaz
  const O = [...a.olaylar, ...yeni].sort((x, y) => (x.bas + x.bit < y.bas + y.bit ? -1 : 1));
  const sirali = [...O].sort((x, y) => y.siddet - x.siddet); sirali.forEach((o, i) => { o.sira = i + 1; });
  // harita dosyasındaki sıra, paketteki sıradır
  for (const L of [a.olaylar, yeni]) { const n = {}; for (const o of L) { o.satir = n[o.yil] = (n[o.yil] ?? -1) + 1; } }
  const Y = [...a.yillik, ...g.yillik.filter(y => y.yil > a.son_yil)];
  return { a, g, O, sirali, Y, iller: a.iller, no: new Map(O.map((o, i) => [o.id, i])), sonYil: Y[Y.length - 1].yil };
}
const im = o => (o.suruyor ? '<span class="im">sürüyor</span>' : '') + (o.kesinDegil ? '<span class="im">henüz kesin değil</span>' : '');
const imMetin = o => (o.suruyor ? ', sürüyor' : '') + (o.kesinDegil ? ', henüz kesin değil' : '');

// ---------- üst bölüm ----------
function ust() {
  const { O, sirali, Y, a, g } = D, e = sirali[0], e2 = sirali[1], b = +g.son_gun.slice(5, 7) < 5 && !Y[Y.length - 1].sayi ? Y[Y.length - 2] : Y[Y.length - 1],   // mayısa kadar son biten mevsim
    s = O.filter(o => o.suruyor), son = O[O.length - 1];
  $('giris').textContent = `${a.ilk_yil}’den bugüne Mayıs–Eylül döneminde ${O.length} sıcak hava dalgası yaşandı. En şiddetli ikisi ${aralik(e.bas, e.bit)} ve ${aralik(e2.bas, e2.bit)} dalgaları${e.kesinDegil || e2.kesinDegil ? ' (henüz kesin değil)' : ''}.`;
  $('guncel').textContent = `Her gece güncellenir, veri birkaç gün geriden gelir. Son veri günü: ${gun(g.son_gun)}. ${a.son_yil + 1 === D.sonYil ? D.sonYil : `${a.son_yil + 1}–${D.sonYil}`} değerleri henüz kesin değildir.`;
  const n = Y.filter(y => y.yil >= 1991 && y.yil <= 2020).map(y => y.gun), tam = Y.filter(y => y.yil <= a.son_yil), s10 = tam.slice(-10), i10 = tam.slice(0, 10);
  const k = [
    ['En şiddetli iki dalga', `${e.yil}, ${e2.yil}`, '', `Şiddet ${f(e.siddet)} ve ${f(e2.siddet)}. Aradaki sıra, dalganın sınırının nasıl çizildiğine bağlı.`],
    [`${b.yil} yılında`, b.sayi, 'dalga', `Toplam ${b.gun} gün${b.yil > a.son_yil ? '; henüz kesin değil' : ''}. 1991–2020 ortalaması yılda ${f(ort(n), 0)} gün.`],
    ['Son veri gününde', s.length ? 'Sürüyor' : 'Dalga yok', '', s.length ? s.map(o => `${gun(o.bas, false)} tarihinde başladı.`).join(' ') : `Son dalga ${gun(son.bit)} tarihinde bitti.`],
    [`Yılda dalga günü, ${s10[0].yil}–${s10[9].yil}`, f(ort(s10.map(y => y.gun)), 0), 'gün', `${i10[0].yil}–${i10[9].yil} ortalaması ${f(ort(i10.map(y => y.gun)), 0)} gün.`],
  ];
  $('anahtar').innerHTML = k.map(c => `<div><dt>${c[0]}</dt><dd>${c[1]}${c[2] ? `<span class="u">${c[2]}</span>` : ''}<small>${c[3]}</small></dd></div>`).join('');
}

// ---------- zaman çizelgesi ----------
const NS = 'http://www.w3.org/2000/svg';
const el = (n, at, par, t) => { const e = document.createElementNS(NS, n); for (const k in at) e.setAttribute(k, at[k]); if (t !== undefined) e.textContent = t; par && par.append(e); return e; };
let C = null;
function cizelge() {
  const host = $('cizelge'), W = Math.max(280, host.clientWidth), dar = W < 560, rh = dar ? 9 : 10, y0 = D.a.ilk_yil, ny = D.sonYil - y0 + 1, m = { l: 36, r: 6, t: 20, b: 6 }, H = m.t + ny * rh + m.b;
  const g0 = Math.min(BAS[4], ...D.O.map(o => gunNo(o.bas))) - 2, g1 = Math.max(BAS[9], ...D.O.map(o => gunNo(o.bit) + 1)) + 2;
  const X = g => m.l + (g - g0) / (g1 - g0) * (W - m.l - m.r), Yp = y => m.t + (y - y0) * rh;
  host.textContent = ''; const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true' }, host);
  for (let k = 0; k < 12; k++) { const a = Math.max(BAS[k], g0), b = Math.min(BAS[k + 1], g1); if (b <= a) continue; if (BAS[k] > g0) el('line', { x1: X(BAS[k]), x2: X(BAS[k]), y1: m.t, y2: H - m.b, class: 'grid' }, svg); if (X(b) - X(a) > 30) el('text', { x: (X(a) + X(b)) / 2, y: 13, 'text-anchor': 'middle' }, svg, dar ? AYK[k] : AY[k]); }
  for (let y = y0; y <= D.sonYil; y++) if (y % 10 === 0) { el('text', { x: m.l - 6, y: Yp(y) + rh / 2 + 4, 'text-anchor': 'end' }, svg, y); el('line', { x1: m.l, x2: W - m.r, y1: Yp(y) - .5, y2: Yp(y) - .5, class: 'satir' }, svg); }
  const kutu = [], yil = new Map(); D.O.forEach((o, i) => { if (!yil.has(o.yil)) yil.set(o.yil, []); yil.get(o.yil).push(i); });
  for (const L of yil.values()) { // aynı günlere denk gelen dalgalar (ülkenin ayrı bölgeleri) satır içinde alt alta
    const uc = [], serit = L.map(i => { const o = D.O[i]; let k = uc.findIndex(b => b < o.bas); if (k < 0) k = uc.length; uc[k] = o.bit; return k; });
    L.forEach((i, j) => {
      const o = D.O[i], ust = L.filter(q => D.O[q].bas <= o.bit && D.O[q].bit >= o.bas), n = Math.max(...ust.map(q => serit[L.indexOf(q)])) + 1, h0 = (rh - 1) / n, k = sinif(o.siddet), h = Math.max(2, Math.min(h0 - (n > 1 ? .6 : 0), 3 + k * (rh - 4) / 5));
      const b = { x: X(gunNo(o.bas)), w: Math.max(2, X(gunNo(o.bit) + 1) - X(gunNo(o.bas)) - .6), y: Yp(o.yil) + h0 * serit[j] + (h0 - h) / 2, h }; kutu[i] = b;
      el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: RENK[k] }, svg);
    });
  }
  C = { X, kutu, W, rh, m, y0, g0, g1, yil, uz: el('rect', { class: 'uzer', visibility: 'hidden' }, svg), sec: el('rect', { class: 'sec', visibility: 'hidden' }, svg) };
  $('cizelgeKey').innerHTML = '<span>Şiddet puanı</span>' + RENK.map((c, i) => `<span class="k"><i class="kutu" style="background:${c};height:${3 + i * 1.4}px"></i>${i === 0 ? f(SINIR[0]) + ' altı' : i === RENK.length - 1 ? f(SINIR[i - 1], 0) + ' ve üstü' : `${f(SINIR[i - 1], SINIR[i - 1] % 1 ? 1 : 0)}–${f(SINIR[i], SINIR[i] % 1 ? 1 : 0)}`}</span>`).join('');
  isaret(); goster(uzer >= 0 ? uzer : D.no.get(st.id));
}
const cerceve = (r, i) => { if (!(i >= 0)) return r.setAttribute('visibility', 'hidden'); const b = C.kutu[i]; for (const [k, v] of Object.entries({ x: b.x - 2, y: b.y - 2, width: b.w + 4, height: b.h + 4, visibility: 'visible' })) r.setAttribute(k, v); };
const isaret = () => C && cerceve(C.sec, D.no.get(st.id));
function goster(i, sesli) { uzer = i; if (!(i >= 0)) return; const o = D.O[i]; cerceve(C.uz, i); const r = $('ro'); if (sesli) r.setAttribute('role', 'status'); else r.removeAttribute('role'); r.innerHTML = `<b>${aralik(o.bas, o.bit)}</b>: ${o.sure} gün, şiddet ${f(o.siddet)} (${D.O.length} dalga içinde ${o.sira}.)${imMetin(o)}`; }
function bul(e) { // en yakın dalga
  const r = $('cizelge').getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let iyi = -1, u = e.pointerType === 'mouse' ? 14 : 24;
  C.kutu.forEach((b, i) => { const d = Math.hypot(Math.max(b.x - x, 0, x - b.x - b.w), 1.4 * Math.max(b.y - y, 0, y - b.y - b.h)); if (d < u) { u = d; iyi = i; } });
  return iyi;
}

// ---------- seçilen dalga ----------
const alanMetin = o => `Türkiye’nin %${f(o.alan_pay, 0)}’${ek(Math.round(o.alan_pay))}`;
const ek = n => { const b = n % 10, o = n % 100; if (n === 100) return 'ü'; if (b) return ['', 'i', 'si', 'ü', 'ü', 'i', 'sı', 'si', 'i', 'u'][b]; return { 0: 'ı', 10: 'u', 20: 'si', 30: 'u', 40: 'ı', 50: 'si', 60: 'ı', 70: 'i', 80: 'i', 90: 'ı' }[o]; };
function sec(id, { git = false, url = true } = {}) {
  if (!D.no.has(id)) return; st.id = id; const i = D.no.get(id), o = D.O[i];
  $('h-dalga').innerHTML = aralik(o.bas, o.bit) + im(o);
  $('dalgaAlt').textContent = `${D.O.length} dalga içinde şiddette ${o.sira}. sırada.` + (o.tek && o.sira <= 10 ? ` HWMId’nin kendi eşiğiyle ${aralik(o.tek[0], o.tek[1])} arasındaki daha uzun tek bir dalganın parçası sayılır.` : '');
  const satir = [
    ['Süre', `${o.sure} gün`, o.suruyor ? `${gun(D.g.son_gun)} itibarıyla sürüyor.` : `En yoğun günü ${gun(o.tepe, false)}.`],
    ['Şiddet puanı', f(o.siddet), o.siddet < .05 ? 'Sıcaklıklar mevsimine göre yüksek, yaz ortasının en sıcak günlerine göre düşük kaldı.' : ''],
    ['En geniş alan', alanMetin(o), `${f(o.alan_km2, 0)} km², ${gun(o.alan_gunu, false)}. Dalga boyunca %${f(o.etkilenen_pay, 0)} etkilendi.`],
    ['En yüksek sıcaklık', `${f(o.tmax)} °C`, `${o.tmax_il} ilinde (${f(o.tmax_yer[0])}° K, ${f(o.tmax_yer[1])}° D), ${gun(o.tmax_gunu, false)}. ERA5-Land hücresi, istasyon rekoru değil.`],
  ];
  $('ozet').innerHTML = satir.map(s => `<div><dt>${s[0]}</dt><dd>${s[1]}${s[2] ? `<small>${s[2]}</small>` : ''}</dd></div>`).join('');
  const L = o.il.map(k => D.iller[k]).sort((a, b) => a.localeCompare(b, 'tr'));
  $('iller').textContent = L.length === D.iller.length ? `${L.length} ilin tamamı.` : L.length ? `${L.length} il: ${L.join(', ')}.` : 'Hiçbir ilin yarısından fazlasını kaplamadı.';
  $('onceki').disabled = i === 0; $('sonraki').disabled = i === D.O.length - 1;
  document.querySelectorAll('tr[data-id]').forEach(t => t.classList.toggle('cur', t.dataset.id === id));
  isaret(); if (C) goster(i); adres(url);
  if (harita || git) katmanCiz();
  if (git) { $('dalga').scrollIntoView({ block: 'start' }); $('dalga').focus({ preventScroll: true }); }
}
function adres(yaz) { if (!yaz) return; const q = new URLSearchParams(); q.set('d', st.id); if (st.il >= 0) q.set('il', D.iller[st.il]); history.replaceState(null, '', '?' + q); }

// ---------- harita (altlık ve hücreler ilk gerektiğinde, dalga haritası seçilince iner) ----------
let altlik = null, cur = null; const yillar = new Map();
const hazirla = () => altlik ??= (async () => {
  const buf = async u => { const r = await fetch(new URL(u, KOK)); if (!r.ok) throw new Error(u); return r; };
  const [cb, pb, geo, iller, M, P] = await Promise.all([buf('veri/indisler/cells.bin').then(r => r.arrayBuffer()), buf('veri/indisler/province_of_cell.bin').then(r => r.arrayBuffer()), buf('v2/data/geo.json').then(r => r.json()), buf('v2/data/iller.json').then(r => r.json()), import('../v2/js/map.js?v=9'), import('../v2/js/paket.js?v=2')]);
  const cells = parseCells(cb), il = parseProvinces(pb, cells.N), once = ['İstanbul', 'Ankara', 'İzmir', 'Antalya', 'Adana', 'Trabzon', 'Diyarbakır', 'Van', 'Erzurum', 'Konya', 'Samsun', 'Şanlıurfa', 'Sivas', 'Kayseri', 'Bursa', 'Muğla', 'Edirne', 'Kars'];
  const labels = iller.map(i => ({ name: i.ad, lon: i.lon, lat: i.lat, rank: once.indexOf(i.ad) + 1 || 99 })).sort((a, b) => a.rank - b.rank);
  const metin = c => `${iller[il[c]].ad}, ${f(cells.lat[c])}° K ${f(cells.lon[c])}° D: ${KATMAN[st.k].metin(cur.v[c])}`;
  harita = M.createMap($('map'), { geo, cells, labels, reliefUrl: new URL('v2/assets/relief.webp?v=1', KOK).href, tipText: metin,
    onPick: c => { harita.setSelected(c); $('yer').textContent = metin(c); }, onMiss: () => { harita.setSelected(-1); $('yer').textContent = 'Burada dalga yaşanmadı.'; } });
  return { cells, nb: P.neighbours(cells), P };
})();
async function yilHarita(o) {
  const H = await hazirla(); if (!H.P.supported()) throw new Error('DecompressionStream yok');
  const v = o.kesinDegil ? D.g.uretim : 'a' + D.a.son_yil + '.' + D.a.surum;
  if (!yillar.has(o.yil)) { const s = H.P.loadPacked(new URL(`harita/${o.yil}.ikz?v=${encodeURIComponent(v)}`, V).href, H.nb).then(b => new Int16Array(b)); yillar.set(o.yil, s); s.catch(() => yillar.delete(o.yil)); }
  return { a: await yillar.get(o.yil), H };
}
async function katmanCiz() {
  const o = D.O[D.no.get(st.id)], n = ++istek; $('png').disabled = true;
  try {
    const { a, H } = await yilHarita(o); if (n !== istek) return;
    const K = KATMAN[st.k], N = H.cells.N, t = 3 * o.satir * N, v = new Float32Array(N).fill(NaN);
    for (let c = 0; c < N; c++) if (a[t + N + c] > 0) v[c] = a[t + st.k * N + c] * K.olcek;
    cur = { v, cls: classify(v, K.e, new Uint8Array(N)), id: o.id, k: st.k }; harita.setLayer({ cls: cur.cls, palette: YOR, sig: null }); harita.setSelected(-1); $('yer').textContent = 'Değeri görmek için haritada bir yere dokunun.';
    $('lejant').innerHTML = `<b>${K.baslik}</b><div class="bar">${YOR.map(c => `<i style="background:${c}"></i>`).join('')}</div><div class="tk">${K.e.map((e, i) => `<span style="left:${(i + 1) / 9 * 100}%">${e}</span>`).join('')}</div>`;
    $('png').disabled = false; $('map').dataset.hazir = o.id + '/' + st.k;
  } catch (e) { if (n === istek) { console.error(e); $('yer').textContent = 'Harita yüklenemedi. Sayfayı yenileyin.'; } }
}
async function png() {
  const o = D.O[D.no.get(cur.id)], K = KATMAN[cur.k], b = {
    baslik: `${aralik(o.bas, o.bit)} sıcak hava dalgası`, alt: `${K.baslik.replace(' (°C)', '')}. ${o.sure} gün, en geniş hâliyle ${alanMetin(o)}.${o.suruyor ? ' Sürüyor.' : ''}${o.kesinDegil ? ' Henüz kesin değil.' : ''}`, birim: K.birim, palette: YOR, edges: K.e.map(String),
    katman: { cls: cur.cls, palette: YOR, sig: null }, bos: 'Dalga yaşanmadı', soluk: '', uyari: '', kaynak: 'ERA5-Land, Copernicus · iklimanaliz.com.tr · Sınırlar: Natural Earth', dosya: `iklimanaliz_sicak-dalga_${o.id}_${K.dosya}.png` };
  $('png').disabled = true;
  try { await (await import('../v2/js/png.js?v=3')).indir(b, harita); } catch (e) { console.error(e); $('yer').textContent = 'Görsel hazırlanamadı. Yeniden deneyin.'; }
  $('png').disabled = false;
}

// ---------- listeler ----------
const dugme = (o, yil = true) => `<button type="button" class="git" data-id="${o.id}">${aralik(o.bas, o.bit, yil)}</button>${im(o)}`;
// Araştırma notu 1950–2025 arşivi için yazıldı. Sayılar veriden gelir; dayandığı sıralama değişirse not gizlenir (YILLIK_BAKIM.md).
function arastirmaNotu(L, u) {
  const h = D.O[D.no.get('2024-06-01')], top = y => D.O.filter(o => o.yil === y).reduce((t, o) => t + o.siddet, 0), [a, b] = L;
  if (D.a.son_yil !== 2025 || a.id !== '2023-08-03' || b.id !== '2025-07-21' || !h || !u || u.tek[0] !== b.bas || D.O.some(o => o.yil !== 2025 && top(o.yil) >= top(2025))) return false;
  const parca = D.O.filter(o => o.tek && o.tek[0] === u.tek[0]).length, gun = (Date.parse(u.tek[1]) - Date.parse(u.tek[0])) / 864e5 + 1;
  $('notMetin').innerHTML = `<p>Yanıt, “şiddetli”den ne anladığımıza bağlı. Her günü yılın o günü için sıcak sayılan sınırla karşılaştırıp aşımları toplarsak ilk sırayı ${dugme(h)} alır: yaz başında bu kadar uzun ve yaygın sıcak alışılmış değildir. Yazın en sıcak günlerini ölçü alan yukarıdaki listede ise aynı dalga ancak ${h.sira}. sıradadır.</p>
<p>Listenin başında ${dugme(a)} var (${f(a.siddet)}). Hemen ardından ${dugme(b)} geliyor (${f(b.siddet)}). Bu ikisinin sırası, bir dalganın nerede bittiğini nasıl belirlediğimize göre değişiyor. Biz ${aralik(u.tek[0], u.tek[1])} arasında ${parca} ayrı dalga sayıyoruz. HWMId’nin kendi eşiği bunları ${gun} günlük tek bir dalgada birleştiriyor ve ${f(u.tek[2])} puanla ilk sıraya koyuyor. Bir yılın bütün dalgalarını topladığımızda da 2025 önde: ${f(top(2025))}’ye karşı 2023’te ${f(top(2023))}.</p>
<p>HWMId’nin iki hesabında da ilk iki sırayı 2023 ve 2025 paylaşıyor.</p>
<p class="kaynak">Araştırma notu, 25 Aralık 2026. 1950–2025 Mayıs–Eylül dalgaları, ERA5-Land. İstasyon ölçümleriyle ayrıca sınanmadı.</p>`;
  $('not').hidden = false; return true;
}
function sira() {
  const L = D.sirali.slice(0, 10), u = D.O.filter(o => o.tek && o.tek[2] > L[0].siddet).sort((a, b) => b.tek[2] - a.tek[2])[0];
  if (!arastirmaNotu(L, u) && u) $('siraNot').textContent = ` HWMId’nin kendi eşiğiyle bazı dalgalar birleşir: ${aralik(u.tek[0], u.tek[1])} tek dalga sayılır ve ${f(u.tek[2])} ile ilk sıraya geçer.`;
  $('sira').innerHTML = '<caption class="sr">Şiddete göre ilk on dalga</caption><thead><tr><th scope="col">Sıra</th><th scope="col" style="text-align:left">Dalga</th><th scope="col">Süre</th><th scope="col" class="dar0">En geniş alan</th><th scope="col" class="dar0">En yüksek sıcaklık</th><th scope="col">Şiddet</th><th scope="col" class="b"><span class="sr">Çubuk</span></th></tr></thead><tbody>' +
    L.map(o => `<tr data-id="${o.id}"><td>${o.sira}</td><td style="text-align:left">${dugme(o)}</td><td>${o.sure} gün</td><td class="dar0">%${f(o.alan_pay, 0)}</td><td class="dar0">${f(o.tmax)} °C, ${o.tmax_il}</td><td>${f(o.siddet)}</td><td class="b"><span class="bar" style="width:${(o.siddet / L[0].siddet * 100).toFixed(1)}%"></span></td></tr>`).join('') + '</tbody>';
}
const ilOlay = k => D.O.filter(o => o.il.includes(k)).reverse(), ilGun = (o, k) => o.il_gun[o.il.indexOf(k)];
function ilCiz(k, url = true) {
  st.il = k; const L = ilOlay(k), ad = D.iller[k], a = L.filter(o => o.yil > D.a.son_yil - 30 && o.yil <= D.a.son_yil).length, b = L.filter(o => o.yil < D.a.ilk_yil + 30).length;
  $('ilAlt').textContent = `${ad} ilinin en az yarısını etkileyen ${L.length} dalga: ${D.a.ilk_yil}–${D.a.ilk_yil + 29} arasında ${b}, ${D.a.son_yil - 29}–${D.a.son_yil} arasında ${a}. Yeniden eskiye sıralıdır.`;
  $('ilTablo').innerHTML = `<caption class="sr">${ad} ilini etkileyen dalgalar</caption><thead><tr><th scope="col">Türkiye’deki dalga</th><th scope="col">İlde geçen gün</th><th scope="col">Şiddet sırası</th></tr></thead><tbody>` + L.map(o => `<tr data-id="${o.id}"><td>${dugme(o)}</td><td>${f(ilGun(o, k), 0)}</td><td>${o.sira}</td></tr>`).join('') + '</tbody>';
  document.querySelectorAll('#ilTablo tr[data-id]').forEach(t => t.classList.toggle('cur', t.dataset.id === st.id)); adres(url);
}

// ---------- yıllık seri ----------
let S = null, yi = -1;
function yillik() {
  const host = $('yillik'), W = Math.max(280, host.clientWidth), H = W < 520 ? 240 : 300, m = { l: 34, r: 4, t: 10, b: 24 }, Y = D.Y, bw = (W - m.l - m.r) / Y.length, mx = Math.max(...Y.map(y => y.gun)), ad = mx > 80 ? 20 : 10, tv = Math.ceil(mx / ad) * ad, y = v => m.t + (1 - v / tv) * (H - m.t - m.b);
  host.textContent = ''; const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, height: H, 'aria-hidden': 'true' }, host);
  for (let v = 0; v <= tv; v += ad) { el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), class: v ? 'grid' : 'zero' }, svg); el('text', { x: m.l - 6, y: y(v) + 4, 'text-anchor': 'end' }, svg, v); }
  Y.forEach((r, i) => { el('rect', { x: m.l + i * bw + bw * .1, width: bw * .8, y: y(r.gun), height: y(0) - y(r.gun), fill: '#c4331d', 'fill-opacity': r.yil > D.a.son_yil ? .45 : 1 }, svg); if (r.yil % (W < 520 ? 20 : 10) === 0) el('text', { x: m.l + (i + .5) * bw, y: H - 6, 'text-anchor': 'middle' }, svg, r.yil); });
  S = { m, bw, H, W, c: el('rect', { fill: 'none', stroke: '#162e40', 'stroke-width': 1.5, y: m.t, height: H - m.t - m.b }, svg) }; yilGoster(yi < 0 ? Y.length - 1 : yi);
}
function yilGoster(i, sesli) { yi = Math.max(0, Math.min(D.Y.length - 1, i)); const r = D.Y[yi]; S.c.setAttribute('x', S.m.l + yi * S.bw); S.c.setAttribute('width', S.bw); if (sesli) $('roY').setAttribute('role', 'status'); $('roY').innerHTML = `<b>${r.yil}</b>: ${r.gun} gün, ${r.sayi} dalga${r.yil > D.a.son_yil ? ' (henüz kesin değil)' : ''}`; }
function egilim() {
  const E = D.a.egilim, yon = e => `on yılda ${f(Math.abs(e.egim_10yil))} gün ${e.egim_10yil >= 0 ? 'artış' : 'azalış'}${e.p < .05 ? '' : ' (anlamlı değil)'}`;
  $('egilim').textContent = E.map(e => `${e.donem.replace('-', '–')}: ${yon(e)}.`).join(' ') + ' 1980 dolayı serinin en sakin yıllarıdır; oradan başlayan eğim daha büyük çıkar.' +
    (E.every(e => e.isinmasiz_p > .1) ? ' Artış büyük ölçüde ortalama ısınmayı yansıtır: yaz ısınması seriden çıkarılınca anlamlı bir eğilim kalmaz.' : '');
}

// ---------- CSV ----------
const indir = (ad, s) => { const a = document.createElement('a'), u = URL.createObjectURL(new Blob(['\ufeff' + s], { type: 'text/csv;charset=utf-8' })); a.href = u; a.download = ad; document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(u); a.remove(); }, 500); };
const csvBas = 'baslangic,bitis,sure_gun,siddet_HWMId,siddet_sirasi,en_genis_alan_km2,en_genis_alan_yuzde,etkilenen_alan_yuzde,en_yuksek_sicaklik_C,sicaklik_tarihi,sicaklik_enlem,sicaklik_boylam,sicaklik_il,durum';
const csvSat = o => [o.bas, o.bit, o.sure, o.siddet, o.sira, o.alan_km2, o.alan_pay, o.etkilenen_pay, o.tmax, o.tmax_gunu, ...o.tmax_yer, o.tmax_il, o.suruyor ? 'sürüyor' : o.kesinDegil ? 'henüz kesin değil' : 'kesin'].join(',');

function bagla() {
  const c = $('cizelge');
  c.addEventListener('pointermove', e => { const i = bul(e); if (i >= 0 && i !== uzer) goster(i); });
  c.addEventListener('click', e => { const i = bul(e); if (i >= 0) sec(D.O[i].id, { git: true }); });
  c.addEventListener('keydown', e => {
    let i = uzer; const n = D.O.length;
    if (e.key === 'ArrowLeft') i--; else if (e.key === 'ArrowRight') i++; else if (e.key === 'Home') i = 0; else if (e.key === 'End') i = n - 1;
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { const d = e.key === 'ArrowUp' ? -1 : 1, o = D.O[i]; for (let y = o.yil + d; y >= C.y0 && y <= D.sonYil; y += d) if (C.yil.has(y)) { i = C.yil.get(y).reduce((a, b) => (Math.abs(gunNo(D.O[b].bas) - gunNo(o.bas)) < Math.abs(gunNo(D.O[a].bas) - gunNo(o.bas)) ? b : a)); break; } }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); return sec(D.O[i].id, { git: true }); } else return;
    e.preventDefault(); goster(Math.max(0, Math.min(n - 1, i)), true);
  });
  document.addEventListener('click', e => { const b = e.target.closest('.git'); if (b) sec(b.dataset.id, { git: true }); });
  const adim = d => { const o = D.O[D.no.get(st.id) + d]; if (o) { sec(o.id); katmanCiz(); } };
  $('onceki').addEventListener('click', () => adim(-1)); $('sonraki').addEventListener('click', () => adim(1));
  $('katman').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; st.k = +b.dataset.k; $('katman').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); katmanCiz(); });
  $('png').addEventListener('click', png);
  $('ilSec').addEventListener('change', e => ilCiz(+e.target.value));
  $('csvHepsi').addEventListener('click', () => indir('sicak-dalgalar.csv', csvBas + ',iller\n' + D.O.map(o => csvSat(o) + ',"' + o.il.map(k => D.iller[k]).join('; ') + '"').join('\n') + '\n'));
  $('csvIl').addEventListener('click', () => indir(`sicak-dalgalar_${D.iller[st.il]}.csv`, csvBas + ',ilde_gecen_gun\n' + ilOlay(st.il).map(o => csvSat(o) + ',' + ilGun(o, st.il)).join('\n') + '\n'));
  $('csvYil').addEventListener('click', () => indir('sicak-dalga-gunleri.csv', 'yil,dalga_sayisi,dalga_gunu,durum\n' + D.Y.map(r => `${r.yil},${r.sayi},${r.gun},${r.yil > D.a.son_yil ? 'henüz kesin değil' : 'kesin'}`).join('\n') + '\n'));
  const y = $('yillik'); y.addEventListener('pointermove', e => { const r = y.getBoundingClientRect(), i = Math.floor((e.clientX - r.left - S.m.l) / S.bw); if (i >= 0 && i < D.Y.length) yilGoster(i); });
  y.addEventListener('keydown', e => { const d = { ArrowLeft: yi - 1, ArrowRight: yi + 1, ArrowUp: yi - 10, ArrowDown: yi + 10, Home: 0, End: D.Y.length - 1 }[e.key]; if (d === undefined) return; e.preventDefault(); yilGoster(d, true); });
  let t, w = innerWidth; addEventListener('resize', () => { if (innerWidth === w) return; w = innerWidth; clearTimeout(t); t = setTimeout(() => { cizelge(); yillik(); }, 120); });
  // harita, bölüm ekrana yaklaşınca yüklenir
  new IntersectionObserver((e, ob) => { if (e.some(x => x.isIntersecting)) { ob.disconnect(); if (!harita) katmanCiz(); } }, { rootMargin: '200px' }).observe($('dalga'));
}

try {
  D = await yukle(); const q = new URLSearchParams(location.search), ilk = D.O.find(o => o.suruyor) || D.sirali[0], il = D.iller.indexOf(q.get('il')), id = D.no.has(q.get('d')) ? q.get('d') : null;
  $('govde').hidden = false; ust(); sira(); egilim();
  const s = D.iller.map((ad, k) => [ad, k]).sort((a, b) => a[0].localeCompare(b[0], 'tr')); $('ilSec').innerHTML = s.map(([ad, k]) => `<option value="${k}">${ad}</option>`).join('');
  st.id = id || ilk.id; const k = il >= 0 ? il : D.iller.indexOf('Ankara'); $('ilSec').value = k; ilCiz(k, false); cizelge(); yillik(); sec(st.id, { url: false }); bagla();
  if (il < 0) st.il = k; document.documentElement.dataset.hazir = '1';
  if (id) $('dalga').scrollIntoView(); else if (il >= 0) $('il').scrollIntoView();
} catch (e) { console.error(e); $('giris').textContent = ''; const d = $('durum'); d.hidden = false; d.className = 'status err'; d.textContent = 'Veri yüklenemedi. Sayfayı yenileyin; sorun sürerse birkaç dakika sonra yeniden deneyin.'; }
