#!/usr/bin/env python3
"""İl atamaları ve il merkezi koordinatları (Atlas v2).

Girdi : ../../base.js (il çokgenleri `geo.provinces`, `geo.cities` = il ağırlık merkezleri, Natural Earth),
        ../../veri/indisler/cells.bin, geonamescache (il merkezi koordinatları)
Çıktı : ../../veri/indisler/province_of_cell.bin  ('IKP1', uint32 N, uint8[N]; 255 = Türkiye maskesi dışı)
        ../data/iller.json   (81 il: ad, il merkezi lon/lat; sıra = province_of_cell.bin değerleri)
        ../data/geo.json     (v2 haritasının kullandığı sınırlar; base.js'in kopyası, il merkezleri hariç)
Kullanım: python3 build_provinces.py        (pip install geonamescache numpy matplotlib)

Yöntem: base.js'teki 87 il çokgeninden her biri, ağırlık merkezi içinde kalan ile eşleştirilir (81 çokgen
birebir eşleşir); kalan 6 küçük (ada) çokgen en yakın ile. Hücre merkezleri nokta-çokgen testiyle atanır;
çokgen dışında kalan kıyı hücreleri en yakın ile (<= 0,15 derece).
Uyarı: base.js'teki `cities` il MERKEZİ değil il AĞIRLIK MERKEZİDİR (örn. Kırşehir 34,13 D 39,35 K); il merkezi
koordinatları geonamescache'ten (il adıyla eşleşen yerleşim, en kalabalık) alınır ve ilin kendi çokgeni
içinde olduğu doğrulanır.
"""
import json, pathlib, struct, unicodedata, sys
import numpy as np
from matplotlib.path import Path
import geonamescache

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent.parent
geo = json.loads((ROOT/'base.js').read_text().split('=', 1)[1].rstrip().rstrip(';'))
rings = [np.array(r) for r in geo['provinces']]
cent = geo['cities']                       # [ad, lon, lat] (ağırlık merkezi)
paths = [Path(r) for r in rings]

def norm(s):
    s = s.replace('İ', 'i').replace('I', 'ı').lower().replace('â', 'a').replace('î', 'i').replace('û', 'u')
    return ''.join(c for c in unicodedata.normalize('NFKD', s) if not unicodedata.combining(c)).replace('ı', 'i')

# 1) çokgen -> il
ring_prov = [-1]*len(rings)
for pi, (n, x, y) in enumerate(cent):
    hit = [i for i, p in enumerate(paths) if p.contains_point((x, y))]
    assert len(hit) == 1, (n, hit)
    ring_prov[hit[0]] = pi
def ring_dist(i, pt):
    return np.min(np.hypot(rings[i][:, 0]-pt[0], rings[i][:, 1]-pt[1]))
# En yakın kuralı Boğaz'ın Anadolu yakasını Kocaeli'ye atardı; İstanbul'un ikinci çokgeni elle atanır
# (içinde Üsküdar var: 29,02 D 41,02 K).
ist = [n for n, *_ in cent].index('İstanbul')
for i, p in enumerate(paths):
    if p.contains_point((29.02, 41.02)): assert ring_prov[i] < 0; ring_prov[i] = ist; print('Anadolu yakası çokgeni', i, '-> İstanbul')
for i in range(len(rings)):
    if ring_prov[i] < 0:
        c = rings[i].mean(0)
        best = min((j for j in range(len(rings)) if ring_prov[j] >= 0), key=lambda j: ring_dist(j, c))
        ring_prov[i] = ring_prov[best]
        print('ada çokgeni', i, c.round(2), '->', cent[ring_prov[i]][0])

# 2) il merkezi koordinatları
alias = {'hatay': 'antakya', 'kocaeli': 'izmit', 'sakarya': 'adapazari'}
gc = geonamescache.GeonamesCache()
by = {}
for v in gc.get_cities().values():
    if v['countrycode'] != 'TR': continue
    for n in [v['name']] + v['alternatenames']: by.setdefault(norm(n), []).append(v)
caps = []
for pi, (n, x, y) in enumerate(cent):
    k = alias.get(norm(n), norm(n))
    c = [v for v in by.get(k, []) if abs(v['longitude']-x) < 1.3 and abs(v['latitude']-y) < 1.3]
    assert c, n
    v = max(c, key=lambda v: v['population'])
    pt = (v['longitude'], v['latitude'])
    inside = any(paths[i].contains_point(pt) for i in range(len(rings)) if ring_prov[i] == pi)
    if not inside: print('UYARI il merkezi kendi çokgeni dışında (kıyı?):', n, pt)
    caps.append({'ad': n, 'lon': round(pt[0], 4), 'lat': round(pt[1], 4)})

# Türkçe alfabetik sıra
TR_ORDER = {ord('ç'): 'c~', ord('ğ'): 'g~', ord('ı'): 'h~', ord('ö'): 'o~', ord('ş'): 's~', ord('ü'): 'u~'}
def tr_key(s):
    return s.replace('İ', 'i').replace('I', 'ı').lower().translate(str.maketrans('âîû', 'aiu')).translate(TR_ORDER)
order = sorted(range(len(cent)), key=lambda i: tr_key(caps[i]['ad']))
new_idx = {old: new for new, old in enumerate(order)}
iller = [caps[o] for o in order]

# 3) hücreler
d = (ROOT/'veri/indisler/cells.bin').read_bytes()
assert d[:4] == b'IKC1'
N = struct.unpack('<I', d[4:8])[0]
iy = np.frombuffer(d, np.uint8, N, 8); ix = np.frombuffer(d, np.uint8, N, 8+N); mask = np.frombuffer(d, np.uint8, N, 8+2*N)
lon = 25.0 + 0.1*ix; lat = 42.5 - 0.1*iy
out = np.full(N, 255, np.uint8)
nearest = 0
for c in np.where(mask == 1)[0]:
    pt = (lon[c], lat[c]); found = -1
    for i, p in enumerate(paths):
        if p.contains_point(pt): found = ring_prov[i]; break
    if found < 0:
        dist = [ring_dist(i, pt) for i in range(len(rings))]
        i = int(np.argmin(dist)); assert dist[i] <= .15, (pt, dist[i])
        found = ring_prov[i]; nearest += 1
    out[c] = new_idx[found]
print('maske hücresi', int((mask == 1).sum()), 'çokgen dışı (en yakına atanan)', nearest, 'il sayısı', len(set(out[mask == 1])))
(ROOT/'veri/indisler/province_of_cell.bin').write_bytes(b'IKP1' + struct.pack('<I', N) + out.tobytes())
(HERE.parent/'data/iller.json').write_text(json.dumps(iller, ensure_ascii=False, separators=(',', ':')))

# 4) sınırlar (v2 haritası için)
g = {k: [[[round(x, 4), round(y, 4)] for x, y in r] for r in geo[k]] for k in ('land', 'lakes', 'tr', 'provinces')}
g['prov_of_ring'] = [new_idx[p] for p in ring_prov]
(HERE.parent/'data/geo.json').write_text(json.dumps(g, separators=(',', ':')))
