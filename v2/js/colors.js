// Renk skalaları (renk körlüğüne dayanıklı: ColorBrewer YlOrRd, Blues, RdBu) ve sınıf sınırları.
export const RAMPS = {
  warm: ['#ffffcc', '#ffeda0', '#fed976', '#feb24c', '#fd8d3c', '#fc4e2a', '#e31a1c', '#bd0026', '#800026'],
  cold: ['#f7fbff', '#deebf7', '#c6dbef', '#9ecae1', '#6baed6', '#4292c6', '#2171b5', '#08519c', '#08306b'],
  div: ['#053061', '#2166ac', '#4393c3', '#92c5de', '#d1e5f0', '#fddbc7', '#f4a582', '#d6604d', '#b2182b', '#67001f'],
};
RAMPS.coldrev = [...RAMPS.cold].reverse();
// Yağış: Blues (tutarlar), Greens (gün sayıları), YlOrBr (kuru dönem), BrBG (normalden sapma: kahverengi kurak, mavi-yeşil ıslak). Hepsi ColorBrewer, renk körlüğüne dayanıklı.
RAMPS.green = ['#f7fcf5', '#e5f5e0', '#c7e9c0', '#a1d99b', '#74c476', '#41ab5d', '#238b45', '#006d2c', '#00441b'];
RAMPS.dry = ['#ffffe5', '#fff7bc', '#fee391', '#fec44f', '#fe9929', '#ec7014', '#cc4c02', '#993404', '#662506'];
RAMPS.divP = ['#543005', '#8c510a', '#bf812d', '#dfc27d', '#f6e8c3', '#c7eae5', '#80cdc1', '#35978f', '#01665e', '#003c30'];

const NICE = [1, 2, 2.5, 5, 10];
export function niceStep(x) {
  if (!(x > 0)) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(x))), m = x / p;
  return (NICE.find(n => n >= m - 1e-9) || 10) * p;
}
function quantiles(vals) {
  const a = Float32Array.from(vals).sort(); const n = a.length;
  return p => a[Math.max(0, Math.min(n - 1, Math.round(p * (n - 1))))];
}
const uniq = arr => arr.filter((v, i) => i === 0 || v > arr[i - 1] + 1e-9);

// Tek yönlü skala: 8 sınır, 9 sınıf. Çarpık (sıfır yığılmalı) dağılımlarda niceliklere, diğerlerinde eşit aralıklara göre.
export function sequentialEdges(vals, integer = false) {
  const q = quantiles(vals), lo = q(.02), hi = q(.98), mid = q(.5);
  if (!(hi > lo)) return [Math.round(lo) + (integer ? 1 : 0.5)];
  const skew = (mid - lo) / (hi - lo);
  let edges;
  if (skew < 0.3 || skew > 0.7) {
    const g = Math.max(integer ? 1 : 0, niceStep((q(.97) - q(.03)) / 160));
    const probs = [.05, .18, .31, .44, .57, .70, .83, .94];
    edges = uniq(probs.map(p => Math.round(q(p) / (g || 1)) * (g || 1)).sort((a, b) => a - b));
    // sıfır yığılması: ilk sınır sıfırın hemen üstü olsun
    if (q(.2) <= 0 && edges[0] <= 0) edges = uniq(edges.map(e => (e <= 0 ? 1 : e)).sort((a, b) => a - b));
  }
  if (!edges || edges.length < 5) {
    let step = niceStep((hi - lo) / 8);
    if (integer) step = Math.max(1, Math.round(step));
    let start = Math.ceil(lo / step) * step; edges = [];
    for (let e = start; e <= hi + 1e-9 && edges.length < 8; e += step) edges.push(+e.toFixed(6));
    if (edges.length < 4) { step /= 2; edges = []; for (let e = Math.ceil(lo / step) * step; e <= hi + 1e-9 && edges.length < 8; e += step) edges.push(+e.toFixed(6)); }
  }
  return edges.slice(0, 8);
}
// Ayrışan skala: 0 merkezli, 9 sınır (-4s … +4s), 10 sınıf
export function divergingEdges(vals) {
  const abs = vals.map(Math.abs), q = quantiles(abs), p98 = q(.98);
  const s = niceStep(Math.max(p98, 1e-6) / 4.2);
  return Array.from({ length: 9 }, (_, i) => +((i - 4) * s).toFixed(6));
}
export function classify(values, edges, out) {
  const n = values.length, E = edges.length;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    if (v !== v) { out[i] = 255; continue; }
    let k = 0; while (k < E && v >= edges[k]) k++;
    out[i] = k;
  }
  return out;
}
export function decimalsFor(edges) {
  for (let d = 0; d < 4; d++) if (edges.every(e => Math.abs(e - +e.toFixed(d)) < 1e-6)) return d;
  return 3;
}
