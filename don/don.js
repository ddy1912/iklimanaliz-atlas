// Don ve büyüme mevsimi sayfası. Bütün sayılar ve cümleler veri/don/ paketinden üretilir (yazan: tubitak-era5-drive ia/agro/sayfa.py).
import * as core from '../v2/js/core.js?v=5';
import { RAMPS, divergingEdges, classify, decimalsFor } from '../v2/js/colors.js?v=5';
import { createMap } from '../v2/js/map.js?v=9';
import { createChart } from '../v2/js/chart.js?v=10';
import { loadPacked, supported } from '../v2/js/paket.js?v=2';

const $ = id => document.getElementById(id), KOK = new URL('../', import.meta.url).href, VERI = KOK + 'veri/don/', MISS = core.MISSING;
const AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'], KISA = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const BOS = '#bcc4c5', DV = RAMPS.div, TERS = [...DV].reverse();
const f = (v, d = 0) => { const s = v.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }); return /^-[0,]*$/.test(s) ? s.slice(1) : s.replace('-', '−'); };
const slug = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z]+/g, '-');
const getJSON = async (u, o) => { const r = await fetch(u, o); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };
const getBuf = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); };
function indir(ad, satir) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + satir.join('\n') + '\n'], { type: 'text/csv;charset=utf-8' })); a.download = ad;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// Yılın günü (1 = o yılın 1 Ocak'ı; 0 ve altı önceki yıl, 366 ve üstü sonraki yıl) → tarih. Yıl verilmezse 365 günlük ortalama yıl.
const tarih = (d, y) => new Date(Date.UTC(y ?? 2001, 0, Math.round(d)));
const gunAd = (d, y, k = AYLAR) => { const t = tarih(d, y), g = t.getUTCFullYear(); return `${t.getUTCDate()} ${k[t.getUTCMonth()]}${y != null && g !== y ? ' ' + g : ''}`; };
const iso = (d, y) => tarih(d, y).toISOString().slice(0, 10);
const artik = y => new Date(Date.UTC(y, 1, 29)).getUTCMonth() === 1;

// yon: ısınma yönü (+1 artış, −1 azalış); kirmizi ısınmayı gösterir. sinir: sınıf sınırları (tarihlerde 365 günlük yılın günü).
const GUN = (a, g) => Math.round((Date.UTC(2001, a - 1, g) - Date.UTC(2001, 0, 0)) / 864e5);
const IND = {
  LSF: { ad: 'Son ilkbahar donu', grup: 'Don', tur: 'tarih', yon: -1, renk: RAMPS.cold, sinir: [GUN(2, 1), GUN(3, 1), GUN(3, 15), GUN(4, 1), GUN(4, 15), GUN(5, 1), GUN(5, 15), GUN(6, 1)], uc: ['En erken', 'En geç'], tanim: 'Kıştan çıkarken günlük en düşük sıcaklığın 0 °C’nin altına indiği son gün.' },
  FAF: { ad: 'İlk sonbahar donu', grup: 'Don', tur: 'tarih', yon: 1, renk: RAMPS.coldrev, sinir: [GUN(9, 15), GUN(10, 1), GUN(10, 15), GUN(11, 1), GUN(11, 15), GUN(12, 1), GUN(12, 15), GUN(12, 31) + 1], uc: ['En erken', 'En geç'], tanim: 'Yazdan sonra günlük en düşük sıcaklığın 0 °C’nin altına indiği ilk gün. Ilık kıyılarda ertesi yılın ocak ya da şubatına kalabilir.' },
  FFP: { ad: 'Donsuz dönem', grup: 'Don', tur: 'gün', yon: 1, renk: RAMPS.green, sinir: [120, 150, 180, 210, 240, 270, 300, 330], uc: ['En kısa', 'En uzun'], tanim: 'İki don arasında kesintisiz geçen en uzun süre; en çok yılın gün sayısı kadar.' },
  GSL: { ad: 'Büyüme mevsimi', grup: 'Büyüme', tur: 'gün', yon: 1, renk: RAMPS.green, sinir: [150, 180, 210, 240, 270, 300, 330, 360], uc: ['En kısa', 'En uzun'], tanim: 'Ortalama sıcaklığın 5 °C’yi aştığı ilk altı günlük diziden, temmuzdan sonra 5 °C’nin altında kaldığı ilk altı günlük diziye kadar geçen süre.' },
  GDD5: { ad: 'Derece-gün, 5 °C üstü', grup: 'Büyüme', tur: '°C·gün', yon: 1, renk: RAMPS.warm, sinir: [1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500], uc: ['En az', 'En çok'], tanim: 'Günlük sıcaklığın 5 °C’yi aşan kısmının yıl boyunca toplamı; buğday gibi serin iklim bitkileri için kullanılır.' },
  GDD10: { ad: 'Derece-gün, 10 °C üstü', grup: 'Büyüme', tur: '°C·gün', yon: 1, renk: RAMPS.warm, sinir: [500, 750, 1000, 1500, 2000, 2500, 3000, 3500], uc: ['En az', 'En çok'], tanim: 'Günlük sıcaklığın 10 °C’yi aşan kısmının yıl boyunca toplamı; mısır ve bağ gibi sıcak iklim bitkileri için kullanılır.' },
  Gorczynski: { ad: 'Karasallık, Gorczyński', kisa: 'Gorczyński', grup: 'Karasallık', tur: 'indis', yon: 1, renk: RAMPS.dry, sinir: [25, 30, 35, 40, 45, 50, 55, 60], uc: ['En az karasal', 'En karasal'], tanim: 'En sıcak ve en soğuk ay arasındaki farktan, enleme göre düzeltilerek. Büyüdükçe iklim karasallaşır.' },
  Conrad: { ad: 'Karasallık, Conrad', kisa: 'Conrad', grup: 'Karasallık', tur: 'indis', yon: 1, renk: RAMPS.dry, sinir: [20, 25, 30, 35, 40, 45, 50, 55], uc: ['En az karasal', 'En karasal'], tanim: 'En sıcak ve en soğuk ay arasındaki farktan, düşük enlemlere de uyan bir düzeltmeyle. Büyüdükçe iklim karasallaşır.' },
  Kerner: { ad: 'Denizellik, Kerner', kisa: 'Kerner', grup: 'Karasallık', tur: 'indis', yon: 1, renk: RAMPS.cold, sinir: [10, 12, 14, 16, 18, 20, 25, 30], uc: ['En az denizel', 'En denizel'], tanim: 'Ekimin nisandan ne kadar sıcak olduğu. Deniz sonbaharı ılık tutar; değer büyüdükçe iklim denizelleşir.' },
};
const kucuk = s => s.charAt(0).toLocaleLowerCase('tr') + s.slice(1);
const KAR = k => IND[k].tur === 'indis', TAR = k => IND[k].tur === 'tarih';

(async function main() {
  let meta, cells, prov, geo, iller;
  try {
    if (!supported()) throw new Error('DecompressionStream yok');
    let cb, pb; [meta, cb, pb, geo, iller] = await Promise.all([getJSON(VERI + 'meta.json', { cache: 'no-cache' }), getBuf(KOK + 'veri/indisler/cells.bin'), getBuf(KOK + 'veri/indisler/province_of_cell.bin'), getJSON(KOK + 'v2/data/geo.json'), getJSON(KOK + 'v2/data/iller.json')]);
    cells = core.parseCells(cb); prov = core.parseProvinces(pb, cells.N);
  } catch (e) { console.error(e); $('ozet').textContent = ''; $('bildirim').textContent = 'Veri açılamadı. Sayfayı yenileyin; tarayıcınız eskiyse güncelleyin.'; return; }

  const N = cells.N, { first: Y0, last: Y1, n: NY } = meta.years, YIL = Array.from({ length: NY }, (_, i) => Y0 + i), NOR = meta.normal_period.join('–'), ONC = meta.comparison_period.join('–'), PER = meta.trend_periods, KR = meta.kurallar, DG = meta.dogrulama;
  const TR = core.maskCells(cells), ilHuc = iller.map(() => []); TR.forEach(c => ilHuc[prov[c]].push(c));
  const agir = L => L.reduce((s, c) => s + cells.wgt[c], 0), ort = (L, v) => { let s = 0, w = 0; for (const c of L) { const x = v(c); if (x === x) { s += x * cells.wgt[c]; w += cells.wgt[c]; } } return w ? s / w : NaN; };
  const W = agir(TR), ilW = ilHuc.map(agir), slugs = iller.map(x => slug(x.ad)), per = p => p.replace('-', '–');

  const q = new URLSearchParams(location.search);
  const st = { g: IND[q.get('g')] ? q.get('g') : 'LSF', kip: ['yil', 'egilim'].includes(q.get('m')) ? q.get('m') : 'normal', y: Y1, d: PER.includes(q.get('d')) ? q.get('d') : PER[PER.length - 1], il: Math.max(0, slugs.indexOf('ankara')), c: -1, tik: 'il' };
  if (+q.get('y') >= Y0 && +q.get('y') <= Y1) st.y = Math.trunc(+q.get('y'));
  if (slugs.includes(q.get('il'))) st.il = slugs.indexOf(q.get('il'));
  const hc = Number(q.get('h') ?? -1); if (Number.isInteger(hc) && hc >= 0 && hc < N && cells.mask[hc]) { st.c = hc; st.il = prov[hc]; st.tik = 'hucre'; }
  if (KAR(st.g) && st.kip === 'yil') st.kip = 'normal';

  // ---- paket okuma ----
  const bellek = new Map();
  function yukle(k) { // {deger(yi, c), normal(c), …}
    if (!bellek.has(k)) {
      const v = '?v=' + meta.v, p = KAR(k) ? (async () => {
        const e = meta.continentality[k], [n, o] = (await Promise.all([getBuf(VERI + e.normal_file + v), getBuf(VERI + e.onceki_file + v)])).map(b => new Int16Array(b)), al = a => c => (a[c] === MISS ? NaN : a[c] * e.scale), nn = al(n), oo = al(o);
        return { normal: nn, onceki: oo, fark: c => nn(c) - oo(c), liste: TR };
      })() : (async () => {
        const e = meta.indices[k], [data, normal, trend] = await Promise.all([loadPacked(VERI + e.file + v), getBuf(VERI + e.normal_file + v), getBuf(VERI + e.trend_file + v)]);
        const ix = core.parseIndex(e, meta, { data, normal, trend }, N), her = c => { for (let y = 0; y < NY; y++) if (ix.data[y * N + c] === MISS) return false; return true; };
        return { ix, normal: c => core.normalAt(ix, c), yil: (yi, c) => core.valueAt(ix, yi, c), egim: (d, c) => core.slopeAt(ix, d, c), fdr: (d, c) => ix.trend[d].fdr[c], liste: TAR(k) ? TR.filter(her) : TR };
      })();
      p.catch(() => bellek.delete(k)); bellek.set(k, p);
    }
    return bellek.get(k);
  }
  let P = null; // açık göstergenin paketi
  // İl ve ülke ortalaması: tarihlerde yalnız her yıl don görülen hücreler (yıllar arasında aynı yerler karşılaştırılsın diye); ilin yarısından azsa ortalama verilmez
  const ilListe = (p, j) => (p.ilL ||= iller.map((_, i) => { const L = p.liste.filter(c => prov[c] === i), pay = agir(L) / ilW[i]; return { L: pay >= .5 ? L : [], pay }; }))[j];

  // ---- yazı biçimleri ----
  const birim = k => (KAR(k) ? '' : TAR(k) ? '' : ' ' + IND[k].tur);
  const yaz = (k, v, y) => (TAR(k) ? gunAd(v, y) : KAR(k) ? f(v, 1) : f(v) + birim(k));
  const farkYaz = (k, v, d = 1) => { const a = Math.abs(v); if (TAR(k)) return `${f(a, d)} gün ${v < 0 ? 'erken' : 'geç'}`; if (KAR(k)) return `${f(a, 1)} ${v < 0 ? 'düşük' : 'yüksek'}`; return IND[k].tur === 'gün' ? `${f(a, d)} gün ${v < 0 ? 'kısa' : 'uzun'}` : `${f(a)} °C·gün ${v < 0 ? 'az' : 'çok'}`; };
  const egimYaz = (k, v) => { const a = Math.abs(v), s = IND[k].tur === '°C·gün' ? `${f(a)} °C·gün` : `${f(a, 1)} gün`; return `her 10 yılda ${s} ${TAR(k) ? (v < 0 ? 'erkene geldi' : 'geciken bir kayma oldu') : IND[k].tur === 'gün' ? (v < 0 ? 'kısaldı' : 'uzadı') : v < 0 ? 'azaldı' : 'arttı'}`.replace(/(\S+ gün) geciken bir kayma oldu/, '$1 gecikti'); };
  const bosYazi = () => (st.kip === 'egilim' ? (TAR(st.g) ? 'her yıl için tarih yok' : 'sık sık bütün yılı kaplıyor') : st.kip === 'yil' ? (st.g === 'FAF' && st.y === Y1 ? 'yıl sonuna dek don yok' : 'o kış don yok') : 'don çoğu yıl görülmüyor');
  // Harita rengi için tarihler 365 günlük yıla çekilir (artık yılda 1 Mart sonrası bir gün kayar)
  const duzelt = (d, y) => { if (!TAR(st.g) || !artik(y)) return d; return d >= 60 ? d - 1 : d; };
  const deger = c => (st.kip === 'normal' ? P.normal(c) : st.kip === 'yil' ? P.yil(st.y - Y0, c) : KAR(st.g) ? P.fark(c) : P.egim(st.d, c));
  const degerYaz = v => (st.kip === 'normal' ? yaz(st.g, v) : st.kip === 'yil' ? yaz(st.g, v, st.y) : KAR(st.g) ? (v < 0 ? '−' : '+') + f(Math.abs(v), 1) : TAR(st.g) ? `10 yılda ${farkYaz(st.g, v)}` : (v < 0 ? '−' : '+') + (IND[st.g].tur === 'gün' ? f(Math.abs(v), 1) : f(Math.abs(v))) + birim(st.g));
  const kipAd = () => (st.kip === 'normal' ? `${NOR} ortalaması` : st.kip === 'yil' ? String(st.y) : KAR(st.g) ? `${ONC} ile ${NOR} arasındaki fark` : `${per(st.d)} eğilimi`);

  // ---- harita ----
  const cls = new Uint8Array(N).fill(255), sig = new Uint8Array(N); let palet = [], kenar = [], kenarYazi = [], bosVar = false, solukVar = false;
  const BUYUK = ['İstanbul', 'Ankara', 'İzmir', 'Konya', 'Antalya', 'Adana', 'Erzurum', 'Van', 'Diyarbakır', 'Samsun', 'Trabzon', 'Sivas', 'Bursa', 'Kars', 'Şanlıurfa', 'Kayseri', 'Eskişehir', 'Gaziantep'];
  const harita = createMap($('map'), {
    geo, cells, reliefUrl: KOK + 'v2/assets/relief.webp', labels: iller.map((x, r) => ({ name: x.ad, lon: x.lon, lat: x.lat, rank: BUYUK.indexOf(x.ad) + 1 || 40 + r })).sort((a, b) => a.rank - b.rank),
    tipText: c => { const v = P ? deger(c) : NaN; return iller[prov[c]].ad + ': ' + (v === v ? degerYaz(v) + (st.kip === 'egilim' && !KAR(st.g) && !sig[c] ? ' (anlamlı değil)' : '') : bosYazi()); },
    onPick: c => { st.il = prov[c]; st.c = st.tik === 'hucre' ? c : -1; secimDegisti(); },
    onNudge: (dx, dy) => { if (st.c < 0) return; const x = cells.ix[st.c] + dx, y = cells.iy[st.c] + dy, c = x < 0 || y < 0 || x >= core.GRID.nlon || y >= core.GRID.nlat ? -1 : cells.grid[y * core.GRID.nlon + x]; if (c >= 0 && cells.mask[c]) { st.c = c; st.il = prov[c]; secimDegisti(); } },
  });
  function boya() {
    const I = IND[st.g], egilim = st.kip === 'egilim'; let R;
    if (egilim) { // iki dönem aynı renklerle: sınırlar bütün dönemlerin değerlerinden
      const h = KAR(st.g) ? TR.map(P.fark) : PER.flatMap(d => TR.map(c => P.egim(d, c))); kenar = divergingEdges(h.filter(x => x === x)); R = I.yon < 0 ? TERS : DV; const nd = decimalsFor(kenar); kenarYazi = kenar.map(x => (x > 0 ? '+' : '') + f(x, nd));
    } else { kenar = I.sinir; R = I.renk; kenarYazi = kenar.map(x => (I.tur === 'tarih' ? gunAd(x, null, KISA) : f(x))); }
    const v = new Float64Array(N).fill(NaN); for (const c of TR) { const x = deger(c); v[c] = st.kip === 'yil' ? duzelt(x, st.y) : x; }
    classify(v, kenar, cls); palet = [...R, BOS]; bosVar = solukVar = false; sig.fill(1);
    for (const c of TR) { if (cls[c] === 255) { cls[c] = R.length; bosVar = true; } else if (egilim && !KAR(st.g) && P.fdr(st.d, c) !== 1) { sig[c] = 0; solukVar = true; } }
    harita.setLayer({ cls, palette: palet, sig });
    const kare = (r, s = '') => `<i class="kare ${s}" style="background-color:${r}"></i>`;
    $('lej').innerHTML = `<div class="cubuk" role="img" aria-label="Renk sınırları: ${kenarYazi.join(', ')}">` + R.map((r, i) => `<span style="background:${r}">${i < kenar.length && (innerWidth > 500 || (kenar.length < 9 && (egilim || I.tur !== 'tarih')) || i % 2 === 0) ? `<i>${kenarYazi[i]}</i>` : ''}</span>`).join('') + '</div>'
      + `<span class="yan">${lejBirim()}</span>` + (solukVar ? `<span class="yan">${kare('#d8dcdb', 'soluk')}Anlamlı değil</span>` : '') + (bosVar ? `<span class="yan">${kare(BOS)}${bosYazi().charAt(0).toLocaleUpperCase('tr') + bosYazi().slice(1)}</span>` : '');
  }
  const lejBirim = () => { const t = IND[st.g].tur; return st.kip === 'egilim' ? (KAR(st.g) ? 'İndis farkı' : `${t === 'tarih' ? 'Gün' : t === 'gün' ? 'Gün' : t} / 10 yıl${t === 'tarih' ? ' (eksi: erken)' : ''}`) : t === 'tarih' ? 'Tarih' : t === 'gün' ? 'Gün' : t === 'indis' ? 'İndis' : t; };

  // ---- yazılar ----
  const ilDeger = (j, fn = deger) => { const { L } = ilListe(P, j); let w = 0; for (const c of L) if (fn(c) === fn(c)) w += cells.wgt[c]; return w >= .5 * ilW[j] ? ort(L, fn) : NaN; };
  function durum() {
    const I = IND[st.g], k = st.g, payL = agir(P.liste) / W, yer = TAR(k) && payL < .995 ? `Her yıl don görülen yerlerin (ülkenin %${f(100 * payL)} kadarı) ortalaması` : 'Türkiye ortalaması';
    $('baslik').textContent = st.kip === 'yil' ? `${st.y}: ${kucuk(I.ad)}` : `${I.ad}, ${kipAd()}`;
    const nor = ort(P.liste, P.normal); let s;
    if (st.kip === 'normal') s = `${yer} ${yaz(k, nor)}.`;
    else if (st.kip === 'yil') { const v = ort(P.liste, c => P.yil(st.y - Y0, c)), fr = v - nor; s = `${yer} ${yaz(k, v, st.y)}; ${NOR} ortalamasından ${farkYaz(k, fr, 0)}.`; if (Math.abs(fr) < .5) s = `${yer} ${yaz(k, v, st.y)}; ${NOR} ortalamasıyla aynı.`; }
    else if (KAR(k)) { const v = ort(TR, P.fark); s = `${NOR} ortalaması, ${ONC} ortalamasından ${farkYaz(k, v)}.`; }
    else {
      const L = TR.filter(c => P.egim(st.d, c) === P.egim(st.d, c)), A = L.filter(c => P.fdr(st.d, c) === 1), ar = A.filter(c => P.egim(st.d, c) > 0), pA = 100 * agir(A) / agir(L), pY = agir(ar) / Math.max(agir(A), 1e-9);
      s = `Ortalama olarak ${egimYaz(k, ort(L, c => P.egim(st.d, c)))}. Değişim, hesaplanan alanın %${f(pA)} kadarında istatistik olarak anlamlı` + (pA < 1 ? '.' : pY > .995 || pY < .005 ? `; hepsi ${yonAd(k, pY > .5)}.` : `; bunun %${f(100 * Math.max(pY, 1 - pY))} kadarı ${yonAd(k, pY > .5)}.`);
    }
    $('ozet').textContent = `${I.tanim} ${s}`;
    // iller
    const D = iller.map((x, j) => ({ j, ad: x.ad, v: ilDeger(j) })), V = D.filter(x => x.v === x.v).sort((a, b) => a.v - b.v || a.ad.localeCompare(b.ad, 'tr')), renk = x => { const o = new Uint8Array(1); classify([st.kip === 'yil' ? duzelt(x.v, st.y) : x.v], kenar, o); return palet[o[0]]; };
    const liste = (b, L) => `<h2>${b}</h2><ul class="iller">` + L.map(x => `<li><button type="button" data-il="${x.j}"><i class="kare" style="background:${renk(x)}"></i><span>${x.ad}</span><span>${degerYaz(x.v)}</span></button></li>`).join('') + '</ul>';
    $('siralar').innerHTML = !V.length ? '' : st.kip === 'egilim' ? liste('En çok değişen iller' + (TAR(k) || KAR(k) ? '' : ', 10 yılda'), [...V].sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 8)) : liste(I.uc[0] + (KAR(k) ? ' iller' : ''), V.slice(0, 4)) + liste(I.uc[1] + (KAR(k) ? ' iller' : ''), V.slice(-4).reverse());
    const yok = D.filter(x => x.v !== x.v).map(x => x.ad), nt = [];
    if (yok.length && yok.length < 12) nt.push(`Sıralamada olmayan ${yok.length > 1 ? 'iller' : 'il'}: ${yok.join(', ')} (${TAR(k) ? 'büyük bölümünde her yıl don görülmüyor' : 'büyük bölümünde eğilim hesaplanamıyor'}).`);
    if (TAR(k) || k === 'FFP') nt.push('Hücre ortalamasıdır; vadi tabanı, yamaç ve kent içi bundan günlerce sapabilir.');
    if (st.kip === 'yil' && k === 'FAF' && st.y === Y1) nt.push(`Yıl sonuna dek don görülmeyen yerler boş bırakıldı; seri ${Y1} sonunda bitiyor.`);
    $('not').textContent = nt.join(' ');
    tablo();
  }
  const yonAd = (k, artis) => (TAR(k) ? (artis ? 'daha geç' : 'daha erken') : IND[k].tur === 'gün' ? (artis ? 'uzama' : 'kısalma') : artis ? 'artış' : 'azalma') + ' yönünde';
  function satirlar() { // il tablosu ve CSV aynı değerlerden
    const k = st.g; return KAR(k) ? { bas: ['İl', ONC, NOR, 'Fark'], sat: iller.map((x, j) => [x.ad, ilDeger(j, P.onceki), ilDeger(j, P.normal), ilDeger(j, P.fark)]) }
      : { bas: ['İl', NOR, String(st.y), `10 yılda değişim, ${per(st.d)}`], sat: iller.map((x, j) => [x.ad, ilDeger(j, P.normal), ilDeger(j, c => P.yil(st.y - Y0, c)), ilDeger(j, c => P.egim(st.d, c))]) };
  }
  function tablo() {
    const k = st.g, t = satirlar(), b = (v, y) => (v === v ? yaz(k, v, y) : '–'), s = (v, i) => (i === 1 ? b(v) : i === 2 ? b(v, KAR(k) ? undefined : st.y) : v !== v ? '–' : (v > 0 ? '+' : '') + f(v, IND[k].tur === '°C·gün' ? 0 : 1) + (KAR(k) || IND[k].tur === '°C·gün' ? '' : ' gün'));
    $('tablo').querySelector('.tscroll').innerHTML = `<table><thead><tr>${t.bas.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>` + t.sat.map(r => `<tr>${r.map((v, i) => `<td>${i ? s(v, i) : v}</td>`).join('')}</tr>`).join('') + '</tbody></table>';
    $('tablo').querySelector('summary').textContent = `Bütün iller: ${kucuk(IND[k].ad)}`;
  }

  // ---- seri ----
  let S = null, sAd = '';
  const oku1 = y => { if (!S) return; const v = S[y - Y0]; $('ro1').innerHTML = `<b>${y}</b> · ` + (v === v ? yaz(st.g, v, y) : st.g === 'FAF' && y === Y1 ? 'yıl sonuna dek don yok' : 'o kış don yok'); };
  const g1 = createChart($('c1'), { height: 260, onHover: y => oku1(y ?? st.y), onPick: y => { st.y = y; if (st.kip !== 'yil') st.kip = 'yil'; goster(); } });
  function seri() {
    const k = st.g, I = IND[k], ad = iller[st.il].ad, c = st.c, { L, pay } = c >= 0 ? { L: [c], pay: 1 } : ilListe(P, st.il), yerAd = c >= 0 ? `${ad} ilinde seçilen hücre` : ad, konum = c >= 0 ? ` (${f(cells.lat[c], 1)}° K, ${f(cells.lon[c], 1)}° D)` : '';
    $('h-seri').textContent = yerAd; sAd = c >= 0 ? `${slugs[st.il]}_${cells.lat[c].toFixed(1)}K_${cells.lon[c].toFixed(1)}D` : slugs[st.il];
    const nor = ort(L, P.normal); $('grafik').hidden = KAR(k); $('karsi').hidden = !KAR(k); $('csvSeri').disabled = false;
    if (KAR(k)) { karsilastir(L, yerAd + konum); return; }
    if (!L.length) { S = null; $('grafik').hidden = true; $('csvSeri').disabled = true; $('p-seri').textContent = `İlin yalnız %${f(100 * pay)} kadarında her yıl don görülüyor; bu yüzden il ortalaması verilmiyor. “Hücre”yi seçip haritadan bir yer işaretleyin.`; return; }
    S = Float64Array.from(YIL, (_, i) => ort(L, x => P.yil(i, x)));
    const donlu = S.reduce((s, v, i) => s + (YIL[i] >= meta.normal_period[0] && YIL[i] <= meta.normal_period[1] && v === v), 0), nY = meta.normal_period[1] - meta.normal_period[0] + 1;
    const [a, b] = st.d.split('-').map(Number), i0 = a - Y0, i1 = b - Y0 + 1, mk = core.senMK(YIL.slice(i0, i1), S.slice(i0, i1));
    let egim = NaN, anlamli = false; const kapsam = agir(L.filter(x => P.egim(st.d, x) === P.egim(st.d, x))) / agir(L);
    if (c >= 0) { egim = P.egim(st.d, c); anlamli = P.fdr(st.d, c) === 1; } else if (kapsam >= .75 && mk) { egim = mk.slope * 10; anlamli = mk.p < .05; }
    const bas = nor === nor ? `${NOR} ortalaması ${yaz(k, nor)}.` : donlu ? `Burada don çoğu yıl görülmüyor (${NOR} arasında ${nY} yılın ${donlu} tanesinde var); ortalama tarih verilmiyor.` : `Burada ${NOR} arasında hiç don görülmedi.`;
    const son = egim !== egim ? (nor === nor ? ' Eğilim hesaplanmadı: ' + (TAR(k) ? 'don her yıl görülmüyor.' : 'dönem sık sık bütün yılı kaplıyor.') : '') : anlamli && Math.abs(egim) >= .05 ? ` ${a}–${b} arasında ${egimYaz(k, egim)}.` : ` ${a}–${b} arasında belirgin bir değişim yok.`;
    $('p-seri').textContent = `${I.ad}${konum}: ${bas}${son}` + (c < 0 && TAR(k) && pay < .995 ? ` Değerler ilin her yıl don görülen %${f(100 * pay)} kadarına aittir.` : '');
    const run = core.runningMean(S, 10), cizgi = egim === egim && mk ? [{ slope: mk.slope, intercept: mk.intercept, from: a, to: b, dash: anlamli ? '' : '5 4' }] : [];
    g1.update({ years: YIL, values: S, normal: nor, run, trends: cizgi, dir: I.yon, dec: 0, sel: st.y, tick: TAR(k) ? v => gunAd(v, null, KISA) : null, aria: `${yerAd}, ${I.ad}, ${Y0}–${Y1}. Sol ve sağ ok yılları gezer, Enter o yılı haritada açar.` });
    $('c1').setAttribute('aria-label', `${yerAd}, ${I.ad}, yıllık grafik`); $('c1').setAttribute('role', 'group');
    $('anahtar').textContent = `Çubuklar ${nor === nor ? `${NOR} ortalamasından sapma` : 'yıllık değer'}${run.some(Number.isFinite) ? '; koyu çizgi 10 yıllık ortalama' : ''}${cizgi.length ? `; kırmızı ${anlamli ? '' : 'kesik '}çizgi ${a}–${b} eğilimi` : ''}.`; oku1(st.y);
  }
  async function karsilastir(L, ad) {
    const K = Object.keys(IND).filter(KAR), hepsi = await Promise.all(K.map(yukle)); if (!KAR(st.g)) return; const o = (i, fn) => ort(L, hepsi[i][fn]), g = K.indexOf(st.g), fr = o(g, 'fark');
    $('p-seri').textContent = `${IND[st.g].ad}: ${NOR} ortalaması ${f(o(g, 'normal'), 1)}; ${Math.abs(fr) < .05 ? `${ONC} ile aynı.` : `${ONC} ortalamasından ${farkYaz(st.g, fr)}.`}`; if (st.c >= 0) $('h-seri').textContent = ad;
    $('karsi').innerHTML = `<table><thead><tr><th scope="col">İndis</th><th scope="col">${ONC}</th><th scope="col">${NOR}</th><th scope="col">Fark</th></tr></thead><tbody>` + K.map((k, i) => `<tr${i === g ? ' aria-current="true"' : ''}><th scope="row">${IND[k].kisa}</th><td>${f(o(i, 'onceki'), 1)}</td><td>${f(o(i, 'normal'), 1)}</td><td>${(o(i, 'fark') > 0 ? '+' : '') + f(o(i, 'fark'), 1)}</td></tr>`).join('') + '</tbody></table>';
  }

  // ---- durum değişimleri ----
  function esitle() {
    const kar = KAR(st.g); $('gos').value = st.g; if (kar && st.kip === 'yil') st.kip = 'normal';
    $('kip').innerHTML = [['normal', NOR], ...(kar ? [] : [['yil', 'Tek yıl']]), ['egilim', kar ? 'Değişim' : 'Eğilim']].map(([k, a]) => `<button type="button" data-kip="${k}" aria-pressed="${k === st.kip}">${a}</button>`).join('');
    $('gYil').hidden = st.kip !== 'yil'; $('gDonem').hidden = kar || st.kip !== 'egilim'; $('yil').value = st.y; $('once').disabled = st.y === Y0; $('sonra').disabled = st.y === Y1;
    document.querySelectorAll('[data-donem]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.donem === st.d))); document.querySelectorAll('[data-tik]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tik === st.tik))); $('il').value = st.il;
    const p = new URLSearchParams({ g: st.g }); if (st.kip !== 'normal') p.set('m', st.kip); if (st.kip === 'yil') p.set('y', st.y); if (st.d !== PER[PER.length - 1]) p.set('d', st.d); if (st.c >= 0) p.set('h', st.c); else p.set('il', slugs[st.il]); history.replaceState(null, '', '?' + p);
  }
  let no = 0;
  async function goster() {
    const n = ++no, odak = document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.kip : null; esitle(); if (odak) { const b = $('kip').querySelector(`[data-kip="${st.kip}"]`); if (b) b.focus(); }
    $('png').disabled = true; let p; try { p = await yukle(st.g); } catch (e) { console.error(e); if (n === no) $('bildirim').textContent = 'Veri yüklenemedi. Yeniden deneyin.'; return; }
    if (n !== no) return; P = p; $('bildirim').textContent = ''; boya(); durum(); seri(); harita.setSelected(st.c, st.c >= 0 ? -1 : st.il); $('png').disabled = false; document.body.dataset.hazir = [st.g, st.kip, st.kip === 'yil' ? st.y : st.d, st.c].join('_');
  }
  function secimDegisti() { esitle(); harita.setSelected(st.c, st.c >= 0 ? -1 : st.il); if (st.c >= 0) harita.flyTo(cells.lon[st.c], cells.lat[st.c]); if (P) seri(); }

  // ---- denetimler ----
  for (const g of new Set(Object.values(IND).map(x => x.grup))) { const o = document.createElement('optgroup'); o.label = g; for (const [k, x] of Object.entries(IND)) if (x.grup === g) o.append(new Option(x.ad, k)); $('gos').append(o); }
  $('donem').innerHTML = PER.map(d => `<button type="button" data-donem="${d}">${per(d)}</button>`).join(''); for (const y of [...YIL].reverse()) $('yil').add(new Option(y, y)); iller.forEach((x, j) => $('il').add(new Option(x.ad, j)));
  $('gos').addEventListener('change', e => { st.g = e.target.value; goster(); });
  $('kip').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.kip = b.dataset.kip; goster(); } }); $('donem').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.d = b.dataset.donem; goster(); } });
  $('yil').addEventListener('change', e => { st.y = +e.target.value; goster(); }); $('once').addEventListener('click', () => { st.y--; goster(); }); $('sonra').addEventListener('click', () => { st.y++; goster(); });
  $('il').addEventListener('change', e => { st.il = +e.target.value; st.c = -1; st.tik = 'il'; secimDegisti(); }); $('siralar').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.il = +b.dataset.il; st.c = -1; st.tik = 'il'; secimDegisti(); } });
  document.querySelectorAll('[data-tik]').forEach(b => b.addEventListener('click', () => { st.tik = b.dataset.tik; if (st.tik === 'il') st.c = -1; else if (st.c < 0) { st.c = core.cellAt(cells, iller[st.il].lon, iller[st.il].lat); if (st.c < 0 || !cells.mask[st.c]) st.c = ilHuc[st.il][0]; st.il = prov[st.c]; } secimDegisti(); }));
  const kaynak = `# Kaynak: ERA5-Land (Copernicus), iklimanaliz.com.tr; paket ${meta.v}`, sayi = v => (v === v ? String(+v.toFixed(2)) : ''), hucreDeg = (v, y) => (v !== v ? '' : TAR(st.g) ? (y == null ? iso(v).slice(5) : iso(v, y)) : sayi(v));
  $('csvSeri').addEventListener('click', async () => {
    if (KAR(st.g)) { const K = Object.keys(IND).filter(KAR), h = await Promise.all(K.map(yukle)), L = st.c >= 0 ? [st.c] : ilHuc[st.il]; indir(`iklimanaliz_karasallik_${sAd}.csv`, [kaynak, `indis,${ONC},${NOR}`, ...K.map((k, i) => [IND[k].kisa, sayi(ort(L, h[i].onceki)), sayi(ort(L, h[i].normal))].join(','))]); return; }
    if (S) indir(`iklimanaliz_${st.g}_${sAd}.csv`, [kaynak + `; ${IND[st.g].ad}${TAR(st.g) ? ' (tarih; boş: o kış don yok ya da seri bitti)' : ', ' + IND[st.g].tur}`, 'yil,' + st.g, ...YIL.map((y, i) => y + ',' + hucreDeg(S[i], y))]);
  });
  $('csvIl').addEventListener('click', () => { if (!P) return; const t = satirlar(); indir(`iklimanaliz_${st.g}_iller.csv`, [kaynak + `; ${IND[st.g].ad}${TAR(st.g) ? '; ortalama sütunu ay-gün, değişim gün' : ''}`, t.bas.map(x => (x.includes(',') ? `"${x}"` : x)).join(','), ...t.sat.map(r => r.map((v, i) => (i === 0 ? v : i === 3 || KAR(st.g) ? sayi(v) : hucreDeg(v, i === 2 ? st.y : null))).join(','))]); });
  $('png').addEventListener('click', async () => {
    $('png').disabled = true; const I = IND[st.g], bb = bosYazi();
    try {
      await (await import('../v2/js/png.js?v=3')).indir({ baslik: `${I.ad}, ${kipAd()}`, alt: I.tanim, dikkat: '', birim: lejBirim(), palette: palet.slice(0, -1), edges: kenarYazi, katman: { cls: cls.slice(), palette: palet, sig: sig.slice() }, bos: bosVar ? bb.charAt(0).toLocaleUpperCase('tr') + bb.slice(1) : '', bosRenk: BOS, soluk: solukVar ? 'Anlamlı değil' : '',
        uyari: '', kaynak: 'ERA5-Land, Copernicus · iklimanaliz.com.tr · Sınırlar: Natural Earth', dosya: `iklimanaliz_${st.g}_${st.kip === 'normal' ? meta.normal_period.join('-') : st.kip === 'yil' ? st.y : KAR(st.g) ? 'fark' : 'egilim_' + st.d}.png` }, harita);
    } catch (e) { console.error(e); $('bildirim').textContent = 'Görsel hazırlanamadı. Yeniden deneyin.'; }
    $('png').disabled = false;
  });

  $('okuMetin').innerHTML = [`Veri, ERA5-Land yeniden analizinin ${Y0}–${Y1} günlük sıcaklıklarıdır (yaklaşık 9 km’lik hücreler, Türkiye saati). Yılda bir yenilenir.`,
    `İstasyon ölçümü değildir. ${DG.kis_tn_istasyon} istasyonla karşılaştırıldığında kış gecelerinin en düşük sıcaklığı ortanca ${f(Math.abs(DG.kis_tn_medyan), 1)} °C ${DG.kis_tn_medyan < 0 ? 'soğuk' : 'sıcak'} çıkıyor, yerine göre fark ${f(DG.kis_tn_en_az)} ile +${f(DG.kis_tn_en_cok)} °C arasında; don günü yılda ortanca ${f(Math.abs(DG.fd_fark_gun))} gün ${DG.fd_fark_gun > 0 ? 'fazla' : 'eksik'}. Yıllar arasındaki değişim, tarihin kendisinden daha güvenilirdir. Büyüme derece-günlerinin toplamı, sıcaklıklar istasyonlardan düşük olduğu için eksik çıkar; istasyonla doğrudan sınanmadı.`,
    `Don mevsimi temmuzdan hazirana sayılır. ${NOR} arasında ${KR.en_az_don_yili} yıldan az don görülen yerde ortalama tarih verilmez. Tarihlerin eğilimi yalnız dönemin her yılında don görülen yerde, süre eğilimi ise yılların en çok %${f(100 * KR.tavan_payi)} kadarında bütün yılı kaplayan yerde hesaplanır.`,
    `Eğilim: Theil–Sen eğimi. Haritada anlamlılık Hamed–Rao düzeltmeli Mann–Kendall sınaması ve yanlış bulgu oranı %${f(100 * KR.fdr)} ile, il ortalamasında aynı sınama ve p < 0,05 ile belirlenir.`].map(x => `<p>${x}</p>`).join('');
  $('tanimlar').innerHTML = Object.values(IND).map(x => `<dt>${x.ad}</dt><dd>${x.tanim}</dd>`).join('');
  await goster(); if (st.c >= 0) harita.flyTo(cells.lon[st.c], cells.lat[st.c]);
})();
