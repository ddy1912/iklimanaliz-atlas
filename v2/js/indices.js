// Gösterge meta verisi (Türkçe). Kodlar veri/indisler/meta.json ile aynıdır.
// dir: renk yönü, +1 = değer arttıkça daha sıcak, -1 = arttıkça daha soğuk (anomali/eğilim renginde kırmızı hep ısınma yönüdür)
// ramp: tek yönlü renk skalası: 'warm' sarıdan koyu kırmızıya, 'cold' açık maviden koyu maviye, 'coldrev' ters (düşük = koyu mavi)
const I = (ad, tanim, birim, dir = 1, ramp = 'warm', uzun = ad) => ({ ad, tanim, birim, dir, ramp, uzun });

export const GROUPS = [
  { ad: 'Sıcak uçlar', kodlar: ['TR', 'SU', 'TX30', 'TX35', 'HDWN', 'TXx', 'TNx'] },
  { ad: 'Soğuk uçlar', kodlar: ['FD', 'ID', 'TXn', 'TNn'] },
  { ad: 'Ortalamalar', kodlar: ['TMEAN', 'TXMEAN', 'TNMEAN', 'DTR', 'JJA_TMEAN', 'JJA_TXMEAN', 'JJA_TNMEAN', 'DJF_TMEAN', 'DJF_TXMEAN', 'DJF_TNMEAN'] },
  { ad: 'Persantil indisleri', kodlar: ['TX90p', 'TN90p', 'TX10p', 'TN10p', 'WSDI', 'CSDI'] },
  { ad: 'Derece-günler', kodlar: ['HDD', 'CDD'] },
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
};

export const MODES = [
  { id: 'yil', ad: 'Yıl' },
  { id: 'anomali', ad: 'Anomali' },
  { id: 'normal', ad: 'Normal 1991–2020' },
  { id: 'egilim', ad: 'Eğilim' },
  { id: 'fark', ad: 'Dönem farkı' },
];
