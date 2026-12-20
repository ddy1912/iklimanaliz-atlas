// Hero verisi: hero.json + hero.bin (biçim için ../README.md)
export const COS = Math.cos(39 * Math.PI / 180);   // boylam ölçeği (≈0,777)

export const RAMPS = {
  seq: {
    cuts: [1, 5, 10, 20, 40, 60, 90],
    cols: ['#dbe1df', '#fee8b9', '#fdcf88', '#f9a05d', '#e86540', '#c33529', '#922036', '#581535'],
    labels: ['0', '1', '5', '10', '20', '40', '60', '90+'],
  },
  diff: {
    cuts: [-40, -15, -5, 5, 15, 40],
    cols: ['#234e84', '#528eca', '#b0d4ed', '#e9e6dc', '#f5bf91', '#e47644', '#a02724'],
    labels: ['<−40', '−40', '−15', '−5…5', '5', '15', '40+'],
  },
};
export const classOf = (ramp, v) => { let k = 0; for (const c of ramp.cuts) if (v >= c) k++; return k; };

export async function loadHero(base = './') {
  const [meta, buf] = await Promise.all([
    fetch(base + 'data/hero.json').then(r => { if (!r.ok) throw new Error('hero.json'); return r.json(); }),
    fetch(base + 'data/hero.bin').then(r => { if (!r.ok) throw new Error('hero.bin'); return r.arrayBuffer(); }),
  ]);
  const dv = new DataView(buf);
  const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
  if (magic !== 'IKH1') throw new Error('hero.bin biçimi tanınmadı');
  const N = dv.getUint16(4, true), F = dv.getUint16(6, true);
  const ix = new Uint8Array(buf, 8, N), iy = new Uint8Array(buf, 8 + N, N);
  const frames = [];
  for (let f = 0; f < F; f++) frames.push(new Uint8Array(buf, 8 + 2 * N + f * N, N));
  const o = meta.origin;
  const lon = new Float32Array(N), lat = new Float32Array(N);
  for (let i = 0; i < N; i++) { lon[i] = o.lon + ix[i] * o.step; lat[i] = o.lat - iy[i] * o.step; }
  // dizin: ind|yıl|ay → çerçeve
  const key = (ind, y, m) => ind + '|' + y + '|' + m;
  const map = new Map(meta.frames.map((fr, i) => [key(fr.ind, fr.year, fr.month), i]));
  // Aylık değerlerden Ocak'tan seçilen ay sonuna kümülatif toplamlar
  const cum = {};
  for (const ind of Object.keys(meta.indicators)) for (const y of [2025, 2026]) {
    const arrs = []; let acc = new Int16Array(N);
    for (let m = 1; m <= 12; m++) {
      const fr = frames[map.get(key(ind, y, m))];
      const nx = new Int16Array(N);
      for (let i = 0; i < N; i++) nx[i] = acc[i] + fr[i] * meta.scale;
      arrs.push(nx); acc = nx;
    }
    cum[ind + y] = arrs;
  }
  const getValues = (ind, view, k) => {
    if (view !== 'diff') return cum[ind + view][k - 1];
    const a = cum[ind + 2026][k - 1], b = cum[ind + 2025][k - 1], d = new Int16Array(N);
    for (let i = 0; i < N; i++) d[i] = a[i] - b[i];
    return d;
  };
  // lookup ızgarası (ix,iy → hücre)
  const W = 201, H = 71, grid = new Int32Array(W * H).fill(-1);
  for (let i = 0; i < N; i++) grid[iy[i] * W + ix[i]] = i;
  // en yakın il merkezi
  const nearestCity = (lo, la) => {
    let best = -1, bd = 1e9;
    meta.cities.forEach((c, j) => { const dx = (c[1] - lo) * COS, dy = c[2] - la, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = j; } });
    return { index: best, km: Math.sqrt(bd) * 111.2 };
  };
  const nearestCell = (lo, la) => {
    let best = 0, bd = 1e9;
    for (let i = 0; i < N; i++) { const dx = (lon[i] - lo) * COS, dy = lat[i] - la, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  return { meta, N, ix, iy, lon, lat, grid, W, H, getValues, cum, nearestCity, nearestCell };
}

export const fmtN = n => Math.round(n).toLocaleString('tr-TR');
export const fmtD = (x, d = 1) => x.toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
export const sgn = n => (n > 0 ? '+' : n < 0 ? '−' : '') + fmtN(Math.abs(n));
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
