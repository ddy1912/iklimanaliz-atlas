// Hücre başına eğilim haritası için Web Worker (ana iş parçacığını bloklamaz).
import { cellTrendsRaw } from './engine.js?v=4';
self.onmessage = e => {
  const { id, series, ncell, years } = e.data;
  const r = cellTrendsRaw(series, ncell, years);
  self.postMessage({ id, slope: r.slope, p: r.p }, [r.slope.buffer, r.p.buffer]);
};
