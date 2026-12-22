# Atlas v2 (önizleme)

`atlas.iklimanaliz.com.tr/v2/`: 1950–2025 yıllık sıcaklık göstergeleri, 0,1° ERA5-Land. Kök dizindeki v1 dosyaları (günlük işlem hattı tarafından yeniden yazılır) kullanılmaz ve değiştirilmez.

- `index.html`, `css/atlas2.css`, `js/` (ES modülleri; derleme adımı yok), `vendor/` (Leaflet 1.x kopyası), `assets/relief.webp` (v1 kabartmasının Türkiye çevresine kırpılmış, küçültülmüş kopyası), `data/` (sınırlar `geo.json`, il merkezleri `iller.json`).
- Veri: `../veri/indisler/` (`meta.json` ve `../veri/indisler/METHODS.md`). Gösterge dosyaları (her biri ≈ 1,7 MB) yalnızca seçilince yüklenir.
- `js/core.js` DOM içermez; tarayıcıda ve Node'da aynı kod çalışır (Sen eğimi, Hamed–Rao p, alan ağırlıklı ortalama).
- Adres: `?g=GÖSTERGE&m=yil|anomali|normal|egilim|fark&y=YIL&d=1981-2025&a=1961&b=1996&h=HÜCRE|il=iladı&nb=1`; aylık kip `&ay=1…12` (yoksa yıllık).

## Araçlar

- `tools/build_provinces.py`: `veri/indisler/province_of_cell.bin`, `data/iller.json` (il MERKEZİ koordinatları; geonamescache), `data/geo.json`.
- `tools/test_numbers.mjs`: `node v2/tools/test_numbers.mjs`; İzmir 2025 TR = 69, TX35 = 59, Kırşehir TR = 8, Türkiye ortalaması Tmean eğimi (+0,547 °C/10 yıl), tarayıcı p değerleri ile dosya p değerlerinin uyumu, il ataması.

## Güncel yıl (yıl içi, kesin değil)

`../veri/indisler/guncel/` günlük işlem hattı tarafından yazılır (`ia/ytd/` ve `ia/publish_atlas.py`, `tubitak-era5-drive` deposu): `meta_cur.json` (yıl, son gün, `partial`), her gösterge için `KOD_cur.bin` (yıl başından bugüne, `scale`) ve `KOD_cur_normal.bin` (1991–2020’nin **aynı takvim penceresindeki** ortalaması, `normal_scale`), hücre başına int16. Arayüz bunları yalnızca `meta_cur.year == meta.years.last + 1` ise kullanır; dosyalar yoksa atlas 1950–2025 ile çalışır. Yıl çubuğunun son basamağı (Yıl ve Anomali), hücre/il grafiğinin taralı son çubuğu ve Türkiye şeridi bunu gösterir. Normal, eğilim ve dönem farkı 1950–2025 kalır. Yıllık bakım: `tubitak-era5-drive/ia/YILLIK_BAKIM.md`.

## Sıkıştırılmış yıllık diziler (`veri/<aile>/paket/<KOD>.ikz`)

Kök atlas yıllık diziyi `<KOD>.bin` yerine bu kopyadan okur (46 göstergede toplam 74,2 → 28,1 MB; TMEAN 1.614 → 452 KB). İçerik `.bin` ile bit düzeyinde aynıdır: yıl ve komşu hücre farkı, bayt ayırma, gzip. Çözücü `v2/js/paket.js`; CRC32 tutmazsa, dosya yoksa ya da `DecompressionStream` desteklenmiyorsa özgün `.bin` yüklenir. `/analiz/` `.bin` dosyalarını okumayı sürdürür, bu yüzden `.bin` dosyaları silinmez.

`.bin` dosyaları yeniden üretilirse: `node v2/tools/paketle.mjs`, ardından `node v2/tools/paketle.mjs --denetle` ve `app.js` içindeki `PAKET_V` ile `index.html` içindeki `app.js?v=` artırılır. `test_numbers.mjs` eşitliği de denetler.

## Aylık kip (`veri/aylik/<KOD>_<AA>.ikz`)

Dönem denetiminde “Aylık” seçilince `js/aylik.js` (tanımlar, sabit renk sınırları, okuyucu), `veri/aylik/meta.json` ve yalnız seçilen gösterge × ay dosyası yüklenir. İlk açılışta bunların hiçbiri istenmez. 15 gösterge × 12 ay; satırlar: 76 yıl, normal, iki eğim, iki p+FDR (`meta.json` `rows`). Kodlama IKZ2 (`js/paket.js` `decode2`); `.bin` yedeği yoktur, `DecompressionStream` olmayan tarayıcıda uyarı gösterilir ve yıllık görünüm açık kalır.

Üretici: `tubitak-era5-drive` `ia/monthly/` (yöntem `veri/aylik/METHODS.md`). Paket yeniden üretilirse `aylik.js` içindeki `V` ve onu çağıran `aylik.js?v=` / `app.js?v=` artırılır. Aylığı olan göstergeler `app.js` `AY_KOD` ve `aylik.js` `SINIR` içinde aynı olmalıdır (`test_numbers.mjs` denetler). `meta.json` `current` alanı `"guncel/meta_ay.json"` yapılırsa güncel yılın tamamlanmış ayları yıl çubuğunun son basamağı olur; şimdi `null`.
