// İki seçim haritasının ortak altlığı (yıllık/mevsimlik ve günlük seri): renkler atlasla aynıdır.
export const RENK = { su: '#cfe0e6', komsu: '#eceee8', turkiye: '#fbfbf7', kiyi: '#9faeae', il: '#8fa1a9', sinir: '#253e49', gol: '#7596a6' };
export const ALAN = [[35.6, 25.6], [42.3, 45.1]];
export function altlik(L, map, geo, renderer) {
  const ll = ring => ring.map(([x, y]) => [y, x]);
  const ekle = (halkalar, stil) => { for (const h of halkalar || []) L.polygon(ll(h), { renderer, interactive: false, ...stil }).addTo(map); };
  ekle(geo.land, { color: RENK.kiyi, weight: .8, fillColor: RENK.komsu, fillOpacity: 1 });
  ekle(geo.tr, { color: RENK.sinir, weight: 1.2, fillColor: RENK.turkiye, fillOpacity: 1 });
  ekle(geo.lakes, { color: RENK.gol, weight: .5, fillColor: RENK.su, fillOpacity: 1 });
  ekle(geo.provinces, { color: RENK.il, weight: .7, fill: false });
}
export const haritaAyar = { zoomSnap: .25, zoomDelta: .75, attributionControl: false, zoomControl: false, preferCanvas: true, maxBounds: [[30, 18], [46, 50]], maxBoundsViscosity: .9, scrollWheelZoom: false, keyboard: true };
// Dokunmatik ekranda, harita ilk görünümündeyken parmak hareketi sayfayı kaydırır; yakınlaştırılınca haritayı sürükler.
export const kaydirma = map => { let z0 = map.getZoom(); const f = () => { if (matchMedia('(pointer: coarse)').matches) map.dragging[map.getZoom() > z0 + .05 ? 'enable' : 'disable'](); }; map.on('zoomend', f); f(); return () => { z0 = map.getZoom(); f(); }; };   // dönen işlev: şimdiki görünümü ilk görünüm say
export const yakinlik = (L, map) => L.control.zoom({ position: 'topright', zoomInTitle: 'Yakınlaştır', zoomOutTitle: 'Uzaklaştır' }).addTo(map);
