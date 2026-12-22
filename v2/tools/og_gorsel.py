# Paylaşım görseli (1200×630) atlasın kendi haritasından üretilir: kurumsal/assets/og-atlas.jpg
# Kullanım: depo kökünde `python3 -m http.server 8765`, sonra `python3 v2/tools/og_gorsel.py [taban adresi]`
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8765'
OUT = Path(__file__).resolve().parents[2] / 'kurumsal/assets/og-atlas.jpg'
CSS = '''
body{overflow:hidden!important}#map{position:fixed!important;left:0;top:118px;width:1200px!important;height:512px!important;z-index:9000}
.leaflet-control-container{display:none}
#og{position:fixed;z-index:9001;left:0;top:0;width:1200px;height:118px;background:#fcfcfa;border-bottom:2px solid #162e40;display:flex;align-items:center;gap:36px;padding:0 36px;box-sizing:border-box}
#og img{width:230px}#og b{font:420 38px/1.1 Newsreader,serif;letter-spacing:-.02em;display:block}#og span{font:500 19px/1.3 "IBM Plex Sans",sans-serif;color:#4a5f6d}
#ogl{position:fixed;z-index:9001;right:22px;bottom:18px;width:430px;background:#fcfcfa;padding:12px 16px 8px;font:500 15px "IBM Plex Sans",sans-serif;color:#162e40}
#ogl .lg-bar{height:14px;max-width:none}#ogl .lg-ticks{max-width:none;font-size:14px;height:22px}
'''
with sync_playwright() as p:
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': 1200, 'height': 630})
    pg.goto(BASE + '/?g=TMEAN&m=anomali&y=2025'); pg.wait_for_function('window.__atlas'); pg.add_style_tag(content=CSS)
    pg.evaluate('''()=>{const h=document.createElement('div');h.id='og';h.innerHTML='<img src="/kurumsal/assets/logo-light.svg"><div><b>Türkiye iklim atlası, 1950–2025</b><span>2025 sıcaklığının 1991–2020 normalinden farkı (°C)</span></div>';
      const l=document.createElement('div');l.id='ogl';l.append(document.querySelector('.lg-bar').cloneNode(true),document.querySelector('.lg-ticks').cloneNode(true));document.body.append(h,l);__atlas.mapApi.setSelected(-1,-1);__atlas.mapApi.map.invalidateSize();__atlas.mapApi.home()}''')
    pg.wait_for_timeout(1500); pg.screenshot(path=str(OUT), type='jpeg', quality=86); b.close()
print(OUT, OUT.stat().st_size)
