// Leaflet üzerinde tuval katmanı: 0,1° hücreler, kabartma, sınırlar, il merkezi etiketleri.
// Çizim mantığı atlas v1 (carto.js) ile aynı dünya koordinatlarını kullanır (Web Mercator, zoom 8'de 65536 px).
import { GRID, cellAt } from './core.js';

const toX = x => (x + 180) / 360 * 65536, toY = y => (1 - Math.asinh(Math.tan(y * Math.PI / 180)) / Math.PI) * 32768;
const WATER = '#cfe0e6', LAND = '#f3f3ec', INK = '#162e40';
// Kabartma görüntüsü (v2/assets/relief.webp) dünya koordinatında bu dikdörtgeni kaplar (zoom 8 pikseli)
export const RELIEF_BOX = { x: 36954, y: 23830, w: 4372, h: 2350 };

export function createMap(host, o) {
  const L = window.L, { geo, cells } = o;
  const map = L.map(host, { zoomSnap: .1, zoomDelta: .7, wheelPxPerZoomLevel: 110, zoomAnimation: false, attributionControl: false, zoomControl: false, maxZoom: 10, maxBounds: [[28, 16], [47, 51]], maxBoundsViscosity: 1, scrollWheelZoom: false, keyboard: true });
  L.control.zoom({ position: 'topright', zoomInTitle: 'Yakınlaştır', zoomOutTitle: 'Uzaklaştır' }).addTo(map);
  const extent = L.latLngBounds([[35.7, 25.5], [42.4, 45.15]]);
  let userMoved = false, homing = false;
  // Dokunmatik ekranda, harita ilk görünümündeyken parmak hareketi sayfayı kaydırır; yakınlaştırılınca haritayı sürükler.
  const surukle = () => { if (matchMedia('(pointer: coarse)').matches) map.dragging[map.getZoom() > map.getMinZoom() + .05 ? 'enable' : 'disable'](); };
  const home = () => { homing = true; map.setMinZoom(2); map.fitBounds(extent, { padding: [8, 8] }); map.setMinZoom(map.getZoom()); homing = false; userMoved = false; surukle(); };
  map.on('zoomend resize', surukle); home(); surukle();
  const Home = L.Control.extend({ options: { position: 'topright' }, onAdd() {
    const d = L.DomUtil.create('div', 'leaflet-bar'), a = L.DomUtil.create('a', 'home', d);
    a.href = '#'; a.title = 'Türkiye’nin tamamı'; a.setAttribute('role', 'button'); a.setAttribute('aria-label', 'Türkiye’nin tamamını göster'); a.innerHTML = '<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M1 7l6-5.5L13 7M3 6v6.5h3V9h2v3.5h3V6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
    L.DomEvent.on(a, 'click', e => { L.DomEvent.preventDefault(e); home(); }); L.DomEvent.disableClickPropagation(d); return d; } });
  new Home().addTo(map);

  const cv = L.DomUtil.create('canvas', 'climate', map.getPane('overlayPane')), ctx = cv.getContext('2d');
  const relief = new Image();
  // yollar
  const paths = {};
  for (const k of ['land', 'lakes', 'tr', 'provinces']) {
    const p = paths[k] = new Path2D();
    for (const ring of geo[k]) { ring.forEach(([x, y], i) => p[i ? 'lineTo' : 'moveTo'](toX(x), toY(y))); p.closePath(); }
  }
  const provPaths = new Map(); // il -> Path2D (seçili il vurgusu)
  const provPath = i => {
    if (!provPaths.has(i)) { const p = new Path2D(); geo.provinces.forEach((ring, r) => { if (geo.prov_of_ring[r] === i) { ring.forEach(([x, y], k) => p[k ? 'lineTo' : 'moveTo'](toX(x), toY(y))); p.closePath(); } }); provPaths.set(i, p); }
    return provPaths.get(i);
  };
  // hücre dikdörtgenleri (dünya px, zoom 8). cells.step (derece) ve cells.at(lon, lat) başka bir ızgara için verilir; yoksa 0,1° atlas ızgarası
  const YR = (cells.step || .1) / 2, at = cells.at || ((lon, lat) => cellAt(cells, lon, lat));
  const N = cells.N, X0 = new Float64Array(N), Y0 = new Float64Array(N), CW = new Float64Array(N), CH = new Float64Array(N);
  for (let c = 0; c < N; c++) { const lo = cells.lon[c], la = cells.lat[c]; X0[c] = toX(lo - YR); Y0[c] = toY(la + YR); CW[c] = toX(lo + YR) - X0[c]; CH[c] = toY(la - YR) - Y0[c]; }

  const st = { layer: null, sel: -1, selProv: -1, opts: { relief: true, provinces: true, cities: true }, focused: false };
  let raf = 0;
  const usable = c => c >= 0 && st.layer && st.layer.cls[c] !== 255 && cells.mask[c];

  // Ekrandaki harita ve PNG aynı çizimi kullanır. v: {w, h, factor, origin, relief, provinces, dotMin (noktaların çizildiği en küçük hücre, px), sel, selProv}
  function drawWorld(ctx, L0, v) {
    const { w, h, factor, origin } = v;
    ctx.fillStyle = WATER; ctx.fillRect(0, 0, w, h); ctx.save();
    ctx.translate(-origin.x, -origin.y); ctx.scale(factor, factor); ctx.lineJoin = 'round';
    const line = (p, c, wd) => { ctx.strokeStyle = c; ctx.lineWidth = wd / factor; ctx.stroke(p); };
    const shade = a => { if (!v.relief || !relief.naturalWidth) return; ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = a; ctx.drawImage(relief, RELIEF_BOX.x, RELIEF_BOX.y, RELIEF_BOX.w, RELIEF_BOX.h); ctx.restore(); };
    ctx.save(); ctx.fillStyle = LAND; ctx.fill(paths.land); ctx.clip(paths.land); shade(.5); ctx.restore();
    line(paths.land, '#9faeae', .65);
    if (L0) {
      const { cls, palette, sig } = L0, px = CW[0] * factor; // hücre piksel boyutu
      const inView = c => { const x = X0[c], y = Y0[c]; return !(x * factor > origin.x + w || (x + CW[c]) * factor < origin.x || y * factor > origin.y + h || (y + CH[c]) * factor < origin.y); };
      // Hücre kenarları tam aygıt pikseline oturur ve komşular aynı kenarı paylaşır; yoksa Safari hücreler arasında açık çizgi bırakır
      const T = ctx.getTransform(), kx = x => Math.round(Math.round((x * T.a + T.e) * 1e3) / 1e3), ky = y => Math.round(Math.round((y * T.d + T.f) * 1e3) / 1e3);
      const paint = (c, a) => {
        const x = kx(X0[c]), y = ky(Y0[c]);
        ctx.globalAlpha = a; ctx.fillStyle = palette[cls[c]]; ctx.fillRect(x, y, kx(X0[c] + CW[c]) - x, ky(Y0[c] + CH[c]) - y);
      };
      ctx.save(); ctx.fillStyle = '#edeee9'; ctx.fill(paths.tr); ctx.clip(paths.tr);
      const dots = [];
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (let c = 0; c < N; c++) {
        if (!cells.mask[c] || cls[c] === 255 || !inView(c)) continue;
        const weak = sig && sig[c] !== 1; paint(c, weak ? .34 : 1); if (weak && px >= v.dotMin) dots.push(c);
      }
      ctx.restore();
      if (px >= 12) { ctx.strokeStyle = 'rgba(22,46,64,.14)'; ctx.lineWidth = .6 / factor; for (let c = 0; c < N; c++) if (cells.mask[c] && cls[c] !== 255 && inView(c)) ctx.strokeRect(X0[c], Y0[c], CW[c], CH[c]); }
      if (dots.length) { ctx.fillStyle = 'rgba(22,46,64,.62)'; const r = Math.min(2.2, px / 7) / factor; ctx.beginPath(); for (const c of dots) { const cx = X0[c] + CW[c] / 2, cy = Y0[c] + CH[c] / 2; ctx.moveTo(cx + r, cy); ctx.arc(cx, cy, r, 0, 6.2832); } ctx.fill(); }
      shade(.28);
      ctx.restore();
    }
    ctx.save(); ctx.clip(paths.tr);
    if (v.provinces) { line(paths.provinces, 'rgba(255,255,255,.55)', 1.5); line(paths.provinces, 'rgba(38,58,72,.62)', .55); }
    ctx.restore();
    line(paths.tr, '#fff', 2.7); line(paths.tr, '#253e49', 1.2);
    if (v.selProv >= 0) { const p = provPath(v.selProv); line(p, '#fff', 4.2); line(p, '#a7311d', 2.2); }
    ctx.fillStyle = WATER; ctx.fill(paths.lakes); line(paths.lakes, '#7596a6', .5);
    if (v.sel >= 0) { const c = v.sel, m = Math.max(1.5 / factor, 0); ctx.lineWidth = 4.4 / factor; ctx.strokeStyle = '#fff'; ctx.strokeRect(X0[c] - m * .3, Y0[c] - m * .3, CW[c] + m * .6, CH[c] + m * .6); ctx.lineWidth = 2 / factor; ctx.strokeStyle = INK; ctx.strokeRect(X0[c] - m * .3, Y0[c] - m * .3, CW[c] + m * .6, CH[c] + m * .6); }
    ctx.restore();
  }
  // PNG için: bütün Türkiye, kullanıcının yakınlaştırmasından, seçiminden ve kabartmadan bağımsız. w tuval pikseli, k çizgi kalınlığı çarpanı; yüksekliği döndürür.
  const worldBox = (() => { const m = .35, x = toX(25.66 - m), y = toY(42.1 + m); return { x, y, w: toX(44.81 + m) - x, h: toY(35.81 - m) - y }; })();
  const turkeyHeight = w => Math.round(w * worldBox.h / worldBox.w);
  function drawTurkey(ctx, layer, w, k = 2) {
    const h = turkeyHeight(w), factor = w / k / worldBox.w;
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, w, h); ctx.clip(); ctx.scale(k, k);
    drawWorld(ctx, layer, { w: w / k, h: h / k, factor, origin: { x: worldBox.x * factor, y: worldBox.y * factor }, relief: false, provinces: true, dotMin: 0, sel: -1, selProv: -1 });
    ctx.restore();
  }
  function render() {
    const { x: w, y: h } = map.getSize(), q = Math.min(2, devicePixelRatio || 1), factor = 2 ** (map.getZoom() - 8), origin = map.getPixelBounds().min;
    L.DomUtil.setPosition(cv, map.containerPointToLayerPoint([0, 0]));
    cv.width = w * q; cv.height = h * q; cv.style.width = w + 'px'; cv.style.height = h + 'px';
    ctx.scale(q, q);
    drawWorld(ctx, st.layer, { w, h, factor, origin, relief: st.opts.relief, provinces: st.opts.provinces, dotMin: 5.5, sel: st.sel, selProv: st.selProv });
    const pxX = x => toX(x) * factor - origin.x, pxY = y => toY(y) * factor - origin.y;
    ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.font = 'italic 14px Newsreader, Georgia, serif'; ctx.fillStyle = '#4f7385';
    for (const [n, x, y] of [['K a r a d e n i z', 34.2, 42.42], ['A k d e n i z', 32, 35.9], ['Ege', 25.6, 38], ['Marmara', 28.3, 40.67]]) if (w > 650 || y > 41) ctx.fillText(n, pxX(x), pxY(y));
    if (st.opts.cities) {
      const boxes = []; ctx.font = '600 ' + (w < 600 ? 11 : 12) + 'px "IBM Plex Sans", Arial, sans-serif'; ctx.lineJoin = 'round';
      const zoomBoost = map.getZoom();
      for (const lb of o.labels) {
        if (lb.rank > 24 && zoomBoost < 7.2) continue;
        const a = pxX(lb.lon), b = pxY(lb.lat), d = ctx.measureText(lb.name).width / 2 + 5;
        if (a < d || a > w - d || b < 19 || b > h - 5 || boxes.some(([c, e, f]) => Math.abs(a - c) < d + f && Math.abs(b - e) < 21)) continue;
        boxes.push([a, b, d]); ctx.fillStyle = '#1a3240'; ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.lineWidth = 3; ctx.strokeText(lb.name, a, b - 6); ctx.fillText(lb.name, a, b - 6);
        ctx.beginPath(); ctx.arc(a, b, 2.2, 0, Math.PI * 2); ctx.lineWidth = 1.4; ctx.stroke(); ctx.fill();
      }
    }
    if (st.focused) { // klavye odağında: ekran ortası, Enter ile o hücre seçilir
      const cx = w / 2, cy = h / 2; ctx.lineWidth = 3.5; ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx - 12, cy); ctx.lineTo(cx + 12, cy); ctx.moveTo(cx, cy - 12); ctx.lineTo(cx, cy + 12); ctx.stroke();
      ctx.lineWidth = 1.6; ctx.strokeStyle = INK; ctx.stroke();
    }
  }
  const paint = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(render); };
  relief.onload = paint; relief.src = o.reliefUrl;
  map.on('move zoom resize', paint);
  map.on('dragstart zoomstart', () => { if (!homing) userMoved = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);

  // etkileşim
  const tip = L.DomUtil.create('div', 'maptip', host); tip.hidden = true;
  const cellFrom = ll => { const c = at(ll.lng, ll.lat); return usable(c) ? c : -1; };
  map.on('mousemove', e => {
    const c = cellFrom(e.latlng);
    if (c < 0) { tip.hidden = true; return; }
    tip.textContent = o.tipText(c); tip.hidden = false;
    tip.style.left = Math.max(0, Math.min(e.containerPoint.x + 14, map.getSize().x - tip.offsetWidth)) + 'px';
    tip.style.top = Math.max(0, e.containerPoint.y - 40) + 'px';
  });
  map.on('mouseout movestart', () => { tip.hidden = true; });
  map.on('click', e => { const c = cellFrom(e.latlng); tip.hidden = true; if (c >= 0) o.onPick(c); else o.onMiss && o.onMiss(); });
  // Ctrl/⌘ + tekerlek yakınlaştırır; düz tekerlek sayfayı kaydırır
  host.addEventListener('wheel', e => { if (!(e.ctrlKey || e.metaKey)) return; e.preventDefault(); map.setZoomAround(map.mouseEventToContainerPoint(e), map.getZoom() - Math.sign(e.deltaY) * .6); }, { passive: false });
  host.tabIndex = 0;
  host.addEventListener('focus', () => { st.focused = true; paint(); }); host.addEventListener('blur', () => { st.focused = false; paint(); });
  // Shift + ok: seçili hücreyi bir hücre kaydırır (yalnız ok haritayı kaydırır)
  host.addEventListener('keydown', e => {
    const d = e.shiftKey && { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (d) { e.preventDefault(); e.stopImmediatePropagation(); o.onNudge && o.onNudge(...d); }
  }, true);
  host.addEventListener('keydown', e => { if (e.target !== host) return;   // düğmeler kendi işini yapar
    if (e.key === 'Enter' || e.key === ' ') { const c = cellFrom(map.getCenter()); if (c >= 0) { e.preventDefault(); o.onPick(c); } } });
  new ResizeObserver(() => { map.invalidateSize(); if (!userMoved) home(); paint(); }).observe(host);

  return {
    map,
    setLayer(layer) { st.layer = layer; paint(); },
    setSelected(c, prov = -1) { st.sel = c; st.selProv = prov; paint(); },
    setOptions(opts) { Object.assign(st.opts, opts); paint(); },
    flyTo(lon, lat) { if (!map.getBounds().pad(-.12).contains([lat, lon])) map.panTo([lat, lon]); },
    cellFromLatLng: cellFrom, redraw: paint, home, drawTurkey, turkeyHeight,
  };
}
