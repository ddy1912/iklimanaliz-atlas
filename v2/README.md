# Atlas v2 (önizleme)

`atlas.iklimanaliz.com.tr/v2/`: 1950–2025 yıllık sıcaklık göstergeleri, 0,1° ERA5-Land. Kök dizindeki v1 dosyaları (günlük işlem hattı tarafından yeniden yazılır) kullanılmaz ve değiştirilmez.

- `index.html`, `css/atlas2.css`, `js/` (ES modülleri; derleme adımı yok), `vendor/` (Leaflet 1.x kopyası), `assets/relief.webp` (v1 kabartmasının Türkiye çevresine kırpılmış, küçültülmüş kopyası), `data/` (sınırlar `geo.json`, il merkezleri `iller.json`).
- Veri: `../veri/indisler/` (`meta.json` ve `../veri/indisler/METHODS.md`). Gösterge dosyaları (her biri ≈ 1,7 MB) yalnızca seçilince yüklenir.
- `js/core.js` DOM içermez; tarayıcıda ve Node'da aynı kod çalışır (Sen eğimi, Hamed–Rao p, alan ağırlıklı ortalama).
- Adres: `?g=GÖSTERGE&m=yil|anomali|normal|egilim|fark&y=YIL&d=1981-2025&a=1961&b=1996&h=HÜCRE|il=iladı&nb=1`.

## Araçlar

- `tools/build_provinces.py`: `veri/indisler/province_of_cell.bin`, `data/iller.json` (il MERKEZİ koordinatları; geonamescache), `data/geo.json`.
- `tools/test_numbers.mjs`: `node v2/tools/test_numbers.mjs`; İzmir 2025 TR = 69, TX35 = 59, Kırşehir TR = 8, Türkiye ortalaması Tmean eğimi (+0,547 °C/10 yıl), tarayıcı p değerleri ile dosya p değerlerinin uyumu, il ataması.
