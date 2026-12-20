# İklimAnaliz ana sayfa (önizleme)

Bu klasör canlı siteyi değiştirmez; `atlas.iklimanaliz.com.tr/anasayfa/` altında yayımlanan bir önizlemedir. Atlas dosyalarına dokunmaz, atlastan bağlanmaz (`noindex`).

- `index.html`, `css/anasayfa.css`, `js/` (ES modülleri), `fonts/` (Newsreader, IBM Plex Sans; OFL, kendi sunucumuzda), `assets/` (açık zemin logo)
- three.js: `cdn.jsdelivr.net/npm/three@0.180.0` (sabit sürüm). Yüklenemezse, WebGL yoksa, `prefers-reduced-motion` açıksa veya düşük donanımda düz harita (Canvas 2B) gösterilir. `?duz=1` düz haritayı zorlar.
- Sayfadaki hiçbir sayı sentetik değildir. “Bugünün verisi” `data/hero.bin` içinden tarayıcıda hesaplanır.

## Hero veri dosyası: `data/hero.bin` + `data/hero.json`

`hero.bin` (küçük uç, little-endian):

| bayt | alan |
|---|---|
| 0–3 | `IKH1` |
| 4–5 | uint16 N (hücre sayısı) |
| 6–7 | uint16 F (çerçeve sayısı) |
| 8 … 8+N | uint8 `ix`: boylam indeksi, lon = 25,0 + ix × 0,1 |
| … +N | uint8 `iy`: enlem indeksi, lat = 42,5 − iy × 0,1 |
| sonra F × N | her çerçeve için N değer (dtype `hero.json`’da; şimdi uint8, gerçek = ham × `scale`) |

`hero.json`: `dtype`, `scale`, `origin`, `source`, `through` (son veri tarihi), `clock`, `indicators`, `frames` (her çerçeve için `{ind, year, month}`; çerçeve sırası `hero.bin` ile aynı), `cities` (il merkezleri `[ad, lon, lat]`), `outline` ve `provinces` (sınırlar, derece × 100 tamsayı).

Önizlemedeki çerçeveler: iki gösterge (tropikal gece `tn`, sıcak gün ve izleyen gece `ev`) × 2025 ve 2026 × 12 ay (aylık sayım; 2025 Aralık, 2026 ile karşılaştırılabilsin diye 1–14 Aralık). Tarayıcı Ocak’tan seçilen aya kümülatif toplamı hesaplar. Hücreler: Türkiye sınırı içindeki, göl olmayan 7.958 ERA5-Land 0,1° kara hücresi. Kaynak: atlasın `series.js`/`grid.csv` dosyaları (derleme sırasında `grid.csv` toplamlarıyla doğrulanır).

Yeni arşiv (1950–2026 yıllık anomali) aynı biçimle gelir: `dtype: "int8"`, `scale: 0.05` (°C) gibi, `frames` yıl listesi; `data.js` içindeki `loadHero` ve `anasayfa.js` içindeki çerçeve seçimi o zaman yıllara uyarlanır. Dosya boyutu: 77 yıl × ~8.000 hücre ≈ 0,6 MB ham.

Yeniden üretmek: `cd data && python3 build_hero.py` (numpy, matplotlib gerekir).
