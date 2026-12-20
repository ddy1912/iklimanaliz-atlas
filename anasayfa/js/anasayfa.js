import { loadHero, RAMPS, fmtN, fmtD, sgn } from './data.js';
import { create2D } from './plate-2d.js';

const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.180.0/build/three.module.min.js';
const $ = id => document.getElementById(id);
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const MLEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

(async function main() {
  let hero;
  try { hero = await loadHero('./'); }
  catch (e) { console.error(e); $('readout').textContent = 'Veri açılamadı. Sayfayı yenileyin ya da atlasa gidin.'; $('f1big').textContent = '–'; $('f2big').textContent = '–'; $('f3big').textContent = '–'; return; }
  const { meta, N } = hero;
  const through = new Date(meta.through + 'T00:00:00');
  const tM = through.getMonth(), tD = through.getDate();
  const lastDay = m => (m === tM + 1 ? tD : MLEN[m - 1]);                // m: 1..12
  const throughTxt = tD + ' ' + MONTHS[tM] + ' ' + through.getFullYear();
  const rangeTxt = k => '1 Ocak – ' + lastDay(k) + ' ' + MONTHS[k - 1];
  const IND = meta.indicators;

  // coverage.json (atlasın güncel son veri tarihi)
  fetch('../coverage.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(c => {
    if (c && c.through && c.through > meta.through) {
      const d = new Date(c.through + 'T00:00:00');
      $('updateNote').append(' Atlas şu an ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear() + ' tarihine kadar güncel; bu önizlemedeki görsel ' + throughTxt + ' verisini kullanıyor.');
    }
  }).catch(() => {});

  // ---- durum ----
  const st = { ind: 'tn', view: '2026', k: 12, sel: -1, flat: false, playing: false };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lowEnd = (navigator.deviceMemory && navigator.deviceMemory <= 2) || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 2)
    || (matchMedia('(pointer: coarse)').matches && (navigator.hardwareConcurrency || 8) <= 4 && (navigator.deviceMemory || 4) <= 3);
  const params = new URLSearchParams(location.search);
  const forceFlat = params.get('duz') === '1';
  let glOK = true, THREE = null, plate = null, plateKind = '';
  st.flat = reduce || lowEnd || forceFlat;

  // ---- şehir listeleri ----
  const cityOrder = meta.cities.map((c, i) => [c[0], i]).sort((a, b) => a[0].localeCompare(b[0], 'tr'));
  for (const sel of [$('city'), $('city2')]) {
    for (const [n, i] of cityOrder) sel.add(new Option(n, i));
    const o = new Option('Haritadan seçilen hücre', 'map'); o.disabled = true; sel.add(o);
  }
  const cityCell = idx => hero.nearestCell(meta.cities[idx][1], meta.cities[idx][2]);

  const cLabel = i => {
    const nc = hero.nearestCity(hero.lon[i], hero.lat[i]);
    return { name: meta.cities[nc.index][0], km: nc.km, idx: nc.index };
  };
  const coord = i => fmtD(hero.lat[i], 1) + '°K ' + fmtD(hero.lon[i], 1) + '°D';

  // ---- değerler ----
  const mode = () => (st.view === 'diff' ? 'diff' : 'seq');
  const vals = () => hero.getValues(st.ind, st.view, st.k);
  const at = (view, i) => hero.cum[st.ind + view][st.k - 1][i];

  function titleHTML() {
    const nm = IND[st.ind].label, v = st.view === 'diff' ? '2026 − 2025' : st.view;
    return '<b>' + nm + ' · ' + v + '</b>' + rangeTxt(st.k) + ' toplamı' + (st.view === 'diff' ? ', aynı tarihler' : '');
  }
  function buildLegend() {
    const r = RAMPS[mode()], lg = $('legend');
    lg.style.gridTemplateColumns = 'repeat(' + r.cols.length + ',1fr)';
    lg.innerHTML = r.cols.map((c, i) => '<span><b style="background:' + c + '"></b>' + r.labels[i] + '</span>').join('');
    lg.setAttribute('data-unit', IND[st.ind].unit);
  }
  function readout() {
    const el = $('readout');
    if (st.sel < 0) { el.textContent = 'Bir hücreye dokunun ya da konum seçin.'; return; }
    const i = st.sel, c = cLabel(i), a = at('2026', i), b = at('2025', i), u = IND[st.ind].unit;
    el.innerHTML = '<b>' + c.name + '</b> il merkezine ≈ ' + fmtN(c.km) + ' km · ' + coord(i) + '<br>' + IND[st.ind].label + ', ' + rangeTxt(st.k) + ': <b>' + fmtN(a) + '</b> ' + u + ' (2026), <b>' + fmtN(b) + '</b> (2025), fark ' + sgn(a - b);
  }
  function updateUI() {
    $('indDef').innerHTML = '<b>' + IND[st.ind].label + '.</b> ' + IND[st.ind].long + '. Her hücre, seçili dönemde bu koşulun kaç kez sağlandığını sayar.';
    $('plateTitle').innerHTML = titleHTML();
    $('monthOut').textContent = rangeTxt(st.k);
    $('month').value = st.k;
    buildLegend(); readout();
  }
  function push(o = {}) {
    if (!plate) return;
    plate.setValues(vals(), mode(), o);
    updateUI();
  }

  // ---- renderer seçimi ----
  async function mount() {
    if (plate) { plate.destroy(); plate = null; }
    $('fallbackMsg').hidden = true;
    let used = '2d';
    if (!st.flat && glOK) {
      try {
        if (!THREE) THREE = await Promise.race([import(THREE_URL), new Promise((_, rej) => setTimeout(() => rej(new Error('three.js zaman aşımı')), 8000))]);
        const { createGL } = await import('./plate-gl.js');
        plate = createGL($('plate'), hero, THREE, { reduceMotion: reduce, onLost: () => { glOK = false; st.flat = true; mount(); } });
        used = 'gl';
      } catch (e) {
        console.warn('3B görünüm açılamadı, düz haritaya geçildi:', e);
        glOK = false; plate = null;
      }
    }
    if (!plate) plate = create2D($('plate'), hero);
    plateKind = used;
    $('stage').addEventListener('keydown', () => {});
    wire();
    const fb = $('fallbackMsg');
    fb.hidden = true;
    if (used === '2d' && !glOK) { fb.hidden = false; fb.textContent = '3B görünüm bu cihazda açılamadı; düz harita gösteriliyor.'; }
    const flatBtn = $('flat');
    flatBtn.hidden = !glOK && used === '2d';
    flatBtn.textContent = used === 'gl' ? 'Düz harita' : '3B görünüm';
    flatBtn.setAttribute('aria-pressed', used === 'gl' ? 'false' : 'true');
    $('caption').innerHTML = 'ERA5-Land, 0,1°, veri: ' + throughTxt + '’ne kadar · ' + meta.clock + ' · Her sütun (renk) bir hücredir; ' + (used === 'gl' ? 'sürükleyerek döndürün, çift tıklayarak sıfırlayın.' : 'bir hücreye dokunarak değerini görün.');
    // ilk gösterim: sıfırdan gerçek değere yüksel
    if (used === 'gl' && !reduce) { plate.setValues(new Int16Array(N), mode(), { duration: 0 }); }
    push({ duration: used === 'gl' && !reduce ? 1700 : 0 });
    plate.setSelected(st.sel);
  }

  const tip = $('tip');
  function wire() {
    plate.onHover((i, x, y) => {
      if (i < 0) { tip.hidden = true; return; }
      const c = cLabel(i), a = at('2026', i), b = at('2025', i), u = IND[st.ind].unit;
      tip.innerHTML = '<b>' + c.name + '</b> yakını · ' + coord(i) + '<br>2026: ' + fmtN(a) + ' ' + u + ' · 2025: ' + fmtN(b) + ' · fark ' + sgn(a - b);
      tip.hidden = false;
      const w = $('plate').clientWidth, tw = tip.offsetWidth, th = tip.offsetHeight;
      tip.style.left = Math.min(w - tw - 6, Math.max(6, x + 14)) + 'px';
      tip.style.top = Math.max(6, y - th - 14) + 'px';
    });
    plate.onSelect(i => { select(i, true); });
  }

  // ---- seçim: şehir kutuları, okuma satırı, bugünün verisi ----
  function select(i, fromMap, cityIdx) {
    st.sel = i;
    plate && plate.setSelected(i);
    for (const s of [$('city'), $('city2')]) s.value = fromMap ? 'map' : String(cityIdx);
    readout(); facts();
  }
  function onCity(e) { const idx = +e.target.value; select(cityCell(idx), false, idx); }
  $('city').addEventListener('change', onCity); $('city2').addEventListener('change', onCity);

  // ---- bugünün verisi (hepsi tarayıcıda hero.bin'den hesaplanır) ----
  function facts() {
    const i = st.sel, tn26 = hero.cum.tn2026[11], tn25 = hero.cum.tn2025[11], ev26 = hero.cum.ev2026[11], ev25 = hero.cum.ev2025[11];
    // 1. seçilen hücre
    const c = cLabel(i), a = tn26[i], b = tn25[i], mx = Math.max(a, b, 1);
    const place = $('city2').value === 'map' ? 'Seçilen hücrede (' + coord(i) + ')' : c.name + ' il merkezine en yakın hücrede';
    $('f1big').innerHTML = fmtN(a) + '<small>tropikal gece, 2026</small>';
    $('f1txt').innerHTML = place + ', 1 Ocak – ' + tD + ' ' + MONTHS[tM] + ' arasında. Aynı tarihlerde 2025’te ' + fmtN(b) + ' gece vardı (' + sgn(a - b) + ').' ;
    // 2. ≥60 olay
    let n26 = 0, n25 = 0, s26 = 0, s25 = 0, m26 = 0, m25 = 0, mi = 0;
    for (let j = 0; j < N; j++) {
      if (ev26[j] >= 60) n26++; if (ev25[j] >= 60) n25++;
      s26 += tn26[j]; s25 += tn25[j];
      if (tn26[j] > m26) { m26 = tn26[j]; mi = j; }
      if (tn25[j] > m25) m25 = tn25[j];
    }
    $('f2big').innerHTML = fmtN(n26) + '<small>hücre, 2026</small>';
    $('f2txt').textContent = 'Türkiye’deki ' + fmtN(N) + ' hücrenin %' + fmtD(100 * n26 / N, 1) + '’inde. Aynı tarihlerde 2025’te ' + fmtN(n25) + ' hücre (%' + fmtD(100 * n25 / N, 1) + ').';
    // 3. ortalama
    const mean26 = s26 / N, mean25 = s25 / N, mc = cLabel(mi);
    $('f3big').innerHTML = fmtD(mean26, 1) + '<small>gece, 2026</small>';
    $('f3txt').textContent = 'Aynı tarihlerde 2025’te ' + fmtD(mean25, 1) + ' gece. En yüksek hücre 2026’da ' + fmtN(m26) + ' gece (' + mc.name + ' yakını), 2025’te ' + fmtN(m25) + '.';
    $('stripSub').textContent = '1 Ocak – ' + throughTxt + ' arası. 2026, 2025’in aynı tarihleriyle karşılaştırılır; veri atlastan gelir, hesap tarayıcınızda yapılır.';
  }

  // ---- denetimler ----
  document.querySelectorAll('[data-ind]').forEach(b => b.addEventListener('click', () => {
    st.ind = b.dataset.ind; document.querySelectorAll('[data-ind]').forEach(x => x.setAttribute('aria-pressed', x === b)); push(); }));
  document.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
    st.view = b.dataset.view; document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x === b)); push(); }));
  $('month').addEventListener('input', e => { stop(); st.k = +e.target.value; push({ duration: 350 }); });

  let timer = 0;
  function stop() { clearInterval(timer); timer = 0; st.playing = false; $('play').textContent = 'Oynat'; $('play').setAttribute('aria-pressed', 'false'); $('play').setAttribute('aria-label', 'Ayları sırayla oynat'); }
  $('play').addEventListener('click', () => {
    if (st.playing) { stop(); return; }
    st.playing = true; $('play').textContent = 'Durdur'; $('play').setAttribute('aria-pressed', 'true'); $('play').setAttribute('aria-label', 'Oynatmayı durdur');
    st.k = 1; push({ duration: 0 });
    const step = plateKind === 'gl' && !reduce ? 620 : 800;
    timer = setInterval(() => { if (st.k >= 12) { stop(); return; } st.k++; push({ duration: plateKind === 'gl' ? step - 60 : 0 }); }, step);
  });
  $('flat').addEventListener('click', async () => { stop(); st.flat = plateKind === 'gl'; if (st.flat === false) glOK = true; await mount(); });

  // ---- başlat ----
  const ck = cityOrder.find(([n]) => n === 'Kırşehir') || cityOrder[0];
  select(cityCell(ck[1]), false, ck[1]);
  await mount();
  // hero ilk değerleri hazır: bugünün verisi zaten select() içinde hesaplandı
})();
