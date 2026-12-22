# Aylık göstergeler, 1950–2025: yöntem

Kod: `ia/monthly/` (mcore.py tanımlar, extract.py günlük → aylık, package.py normal/eğilim/paket, current.py güncel yıl). Çalıştırma: `iklimanaliz-indices.yml`, `mode=monthly` (önce `monthly-test`). Drive'dan yalnız okur.

## Girdi
Doğrulanmış günlük dosyalar `Gunluk/t2m/T2m_daily_YYYY.nc` ve `Gunluk/tp/P_daily_YYYY.nc` (sha256 MANIFEST.csv ile). Saatlik veri yeniden okunmaz. Gün, sabit UTC+3 yerel gündür. Hesap saklanan tamsayılarla (0,01 °C; 0,01 mm) yapılır.

## Göstergeler (kod ve tanım yıllık paketle aynı; dönem takvim ayı)
| Kod | Aylık değer |
|---|---|
| TMEAN, TNMEAN, TXMEAN, DTR | geçerli günlerin günlük ortalama, en düşük, en yüksek sıcaklık ve Tmaks−Tmin ortalaması |
| TR, TX30, TX35, FD | Tmin > 20, Tmaks ≥ 30, Tmaks ≥ 35, Tmin < 0 °C olan gün sayısı |
| HDWN | saat 09–18'de ≥ 35 °C, ardından 21–05'in tamamında > 20 °C olan gün sayısı; **sıcak günün** tarihine yazılır. Ayın son günündeki olayın gecesi sonraki aya sarkar, olay yine sıcak günün ayında kalır |
| PTOT, PRCPTOT | bütün günlerin / ≥ 1 mm günlerin yağış toplamı |
| R1mm, R10mm, R20mm, Rx1day | ≥ 1, ≥ 10, ≥ 20 mm gün sayısı; en büyük günlük yağış |

Sayımların ve toplamların 12 aylık toplamı, Rx1day'in 12 aylık en büyüğü, ortalamaların geçerli gün ağırlıklı ortalaması yıllık pakete eşittir (package.py her koşuda denetler).
Aylığı üretilmeyenler: persantil göstergeleri, ardışık gün göstergeleri (WSDI, CSDI, CDD, CWD, Rx5day; ay sınırında bölünürler), SDII ve R95p ailesi, mevsim ortalama ve toplamları, SU, ID, TXx, TXn, TNx, TNn, HDD ve soğutma derece-günü.

## Eksik veri
Göstergenin kullandığı günlük değişkende geçerli günü ayın %95'inden az olan hücre-ay eksiktir (her ayda en çok 1 eksik güne izin verir). Eksik veri sıfır sayılmaz. Arşivde tek boşluk 1 Ocak 1950 yerel günüdür: Ocak 1950 30 günden hesaplanır (sayım en çok 1 gün, toplam bir günün yağışı kadar düşük olabilir). HDWN'de o gün tanımlıdır.

## Normal ve eğilim
Normal: aynı takvim ayının 1991–2020 ortalaması; 30 yılın hepsi gerekir. Eğilim: 1950–2025 ve 1981–2025, `ia/indices/trend.py` (Theil–Sen, 10 yıl başına; Hamed–Rao 1998 düzeltmeli Mann–Kendall; Benjamini–Hochberg, α_FDR = 0,10). FDR ailesi: gösterge × takvim ayı × dönem, sınanabilen Türkiye hücreleri. 12 ay ayrı ayrı sınandığı için aylar arası çoklu sınama ayrıca düzeltilmez.

**Seyrek ve doygun seriler.** Dönemde en sık görülen değerden farklı yıl sayısı 10'dan azsa (ör. Ocak'ta tropikal gece hep 0; Temmuz'da Tmaks ≥ 30 günü hep 31) eğilim **tanımsızdır**: eğim ve p yazılmaz, hücre FDR'ye girmez, haritada gri görünür. 10 eşiği bu çalışmanın seçimidir. Eşiği geçen ama çoğu yılı aynı değerde olan seride Sen eğimi 0 iken Mann–Kendall anlamlı çıkabilir; arayüz bunu ayrıca söyler.

## Paket: `veri/aylik/<KOD>_<AA>.ikz`
int16 [81][10617], IKZ2 (`ikz.py`, `v2/js/paket.js`), gzip + CRC32. Satırlar: 0–75 yıllar; 76 normal; 77–78 eğim; 79–80 p ve FDR (düşük bayt p·254, 255 tanımsız; yüksek bayt 1/0/2 = anlamlı/değil/sınanmadı). Değer ölçeği: sıcaklık 0,05 °C, PTOT ve PRCPTOT 0,2 mm, Rx1day 0,1 mm, sayımlar 1; paketin 60 MB altında kalması için seçildi. Normal ölçeği 0,01 (yağışta 0,1). Normal ve eğilim nicemlenmemiş değerden hesaplanır; tarayıcıda seriden yeniden hesaplanan p, dosyadakinden az miktarda farklı olabilir. Paket yeniden üretilirse `v2/js/aylik.js` içindeki `V` artırılır.

## Güncel yıl
`current.py` yalnız **tamamlanmış** ayları yazar (`veri/aylik/guncel/`). Sıcaklık ayı, son gününün HDWN bayrağı tanımlanınca (ertesi sabahın verisi gelince) tamamlanır. Günlük iş akışına bağlı değildir. Atlas bu dosyaları yalnız `veri/aylik/meta.json` içindeki `current` alanı `"guncel/meta_ay.json"` ise okur; şimdi `null`.
