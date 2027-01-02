// Gösterge meta verisi (Türkçe). Kodlar veri/indisler/meta.json ile aynıdır.
// dir: renk yönü, +1 = değer arttıkça daha sıcak, -1 = arttıkça daha soğuk (anomali/eğilim renginde kırmızı hep ısınma yönüdür)
// ramp: tek yönlü renk skalası: 'warm' sarıdan koyu kırmızıya, 'cold' açık maviden koyu maviye, 'coldrev' ters (düşük = koyu mavi)
const I = (ad, tanim, birim, dir = 1, ramp = 'warm', uzun = ad) => ({ ad, tanim, birim, dir, ramp, uzun });
// Yağış göstergeleri: yagis = true; toplam = anomali “normalin yüzdesi” olarak da gösterilebilir; dec/decA: hücre/alan ortalaması ondalık sayısı; tdec: eğim ondalığı.
// kod: gösterilen ETCCDI kodu; sıcaklıktaki CDD (soğutma derece-günü) ile çakışmaması için kuru dönem anahtarı hem pakette hem atlasta P_CDD.
// dir: +1 = değer arttıkça daha ıslak, −1 = daha kurak (CDD).
const P = (ad, tanim, birim, ramp, o = {}) => ({ ad, tanim, birim, dir: o.dir || 1, ramp, uzun: ad, yagis: true, kod: o.kod, toplam: !!o.toplam, dec: o.dec ?? 0, decA: o.decA ?? o.dec ?? 0, tdec: o.tdec ?? 1 });

export const GROUPS = [
  { ad: 'Sıcak uçlar', kodlar: ['TR', 'SU', 'TX30', 'TX35', 'HDWN', 'TXx', 'TNx'] },
  { ad: 'Soğuk uçlar', kodlar: ['FD', 'ID', 'TXn', 'TNn'] },
  { ad: 'Ortalamalar', kodlar: ['TMEAN', 'TXMEAN', 'TNMEAN', 'DTR', 'JJA_TMEAN', 'JJA_TXMEAN', 'JJA_TNMEAN', 'DJF_TMEAN', 'DJF_TXMEAN', 'DJF_TNMEAN'] },
  { ad: 'Persantil indisleri', kodlar: ['TX90p', 'TN90p', 'TX10p', 'TN10p', 'WSDI', 'CSDI'] },
  { ad: 'Derece-günler', kodlar: ['HDD', 'CDD'] },
  { ad: 'Yağış · toplamlar ve mevsimler', kodlar: ['PRCPTOT', 'PTOT', 'DJF_PTOT', 'MAM_PTOT', 'JJA_PTOT', 'SON_PTOT'], yagis: true },
  { ad: 'Yağış · gün sayıları', kodlar: ['R1mm', 'R10mm', 'R20mm', 'CWD', 'P_CDD'], yagis: true },
  { ad: 'Yağış · şiddet ve uçlar', kodlar: ['SDII', 'Rx1day', 'Rx5day', 'R95p', 'R99p', 'R95pTOT'], yagis: true },
  { ad: 'Buharlaşma talebi', kodlar: ['ET0'], yagis: true },
  { ad: 'Isı stresi (UTCI)', kodlar: ['UTCI32', 'UTCI38', 'UTCIGECE', 'UTCIMAX', 'UTCISERI'], isi: true },
  { ad: 'Isı stresi (UTCI) · bu yıl, süren ay dahil', kodlar: ['h32', 'h38', 'unrelieved_nights', 'dmax_mean', 'run32_max'], termal: true },
];

export const INDICES = {
  TR: I('Tropikal gece', 'Günlük en düşük sıcaklığın 20 °C’yi aştığı gün sayısı.', 'gün'),
  SU: I('Yaz günü', 'Günlük en yüksek sıcaklığın 25 °C’yi aştığı gün sayısı.', 'gün'),
  TX30: I('Sıcak gün, 30 °C ve üstü', 'Günlük en yüksek sıcaklığın en az 30 °C olduğu gün sayısı.', 'gün'),
  TX35: I('Çok sıcak gün, 35 °C ve üstü', 'Günlük en yüksek sıcaklığın en az 35 °C olduğu gün sayısı.', 'gün'),
  HDWN: I('Sıcak gün ve izleyen sıcak gece', 'Saat 09–18 arasında en az bir saatte 35 °C’ye ulaşılan ve ardından gelen gecenin (21–05) bütün saatlerinde 20 °C’nin aşıldığı gün sayısı.', 'gün'),
  TXx: I('Yılın en sıcak günü', 'Yıl içindeki en yüksek günlük en yüksek sıcaklık.', '°C'),
  TNx: I('Yılın en sıcak gecesi', 'Yıl içindeki en yüksek günlük en düşük sıcaklık.', '°C'),
  FD: I('Don günü', 'Günlük en düşük sıcaklığın 0 °C’nin altına indiği gün sayısı.', 'gün', -1, 'cold'),
  ID: I('Buzlu gün', 'Günlük en yüksek sıcaklığın bile 0 °C’nin altında kaldığı gün sayısı.', 'gün', -1, 'cold'),
  TXn: I('Yılın en soğuk günü', 'Yıl içindeki en düşük günlük en yüksek sıcaklık.', '°C', 1, 'coldrev'),
  TNn: I('Yılın en soğuk gecesi', 'Yıl içindeki en düşük günlük en düşük sıcaklık.', '°C', 1, 'coldrev'),
  TMEAN: I('Yıllık ortalama sıcaklık', 'Günlük ortalama sıcaklıkların (24 saatlik değerlerin ortalaması) yıllık ortalaması.', '°C'),
  TXMEAN: I('Ortalama en yüksek sıcaklık', 'Günlük en yüksek sıcaklıkların yıllık ortalaması.', '°C'),
  TNMEAN: I('Ortalama en düşük sıcaklık', 'Günlük en düşük sıcaklıkların yıllık ortalaması.', '°C'),
  DTR: I('Günlük sıcaklık aralığı', 'Günlük en yüksek ile en düşük sıcaklık arasındaki farkın yıllık ortalaması.', '°C'),
  JJA_TMEAN: I('Yaz (HAZ–AĞU) ortalama sıcaklığı', 'Haziran–Ağustos günlük ortalama sıcaklıklarının ortalaması.', '°C'),
  JJA_TXMEAN: I('Yaz ortalama en yüksek sıcaklığı', 'Haziran–Ağustos günlük en yüksek sıcaklıklarının ortalaması.', '°C'),
  JJA_TNMEAN: I('Yaz ortalama en düşük sıcaklığı', 'Haziran–Ağustos günlük en düşük sıcaklıklarının ortalaması.', '°C'),
  DJF_TMEAN: I('Kış (ARA–ŞUB) ortalama sıcaklığı', 'Aralık–Şubat günlük ortalama sıcaklıklarının ortalaması. Kış, Ocak’ın yılına yazılır (2025 kışı = Aralık 2024 – Şubat 2025); 1950 kışı yoktur.', '°C'),
  DJF_TXMEAN: I('Kış ortalama en yüksek sıcaklığı', 'Aralık–Şubat günlük en yüksek sıcaklıklarının ortalaması (Ocak’ın yılına yazılır).', '°C'),
  DJF_TNMEAN: I('Kış ortalama en düşük sıcaklığı', 'Aralık–Şubat günlük en düşük sıcaklıklarının ortalaması (Ocak’ın yılına yazılır).', '°C'),
  TX90p: I('Sıcak günler', 'Günlük en yüksek sıcaklığın, aynı takvim gününün 1961–1990 dönemindeki 90. persantilini aştığı günlerin payı.', '% gün'),
  TN90p: I('Sıcak geceler', 'Günlük en düşük sıcaklığın, aynı takvim gününün 1961–1990 dönemindeki 90. persantilini aştığı günlerin payı.', '% gün'),
  TX10p: I('Serin günler', 'Günlük en yüksek sıcaklığın 1961–1990 dönemindeki 10. persantilin altında kaldığı günlerin payı.', '% gün', -1, 'cold'),
  TN10p: I('Serin geceler', 'Günlük en düşük sıcaklığın 1961–1990 dönemindeki 10. persantilin altında kaldığı günlerin payı.', '% gün', -1, 'cold'),
  WSDI: I('Sıcak dönem süresi (WSDI)', 'En az 6 ardışık günün en yüksek sıcaklığı 90. persantilin üstünde kaldığı dönemlerde geçen gün sayısı.', 'gün'),
  CSDI: I('Soğuk dönem süresi (CSDI)', 'En az 6 ardışık günün en düşük sıcaklığı 10. persantilin altında kaldığı dönemlerde geçen gün sayısı.', 'gün', -1, 'cold'),
  HDD: I('Isıtma derece-günü', 'Günlük ortalaması 15 °C ve altında olan günler için 18 °C ile günlük ortalama arasındaki farkların toplamı (Eurostat).', '°C gün', -1, 'cold'),
  CDD: I('Soğutma derece-günü', 'Günlük ortalaması 24 °C ve üstünde olan günler için günlük ortalama ile 21 °C arasındaki farkların toplamı (Eurostat).', '°C gün'),

  // ---- Yağış (ERA5-Land tp, Türkiye yerel günü UTC+3, ıslak gün ≥ 1 mm): veri/yagis/
  PRCPTOT: P('Yıllık yağış toplamı (ıslak günler)', 'Günlük yağışın en az 1 mm olduğu (ıslak) günlerin yağış toplamı (ETCCDI PRCPTOT).', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  PTOT: P('Yıllık toplam yağış (tüm günler)', 'Bütün günlerin yağış toplamı; 1 mm’nin altındaki çise günleri de içerir. ERA5-Land’de çise payı yüksektir, bu yüzden PRCPTOT’tan farklıdır.', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  DJF_PTOT: P('Kış (ARA–ŞUB) yağışı', 'Aralık–Şubat yağış toplamı (Ocak’ın yılına yazılır; 1950 kışı yoktur).', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  MAM_PTOT: P('İlkbahar (MAR–MAY) yağışı', 'Mart–Mayıs yağış toplamı.', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  JJA_PTOT: P('Yaz (HAZ–AĞU) yağışı', 'Haziran–Ağustos yağış toplamı.', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  SON_PTOT: P('Sonbahar (EYL–KAS) yağışı', 'Eylül–Kasım yağış toplamı.', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  R1mm: P('Islak gün sayısı (≥ 1 mm)', 'Günlük yağışın en az 1 mm olduğu gün sayısı.', 'gün', 'green', { dec: 0, decA: 1, tdec: 2 }),
  R10mm: P('Kuvvetli yağışlı gün (≥ 10 mm)', 'Günlük yağışın en az 10 mm olduğu gün sayısı.', 'gün', 'green', { dec: 0, decA: 1, tdec: 2 }),
  R20mm: P('Çok kuvvetli yağışlı gün (≥ 20 mm)', 'Günlük yağışın en az 20 mm olduğu gün sayısı.', 'gün', 'green', { dec: 0, decA: 1, tdec: 2 }),
  CWD: P('En uzun ıslak dönem (CWD)', 'Yıl içindeki en uzun ardışık ıslak gün (≥ 1 mm) serisi. Seri yıl sonunda kesilir.', 'gün', 'green', { dec: 0, decA: 1, tdec: 2 }),
  P_CDD: P('En uzun kuru dönem (CDD)', 'Yıl içindeki en uzun ardışık kuru gün (< 1 mm) serisi. Seri yıl sonunda kesilir; yılın iki ucundaki kuru günler o yılın serisine ayrı ayrı girer.', 'gün', 'dry', { kod: 'CDD', dir: -1, dec: 0, decA: 1, tdec: 2 }),
  SDII: P('Yağış şiddeti (SDII)', 'Islak günlerdeki ortalama yağış: PRCPTOT bölü ıslak gün sayısı.', 'mm/gün', 'cold', { dec: 1, decA: 2, tdec: 3 }),
  Rx1day: P('En yağışlı gün (Rx1day)', 'Yıl içindeki en büyük günlük yağış.', 'mm', 'cold', { dec: 1, tdec: 2 }),
  Rx5day: P('En yağışlı 5 gün (Rx5day)', 'Yıl içindeki en büyük ardışık 5 günlük yağış toplamı.', 'mm', 'cold', { dec: 1, tdec: 2 }),
  R95p: P('Çok ıslak günlerin yağışı (R95p)', 'Günlük yağışı, 1961–1990 ıslak gün yağışlarının 95. persantilini aşan günlerin yağış toplamı.', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  R99p: P('Aşırı ıslak günlerin yağışı (R99p)', 'Günlük yağışı, 1961–1990 ıslak gün yağışlarının 99. persantilini aşan günlerin yağış toplamı.', 'mm', 'cold', { toplam: true, dec: 0, tdec: 1 }),
  R95pTOT: P('Çok ıslak günlerin payı (R95pTOT)', 'R95p’nin PRCPTOT içindeki payı.', '%', 'cold', { dec: 1, decA: 1, tdec: 2 }),
};

// ---- Isı stresi (UTCI), yıllık, 1950'den bugüne: veri/isi/ (üreten: tubitak-era5-drive ia/thermal/arsiv.py). isi: true
const U = (ad, tanim, birim) => ({ ...I(ad, tanim, birim), isi: true });
Object.assign(INDICES, {
  UTCI32: U('Yılda kuvvetli ısı stresi saati (UTCI ≥ 32 °C)', 'Saatlik UTCI’nin en az 32 °C olduğu saat sayısı (kuvvetli ısı stresi ve üstü).', 'saat'),
  UTCI38: U('Yılda çok kuvvetli ısı stresi saati (UTCI ≥ 38 °C)', 'Saatlik UTCI’nin en az 38 °C olduğu saat sayısı (çok kuvvetli ısı stresi ve üstü).', 'saat'),
  UTCIGECE: U('Yılda rahatlamasız gece', 'Gündüz (saat 09–18) en az bir saat UTCI 32 °C’ye ulaşan günü izleyen gecede (21–05) UTCI’nin 26 °C’nin altına indiği saat sayısı 3’ten azsa o gece rahatlamasızdır.', 'gece'),
  UTCIMAX: U('Yazın günlük en yüksek UTCI ortalaması', 'Haziran–Ağustos günlük en yüksek UTCI değerlerinin ortalaması.', '°C'),
  UTCISERI: U('Yılın en uzun kesintisiz ısı stresi (UTCI ≥ 32 °C)', 'Yıl içinde UTCI’nin ardışık saatlerde en az 32 °C kaldığı en uzun süre.', 'saat'),
});

// ---- Buharlaşma talebi, yıllık: veri/su/ (üreten: tubitak-era5-drive ia/et0/iklim.py). su: true; renkler yağış ailesinden (kahverengi = kurutucu yön)
INDICES.ET0 = { ...P('Yıllık buharlaşma talebi', 'İyi sulanan bir çim yüzeyinin yılda buharlaştırıp terleyeceği su (FAO-56 Penman-Monteith; sıcaklık, nem, rüzgâr ve güneşlenmeden). Gerçekleşen buharlaşma değildir; toprak kuruysa gerçek kayıp daha azdır.', 'mm', 'dry', { dir: -1, dec: 0, tdec: 1 }), su: true };

// Açık istasyon verisiyle karşılaştırmanın kısa sonucu (tubitak-era5-drive ia/validation/sonuc/*_gostergeler.csv); gösterge tanımının sonuna eklenir
const NOT = {
  TR: 'Bu sayı istasyonlarla zayıf uyuşur, yıldan yıla değişimi de.',
  TNx: 'Yıldan yıla değişimi istasyonlarla zayıf uyuşur.',
  SU: 'İstasyonlarda gün sayısı çoğu yerde daha yüksektir; yıllar arası fark daha güvenilirdir.',
  TX30: 'İstasyonlarda gün sayısı çoğu yerde daha yüksektir; yıllar arası fark daha güvenilirdir.',
  TX35: 'İstasyonlarda gün sayısı çoğu yerde daha yüksektir; yıllar arası fark daha güvenilirdir.',
  TXx: 'İstasyonlarda çoğu yerde 2–3 °C daha yüksektir.',
  TNn: 'İstasyonlarda çoğu yerde 2–3 °C daha yüksektir.',
  FD: 'İstasyonlarda gün sayısı çoğu yerde daha düşüktür; yıllar arası fark daha güvenilirdir.',
  DTR: 'İstasyonlardaki aralık daha geniştir; yıldan yıla uyum da zayıftır (yalnız 6 istasyonla sınandı).',
  TXMEAN: 'İstasyonlarda çoğu yerde yaklaşık 2 °C daha yüksektir.',
  JJA_TXMEAN: 'İstasyonlarda çoğu yerde yaklaşık 2 °C daha yüksektir.',
  R1mm: 'Yalnız 49 istasyonla yapılan karşılaştırmada gün sayısı yağmurölçerlerden fazla çıktı.',
  R20mm: 'Yalnız 49 istasyonla yapılan karşılaştırmada gün sayısı yağmurölçerlerden az çıktı.',
  CWD: 'Yalnız 49 istasyonla yapılan karşılaştırmada dönem yağmurölçerlerden uzun çıktı.',
  P_CDD: 'Yalnız 49 istasyonla yapılan karşılaştırmada dönem yağmurölçerlerden kısa çıktı.',
  SDII: 'Yalnız 49 istasyonla yapılan karşılaştırmada yağmurölçerlerden düşük çıktı.',
  Rx1day: 'Yalnız 49 istasyonla yapılan karşılaştırmada yağmurölçerlerden düşük çıktı, yıldan yıla uyumu da zayıftı.',
};
for (const k in NOT) INDICES[k].not = NOT[k];

export const MODES = [
  { id: 'yil', ad: 'Yıl' },
  { id: 'anomali', ad: 'Anomali' },
  { id: 'normal', ad: 'Normal' },
  { id: 'egilim', ad: 'Eğilim' },
  { id: 'fark', ad: 'Dönem farkı' },
];

// ---- Termal konfor (UTCI): veri/termal/. Zaman yapısı farklıdır (aylık + yıllık), bu yüzden ayrı tanımlanır.
// jja: Yaz toplamı nasıl bulunur: 'sum' aylık toplam, 'max' aylık en büyük, 'file' yıllık dosya zaten JJA ortalaması.
// edges: açık sınıf sınırları (9 sınıf); ay ve yıl/yaz için ayrı, böylece harita aylar arasında karşılaştırılabilir kalır.
const T = (ad, tanim, birim, jja, aylik, yillik, uzun) => ({ ad, tanim, birim, dir: 1, ramp: 'warm', uzun: uzun || ad, termal: true, jja, edges: { ay: aylik, yil: yillik } });
export const THERMAL = {
  h32: T('Kuvvetli ısı stresi saati (UTCI ≥ 32 °C)', 'Saatlik UTCI’nin en az 32 °C olduğu saat sayısı (kuvvetli ısı stresi ve üstü).', 'saat', 'sum',
    [1, 10, 30, 60, 100, 160, 250, 350], [1, 50, 150, 300, 500, 750, 1000, 1400]),
  h38: T('Çok kuvvetli ısı stresi saati (UTCI ≥ 38 °C)', 'Saatlik UTCI’nin en az 38 °C olduğu saat sayısı (çok kuvvetli ısı stresi ve üstü).', 'saat', 'sum',
    [1, 5, 15, 40, 80, 130, 200, 280], [1, 10, 50, 100, 200, 400, 600, 850]),
  unrelieved_nights: T('Rahatlamasız gece', 'Gündüz (saat 09–18) en az bir saat UTCI 32 °C’ye ulaşan günü izleyen gecede (21–05) UTCI’nin 26 °C’nin altına inen saat sayısı 3’ten azsa o gece rahatlamasızdır. Birim: gece sayısı.', 'gece', 'sum',
    [1, 2, 4, 7, 10, 15, 20, 25], [1, 3, 8, 15, 25, 35, 45, 55]),
  dmax_mean: T('Günlük en yüksek UTCI ortalaması', 'Günlük en yüksek UTCI’nin ortalaması. Aylık görünümde her ay için, yıllık seçenekte yaz (HAZ–AĞU) ortalaması.', '°C', 'file',
    [0, 10, 20, 26, 32, 38, 42, 46], [0, 10, 20, 26, 32, 38, 42, 46]),
  run32_max: T('En uzun kesintisiz sıcak seri (UTCI ≥ 32 °C)', 'Dönem içinde başlayan, UTCI’nin ardışık saatlerde en az 32 °C kaldığı en uzun süre.', 'saat', 'max',
    [1, 4, 7, 9, 11, 13, 15, 17], [1, 4, 7, 9, 11, 13, 15, 17]),
};
for (const k in THERMAL) INDICES[k] = THERMAL[k];
export const THERMAL_STRESS = [[26, 'orta ısı stresi'], [32, 'kuvvetli ısı stresi'], [38, 'çok kuvvetli ısı stresi'], [46, 'aşırı ısı stresi']];
