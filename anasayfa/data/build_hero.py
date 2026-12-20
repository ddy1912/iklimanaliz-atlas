#!/usr/bin/env python3
"""hero.bin / hero.json üretici (önizleme sürümü).

Girdi : ../../base.js, ../../series.js, ../../coverage.json  (atlas dosyaları, değiştirilmez)
Çıktı : hero.bin, hero.json
Kullanım: python3 build_hero.py   (anasayfa/data/ içinde)

Yeni 1950–2026 arşivi hazır olduğunda yalnızca `frames` kısmı değişir; biçim aynıdır (README'ye bakın).
"""
import json, re, gzip, base64, struct, pathlib
import numpy as np
from matplotlib.path import Path

HERE = pathlib.Path(__file__).resolve().parent
ATLAS = HERE.parent.parent
geo = json.loads((ATLAS/'base.js').read_text().split('=', 1)[1].rstrip().rstrip(';'))
enc = re.search(r'encoded="([^"]+)"', (ATLAS/'series.js').read_text()).group(1)
nums = np.frombuffer(gzip.decompress(base64.b64decode(enc)), dtype='<f4')
L = 10617
a = nums.reshape(25, 2, 7, L)          # [slot, mod(0=UTC+3), gösterge, hücre]; slot = yıl*12+ay, 24 = 2025 Aralık 1–14
cov = json.loads((ATLAS/'coverage.json').read_text())

# hücre ızgarası: grid.csv ile aynı sıra (lat 42,5'ten güneye, lon 25,0'dan doğuya)
import csv
rows = list(csv.DictReader(open(ATLAS/'grid.csv')))
assert len(rows) == L
lon = np.array([float(r['lon']) for r in rows]); lat = np.array([float(r['lat']) for r in rows])
assert (a[12:24, 0, 0, :].sum(0) == np.array([int(r['TR_UTCplus3']) for r in rows])).all(), 'series.js ile grid.csv uyuşmuyor'

pts = np.c_[lon, lat]
inside = np.zeros(L, bool)
for r in geo['tr']:
    inside |= Path(np.array(r)).contains_points(pts)
for r in geo['lakes']:
    inside &= ~Path(np.array(r)).contains_points(pts)
idx = np.where(inside)[0]
N = len(idx)
ix = np.rint((lon[idx]-25.0)*10).astype(np.uint8)
iy = np.rint((42.5-lat[idx])*10).astype(np.uint8)

inds = [('tn', 'Tropikal gece', 0), ('ev', 'Sıcak gün ve izleyen gece', 6)]
months = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık']
frames, blobs = [], []
for key, _, m in inds:
    for y in (2025, 2026):
        for mo in range(12):
            slot = 24 if (y == 2025 and mo == 11) else (y-2025)*12+mo
            v = a[slot, 0, m, idx]
            assert v.max() <= 31 and (v == np.floor(v)).all()
            blobs.append(v.astype(np.uint8).tobytes())
            frames.append({'ind': key, 'year': y, 'month': mo+1})

def dp(pts, tol):
    """Douglas–Peucker (özyinelemesiz)."""
    pts = np.asarray(pts, float); keep = np.zeros(len(pts), bool); keep[0] = keep[-1] = True
    stack = [(0, len(pts)-1)]
    while stack:
        i, j = stack.pop()
        if j <= i+1: continue
        p, q = pts[i], pts[j]; d = q-p; n = np.hypot(*d) or 1e-12
        dist = np.abs(d[0]*(pts[i+1:j, 1]-p[1]) - d[1]*(pts[i+1:j, 0]-p[0]))/n
        k = int(dist.argmax())
        if dist[k] > tol:
            k += i+1; keep[k] = True; stack += [(i, k), (k, j)]
    return pts[keep]

def simp(ring, tol):
    return [[int(round(x*100)), int(round(y*100))] for x, y in dp(ring, tol)]

outline = [simp(r, .015) for r in geo['tr'] if len(r) > 12]
prov = [simp(r, .02) for r in geo['provinces'] if len(r) > 6]
cities = [[c[0], round(c[1], 3), round(c[2], 3)] for c in geo['cities']]

# hücre koordinatları: önce N adet ix, sonra N adet iy (bayt dizileri), ardından çerçeveler
with open(HERE/'hero.bin', 'wb') as f:
    f.write(b'IKH1'); f.write(struct.pack('<HH', N, len(frames)))
    f.write(ix.tobytes()); f.write(iy.tobytes())
    for b in blobs: f.write(b)

meta = {
  'format': 'IKH1', 'dtype': 'uint8', 'scale': 1, 'cells': N, 'origin': {'lon': 25.0, 'lat': 42.5, 'step': 0.1},
  'source': 'Copernicus Climate Change Service, ERA5-Land (doi:10.24381/cds.e2161bac), 0,1°',
  'through': cov['through'], 'clock': 'Türkiye saati (UTC+3)',
  'indicators': {
    'tn': {'label': 'Tropikal gece', 'unit': 'gece', 'long': 'Gün içi en düşük sıcaklığın 20 °C’yi aştığı geceler'},
    'ev': {'label': 'Sıcak gün ve izleyen gece', 'unit': 'olay', 'long': 'Gündüz 35 °C’ye ulaşıp gece boyunca 20 °C’nin altına inilmeyen günler'}},
  'months': months,
  'frames': frames,
  'cities': cities, 'outline': outline, 'provinces': prov,
}
(HERE/'hero.json').write_text(json.dumps(meta, ensure_ascii=False, separators=(',', ':')))
print(N, len(frames), (HERE/'hero.bin').stat().st_size, (HERE/'hero.json').stat().st_size)
