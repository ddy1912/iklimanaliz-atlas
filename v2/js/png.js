// Haritayı PNG olarak indirir. Harita map.js'deki ortak çizimle, renkler ve sınıflar ekrandaki katmandan gelir; burada yalnız sayfa düzeni vardır.
const W = 2000, PAY = 64, INK = '#162e40', KIRMIZI = '#a7311d', MUTED = '#4a5f6d', PAPER = '#fcfcfa', BOS = '#edeee9';
const SERIF = 'Newsreader, Georgia, serif', SANS = '"IBM Plex Sans", Arial, sans-serif';

// Sözcükleri satırlara böler
function satirla(ctx, metin, en) {
  const out = []; let s = '';
  for (const w of metin.split(' ')) { const t = s ? s + ' ' + w : w; if (s && ctx.measureText(t).width > en) { out.push(s); s = w; } else s = t; }
  return s ? [...out, s] : out;
}

export async function ciz(b, harita) {
  const F = { baslik: '420 66px ' + SERIF, alt: '400 31px ' + SANS, dikkat: '600 31px ' + SANS, birim: '600 32px ' + SANS, sayi: '500 30px ' + SANS, not: '400 28px ' + SANS };
  // Yazı tipleri alfabe parçalarına ayrılmış: metin verilince gereken parçalar yüklenir
  const metin = Object.values(b).filter(x => typeof x === 'string').join(' ') + b.edges.join(' ');
  if (document.fonts) await Promise.all(Object.values(F).map(f => document.fonts.load(f, metin).catch(() => {})));

  const cv = document.createElement('canvas'), ctx = cv.getContext('2d'), en = W - 2 * PAY;
  ctx.font = F.baslik;
  let boy = 66; // uzun başlık önce biraz küçülür, sığmazsa ikinci satıra geçer
  while (boy > 56 && ctx.measureText(b.baslik).width > en) { boy -= 2; F.baslik = `420 ${boy}px ${SERIF}`; ctx.font = F.baslik; }
  const baslik = satirla(ctx, b.baslik, en); ctx.font = F.alt;
  const alt = satirla(ctx, b.alt, en); ctx.font = F.dikkat;
  const dikkat = b.dikkat ? satirla(ctx, b.dikkat, en) : []; // tek cümlelik veri uyarısı
  const yBaslik = 92, yAlt = yBaslik + (baslik.length - 1) * boy * 1.12 + 56, yDikkat = yAlt + alt.length * 40 + 4, yHarita = Math.round((dikkat.length ? yDikkat + (dikkat.length - 1) * 40 : alt.length ? yAlt + (alt.length - 1) * 40 : yAlt - 56) + 34), hHarita = harita.turkeyHeight(W);
  const yLej = yHarita + hHarita + 36, yKaynak = yLej + 156;
  cv.width = W; cv.height = yKaynak + 40;

  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, cv.height);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.font = F.baslik; ctx.fillStyle = INK; baslik.forEach((s, i) => ctx.fillText(s, PAY, yBaslik + i * boy * 1.12));
  ctx.font = F.alt; ctx.fillStyle = MUTED; alt.forEach((s, i) => ctx.fillText(s, PAY, yAlt + i * 40));
  ctx.font = F.dikkat; ctx.fillStyle = KIRMIZI; dikkat.forEach((s, i) => ctx.fillText(s, PAY, yDikkat + i * 40));

  ctx.save(); ctx.translate(0, yHarita); harita.drawTurkey(ctx, b.katman, W); ctx.restore();

  // lejant: solda birim, ortada renk çubuğu, sağda veri yok / anlamlı değil
  const n = b.palette.length, hC = 40; ctx.font = F.birim; ctx.fillStyle = INK; ctx.fillText(b.birim, PAY, yLej + 31);
  const x0 = PAY + Math.max(110, ctx.measureText(b.birim).width + 32), ek = [b.bos && ['bos', b.bos], b.soluk && ['soluk', b.soluk]].filter(Boolean);
  ctx.font = F.not; const ekEn = ek.length ? 52 + Math.max(...ek.map(e => ctx.measureText(e[1]).width)) : 0;
  const cw = Math.min(140, Math.floor((W - PAY - x0 - (ekEn ? ekEn + 56 : 0)) / n));
  const cerceve = (x, y, w, h) => { ctx.strokeStyle = 'rgba(22,46,64,.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h); };
  b.palette.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect(x0 + i * cw, yLej, cw, hC); }); cerceve(x0, yLej, n * cw, hC);
  ctx.font = F.sayi; ctx.fillStyle = INK; ctx.textAlign = 'center';
  const sig = Math.max(...b.edges.map(e => ctx.measureText(e).width)) + 14 > cw ? 2 : 1;
  b.edges.forEach((e, i) => { const x = x0 + (i + 1) * cw; ctx.fillRect(x - 1, yLej + hC, 2, 9); if (i % sig === 0) ctx.fillText(e, x, yLej + hC + 42); });
  ctx.textAlign = 'left'; ctx.font = F.not;
  ek.forEach(([tur, ad], i) => {
    const x = W - PAY - ekEn, y = yLej + i * 48; ctx.fillStyle = tur === 'bos' && b.bosRenk || BOS; ctx.fillRect(x, y, 38, 34);
    if (tur === 'soluk') { ctx.globalAlpha = .34; ctx.fillStyle = b.palette[n - 3]; ctx.fillRect(x, y, 38, 34); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(22,46,64,.62)'; for (const dx of [9.5, 28.5]) for (const dy of [9, 25]) { ctx.beginPath(); ctx.arc(x + dx, y + dy, 2.6, 0, 7); ctx.fill(); } }
    cerceve(x, y, 38, 34); ctx.fillStyle = INK; ctx.fillText(ad, x + 52, y + 27);
  });

  ctx.fillStyle = MUTED; ctx.fillText(b.kaynak, PAY, yKaynak);
  if (b.uyari) { ctx.textAlign = 'right'; ctx.fillStyle = INK; ctx.fillText(b.uyari, W - PAY, yKaynak); }
  return cv;
}

export async function indir(b, harita) {
  const cv = await ciz(b, harita), blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  if (!blob) throw new Error('PNG üretilemedi');
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = b.dosya;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
