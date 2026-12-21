// İki harita: (1) Leaflet üzerinde alan seçim haritası, (2) sonuç haritası (tuval; yazdırmada da çıkar).
import { pointInPoly, core } from './engine.js';

const WATER = '#cfe0e6', LAND = '#f3f3ec', INK = '#162e40', RED = '#a7311d';

export function createSelMap(host, { geo, cells, provOf, tabs, getState, onProvToggle, onShape, onDraft }) {
  const L = window.L;
  const map = L.map(host, { zoomSnap: .25, zoomDelta: .75, attributionControl: false, preferCanvas: true, maxBounds: [[30, 18], [46, 50]], maxBoundsViscosity: .9, scrollWheelZoom: false, keyboard: true });
  const ext = L.latLngBounds([[35.6, 25.6], [42.3, 45.1]]);
  map.fitBounds(ext, { padding: [4, 4] }); map.setMinZoom(map.getZoom() - 1);
  const ll = ring => ring.map(([x, y]) => [y, x]);
  const rend = L.canvas({ padding: .3 });
  for (const ring of geo.land) L.polygon(ll(ring), { renderer: rend, stroke: true, color: '#9faeae', weight: .8, fillColor: LAND, fillOpacity: 1, interactive: false }).addTo(map);
  for (const ring of geo.lakes) L.polygon(ll(ring), { renderer: rend, stroke: false, fillColor: WATER, fillOpacity: 1, interactive: false }).addTo(map);
  for (const ring of geo.provinces) L.polygon(ll(ring), { renderer: rend, color: '#8fa1a9', weight: .7, fill: false, interactive: false }).addTo(map);
  const selLayer = L.layerGroup().addTo(map), shapeLayer = L.layerGroup().addTo(map), draft = L.layerGroup().addTo(map);
  let mode = 'il', pts = [], rbPt = null, cursor = null;

  const provAt = (lon, lat) => { for (let r = 0; r < geo.provinces.length; r++) if (pointInPoly(lon, lat, geo.provinces[r])) return geo.prov_of_ring[r]; return -1; };
  const drawDraft = () => {
    draft.clearLayers();
    const style = { renderer: rend, color: RED, weight: 2, dashArray: '5 4', fillColor: RED, fillOpacity: .08, interactive: false };
    if (mode === 'dd' && pts.length === 1 && rbPt) L.rectangle([[pts[0][1], pts[0][0]], [rbPt[1], rbPt[0]]], style).addTo(draft);
    if (mode === 'cg' && pts.length) { (pts.length > 2 ? L.polygon : L.polyline)(ll(pts).concat(rbPt && pts.length ? [[rbPt[1], rbPt[0]]] : []), style).addTo(draft); pts.forEach(p => L.circleMarker([p[1], p[0]], { renderer: rend, radius: 4, color: RED, fillColor: '#fff', fillOpacity: 1, weight: 2, interactive: false }).addTo(draft)); }
    onDraft && onDraft(mode, pts.length);
  };
  map.on('mousemove', e => { if ((mode === 'dd' && pts.length === 1) || (mode === 'cg' && pts.length)) { rbPt = [e.latlng.lng, e.latlng.lat]; drawDraft(); } });
  map.on('click', e => {
    const lon = e.latlng.lng, lat = e.latlng.lat;
    if (mode === 'il') { const p = provAt(lon, lat); if (p >= 0) onProvToggle(tabs.plateOfIdx[p]); }
    else if (mode === 'dd') {
      if (pts.length === 0) { pts = [[lon, lat]]; rbPt = null; drawDraft(); }
      else { const a = pts[0]; pts = []; draft.clearLayers(); onDraft && onDraft(mode, 0); onShape({ type: 'dd', b: [Math.min(a[0], lon), Math.min(a[1], lat), Math.max(a[0], lon), Math.max(a[1], lat)].map(v => +v.toFixed(2)) }); }
    } else if (mode === 'cg') {
      if (pts.length >= 3) { const f = pts[0], dpx = map.latLngToContainerPoint([f[1], f[0]]).distanceTo(e.containerPoint); if (dpx < 10) { api.finishPoly(); return; } }
      pts.push([+lon.toFixed(3), +lat.toFixed(3)]); drawDraft();
    } else if (mode === 'nk') { const s = getState().area; onShape({ type: 'nk', lat: +lat.toFixed(2), lon: +lon.toFixed(2), km: s && s.type === 'nk' ? s.km : 50 }); }
  });
  map.on('dblclick', e => { if (mode === 'cg') { e.originalEvent.preventDefault(); } });
  map.doubleClickZoom.disable();

  const api = {
    map,
    setMode(m) { mode = m; pts = []; rbPt = null; draft.clearLayers(); host.classList.toggle('drawing', m !== 'il'); onDraft && onDraft(mode, 0); },
    finishPoly() { if (pts.length >= 3) { const p = pts; pts = []; rbPt = null; draft.clearLayers(); onDraft && onDraft(mode, 0); onShape({ type: 'cg', pts: p }); } },
    undo() { pts.pop(); drawDraft(); },
    cancel() { pts = []; rbPt = null; draft.clearLayers(); onDraft && onDraft(mode, 0); },
    show(area, list) {
      selLayer.clearLayers(); shapeLayer.clearLayers();
      const r = L.canvas({ padding: .3 });
      for (const c of list) { const la = cells.lat[c], lo = cells.lon[c]; L.rectangle([[la - .05, lo - .05], [la + .05, lo + .05]], { renderer: r, stroke: false, fillColor: INK, fillOpacity: .5, interactive: false }).addTo(selLayer); }
      const st = { renderer: r, color: RED, weight: 2, fill: false, interactive: false };
      if (area && area.type === 'dd') L.rectangle([[area.b[1], area.b[0]], [area.b[3], area.b[2]]], st).addTo(shapeLayer);
      if (area && area.type === 'cg') L.polygon(ll(area.pts), st).addTo(shapeLayer);
      if (area && area.type === 'nk') { L.circle([area.lat, area.lon], { ...st, radius: area.km * 1000 }).addTo(shapeLayer); L.circleMarker([area.lat, area.lon], { renderer: r, radius: 3, color: RED, weight: 2, fillColor: '#fff', fillOpacity: 1, interactive: false }).addTo(shapeLayer); }
      if (area && area.type === 'il') {
        const sel = new Set(area.codes.map(p => tabs.idxOfPlate.get(p)));
        geo.provinces.forEach((ring, k) => { if (sel.has(geo.prov_of_ring[k])) L.polygon(ll(ring), { ...st, weight: 1.6 }).addTo(shapeLayer); });
      }
    },
    fit(list) {
      if (!list.length) { map.fitBounds(ext, { padding: [4, 4] }); return; }
      let la0 = 99, la1 = -99, lo0 = 99, lo1 = -99; for (const c of list) { la0 = Math.min(la0, cells.lat[c]); la1 = Math.max(la1, cells.lat[c]); lo0 = Math.min(lo0, cells.lon[c]); lo1 = Math.max(lo1, cells.lon[c]); }
      map.fitBounds([[la0 - .15, lo0 - .15], [la1 + .15, lo1 + .15]], { padding: [10, 10], maxZoom: 9 });
    },
    invalidate() { map.invalidateSize(); },
  };
  host.setAttribute('aria-label', 'Alan seçim haritası. Yakınlaştırmak için sağ üstteki düğmeler veya + ve − tuşları.');
  L.control.zoom({ position: 'topright', zoomInTitle: 'Yakınlaştır', zoomOutTitle: 'Uzaklaştır' }).addTo(map);
  return api;
}

// ---- sonuç haritası: seçili alan, hücre başına değer (eğilim veya dönem farkı) ----
// vals: Float32Array [list] ; edges: sınıf sınırları; pal: renkler; sig: Uint8Array|null (1 = anlamlı değil → soluk)
export function drawResultMap(cv, { geo, cells, list, vals, edges, pal, sig, area, tabs }) {
  const ctx = cv.getContext('2d'), q = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth || 400;
  let la0 = 99, la1 = -99, lo0 = 99, lo1 = -99;
  for (const c of list) { la0 = Math.min(la0, cells.lat[c]); la1 = Math.max(la1, cells.lat[c]); lo0 = Math.min(lo0, cells.lon[c]); lo1 = Math.max(lo1, cells.lon[c]); }
  if (!list.length) { cv.width = W * q; cv.height = 60 * q; return; }
  const pad = .35, mid = (la0 + la1) / 2, k = Math.cos(mid * Math.PI / 180);
  let wDeg = (lo1 - lo0 + 2 * pad) * k, hDeg = la1 - la0 + 2 * pad;
  const asp = Math.max(.6, Math.min(1.6, hDeg / wDeg)); // yükseklik/genişlik
  const H = Math.round(W * asp);
  if (wDeg * asp < hDeg) wDeg = hDeg / asp; else hDeg = wDeg * asp;
  const cx = (lo0 + lo1) / 2, cy = mid, sc = W / wDeg;
  const X = lon => W / 2 + (lon - cx) * k * sc, Y = lat => H / 2 - (lat - cy) * sc;
  cv.width = W * q; cv.height = H * q; cv.style.height = H + 'px'; ctx.scale(q, q);
  ctx.fillStyle = WATER; ctx.fillRect(0, 0, W, H);
  const ring = r => { r.forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](X(x), Y(y))); ctx.closePath(); };
  ctx.fillStyle = LAND; ctx.beginPath(); geo.land.forEach(ring); ctx.fill();
  const cw = .1 * k * sc, ch = .1 * sc;
  list.forEach((c, i) => { const v = vals[i]; if (v !== v) { ctx.fillStyle = '#d9dede'; ctx.globalAlpha = 1; } else { let b = 0; while (b < edges.length && v >= edges[b]) b++; ctx.fillStyle = pal[b]; ctx.globalAlpha = sig && sig[i] ? .38 : 1; } ctx.fillRect(X(cells.lon[c]) - cw / 2 - .3, Y(cells.lat[c]) - ch / 2 - .3, cw + .6, ch + .6); });
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#7f929b'; ctx.lineWidth = .6; ctx.beginPath(); geo.provinces.forEach(ring); ctx.stroke();
  ctx.strokeStyle = '#9faeae'; ctx.lineWidth = .9; ctx.beginPath(); geo.land.forEach(ring); ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8;
  if (area && area.type === 'il') { const sel = new Set(area.codes.map(p => tabs.idxOfPlate.get(p))); ctx.beginPath(); geo.provinces.forEach((r, i) => { if (sel.has(geo.prov_of_ring[i])) ring(r); }); ctx.stroke(); }
  else if (area && area.type === 'dd') ctx.strokeRect(X(area.b[0]), Y(area.b[3]), (area.b[2] - area.b[0]) * k * sc, (area.b[3] - area.b[1]) * sc);
  else if (area && area.type === 'cg') { ctx.beginPath(); ring(area.pts); ctx.stroke(); }
  else if (area && area.type === 'nk') { ctx.beginPath(); ctx.ellipse(X(area.lon), Y(area.lat), area.km / 111.195 * k * sc, area.km / 111.195 * sc, 0, 0, 2 * Math.PI); ctx.stroke(); }
  return { W, H };
}
