# İklimAnaliz Atlas

İklimAnaliz Türkiye iklim atlasının statik web yayını: `atlas.iklimanaliz.com.tr`.

Bu depo yalnızca yayımlanan dosyaları içerir. Veri işleme kodu ve erişim anahtarları ayrı, özel bir depoda tutulur. Dosyalar otomatik üretilir, elle düzenlenmemelidir.

- `index.html`: Türkiye sıcaklık atlası (ERA5-Land, 0,1°, günlük Tmin/Tmax türevleri)
- `gelecek.html`: CMIP6 yaz sıcaklığı projeksiyonları (pilot, 5 model)
- `coverage.json`: son veri tarihi

Veri: Copernicus Climate Change Service, ERA5-Land (doi:10.24381/cds.e2161bac). CMIP6 (WCRP), Google Cloud CMIP6 arşivi. Sınırlar: Natural Earth. Harita kütüphanesi: Leaflet (BSD-2, `leaflet-license.txt`).
