// İl sayfaları: grafikte yıl okuma, dizinde arama ve “bu yıl” bölümü. Sayfanın geri kalanı bu dosya olmadan da eksiksizdir.
const $ = (s, k = document) => k.querySelector(s);
const f = (v, d = 1) => (Math.abs(v) < .5 * 10 ** -d ? 0 : v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });

// ---- yıllık grafiklerde imlecin altındaki yıl; değerler sayfadaki tablodan okunur
const satir = document.querySelectorAll('#yd tbody tr');
for (const g of document.querySelectorAll('.g')) {
  const svg = $('svg', g), im = document.createElement('i'), ok = document.createElement('span');
  im.className = 'im'; ok.className = 'oku'; im.hidden = ok.hidden = true; g.append(im, ok); ok.setAttribute('aria-hidden', 'true');
  const gor = e => {
    const b = svg.getBoundingClientRect(), n = satir.length, i = Math.max(0, Math.min(n - 1, Math.floor((e.clientX - b.left) / b.width * n))), c = satir[i].cells, x = (i + .66) / n * b.width;
    ok.textContent = `${c[0].textContent}: ${c[g.dataset.kol].textContent}${g.dataset.kol === '1' ? ' °C' : ''}`;
    im.hidden = ok.hidden = false; im.style.left = x + 'px'; im.style.height = b.height - 42 + 'px';
    ok.style.left = Math.max(0, Math.min(b.width - ok.offsetWidth, x - ok.offsetWidth / 2)) + 'px';
  };
  svg.addEventListener('pointermove', gor); svg.addEventListener('pointerdown', gor);
  svg.addEventListener('pointerleave', () => { im.hidden = ok.hidden = true; });
}

// ---- dizin araması
const ara = $('#ara');
if (ara) {
  const sade = s => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const li = [...document.querySelectorAll('.iller li')], ad = li.map(l => sade($('a', l).textContent));
  ara.closest('p').hidden = false;
  const suz = () => { const q = sade(ara.value.trim()); let n = 0; li.forEach((l, i) => { const v = ad[i].startsWith(q) || (q.length > 2 && ad[i].includes(q)); l.hidden = !v; n += v; }); $('#araSonuc').textContent = q ? (n ? n + ' il' : 'Bu adla il yok') : ''; };
  ara.addEventListener('input', suz);
  ara.addEventListener('keydown', e => { if (e.key === 'Enter') { const v = li.filter(l => !l.hidden); if (v.length === 1) location.href = $('a', v[0]).href; } });
}

// ---- bu yıl: veri/indisler/guncel/ (her gün yenilenir). İl değeri, atlastaki gibi hücrelerin enlem (cos) ağırlıklı ortalamasıdır.
const bol = $('#buyil');
if (bol) {
  const B = '/veri/indisler/guncel/', KOD = { T: 'TMEAN', TR: 'TR', X35: 'TX35', X30: 'TX30', FD: 'FD' };
  const AD = { TR: ['Tropikal gece', 'gece'], X35: ['35 °C ve üstü gün', 'gün'], X30: ['30 °C ve üstü gün', 'gün'], FD: ['Don günü', 'gün'] };
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const calis = async () => {
    const p = $('.bu-metin', bol);
    try {
      const r = await fetch(B + 'meta_cur.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status);
      const m = await r.json(); if (!(m.year > +bol.dataset.son)) { bol.hidden = true; return; } // yıl pakete girmiş; sayfa yeniden üretilmeli
      const kume = bol.dataset.h.split(' ').map(s => s.split('.').map(Number));
      const w = iy => Math.fround(Math.cos(Math.fround(Math.round((42.5 - iy * .1) * 10) / 10) * Math.PI / 180));
      const oku = async (ad, olcek) => {
        const q = await fetch(`${B}${ad}.bin?v=${encodeURIComponent(m.generated_utc || m.through)}`); if (!q.ok) throw new Error(ad + ' ' + q.status);
        const a = new Int16Array(await q.arrayBuffer()); if (a.length !== m.ncells) throw new Error(ad + ' boyut');
        let s = 0, t = 0; for (const [c, n, iy] of kume) { const k = w(iy); for (let i = c; i < c + n; i++) if (a[i] !== -32768) { s += a[i] * k; t += k; } }
        return t ? s * olcek / t : NaN;
      };
      const kod = ['T', ...bol.dataset.satir.split(' ')];
      const v = Object.fromEntries(await Promise.all(kod.map(async k => { const e = m.indices[KOD[k]]; return [k, await Promise.all([oku(KOD[k] + '_cur', e.scale), oku(KOD[k] + '_cur_normal', e.normal_scale)])]; })));
      const [, ay, gun] = m.through.split('-').map(Number), d = v.T[0] - v.T[1], tam = !m.partial;
      if (!kod.every(k => v[k].every(Number.isFinite))) throw new Error('eksik değer');
      $('#by').textContent = tam ? `${m.year} yılı nasıl geçti?` : `${m.year} nasıl gidiyor?`;
      const yon = f(Math.abs(d)) === '0,0' ? '1991–2020 ortalamasıyla aynı düzeyde' : `1991–2020 ortalamasından ${f(Math.abs(d))}\u00a0°C ${d > 0 ? 'yüksek' : 'düşük'}`;
      p.textContent = `1 Ocak–${gun} ${AY[ay - 1]} ${m.year} arasında ortalama sıcaklık ${f(v.T[0])}\u00a0°C. Bu değer, yılın aynı günlerinin ${yon}.${tam ? '' : ' Yıl bitmediği için sayılar değişecek.'}`;
      const t = document.createElement('table'); t.className = 'gun'; t.dataset.t = v.T.join(' ');
      t.innerHTML = `<caption>Yıl başından ${gun} ${AY[ay - 1]} gününe kadar, il geneli</caption><thead><tr><td></td><th scope="col">1991–2020</th><th scope="col">${m.year}</th></tr></thead><tbody>${kod.slice(1).map(k => `<tr data-k="${k}" data-v="${v[k].join(' ')}"><th scope="row">${AD[k][0]}</th><td>${f(v[k][1], 0)}</td><td>${f(v[k][0], 0)}</td></tr>`).join('')}</tbody>`;
      p.after(t); bol.dataset.hazir = '1';
    } catch (e) { console.warn('bu yılın verisi okunamadı', e); p.firstChild.textContent = 'Bu yılın verisi şu anda okunamadı. Sayfayı yenileyin ya da aynı bilgiye '; p.lastChild.textContent = ' bakın.'; }
  };
  if ('IntersectionObserver' in window) { const o = new IntersectionObserver(e => { if (e.some(q => q.isIntersecting)) { o.disconnect(); calis(); } }, { rootMargin: '600px' }); o.observe(bol); } else calis();
}
