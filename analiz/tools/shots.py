# Görsel kontrol: node/yerel sunucu gerekir (python3 -m http.server 8765, depo kökünde). Kullanım: python3 analiz/tools/shots.py
import sys, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8765/analiz/'
OUT = '/home/claude/handover/v2-shots/'
# durum bağlantıları (poligon: Orta Anadolu)
import urllib.parse
SC = {
 'il': '?a=il:35&g=TMEAN&y=1981-2025&k=1961-1990,1996-2025',
 'cokgen': None,  # çizerek
 'coklu': '?a=il:40,6,68&g=TMEAN,TX35,FD&y=1981-2025&k=1961-1990,1996-2025&c=1',
}
def run(w, h, tag, p):
    b = p.chromium.launch(); pg = b.new_page(viewport={'width': w, 'height': h}); logs = []
    pg.on('console', lambda m: logs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append('pageerror: ' + str(e)))
    pg.goto(BASE + SC['il']); pg.wait_for_selector('.ind', timeout=20000); pg.wait_for_timeout(1500)
    pg.screenshot(path=f'{OUT}analiz-il-{tag}.png', full_page=True)
    # çokgen çiz
    pg.click('#areaMode [data-m=cg]'); pg.wait_for_timeout(300)
    box = pg.locator('#selmap').bounding_box()
    # Orta Anadolu: harita yaklaşık Türkiye'yi kaplar; fare noktaları kutu içi oransal
    pts = [(0.40, 0.45), (0.60, 0.42), (0.64, 0.62), (0.48, 0.70), (0.38, 0.60)]
    for fx, fy in pts: pg.mouse.click(box['x'] + box['width'] * fx, box['y'] + box['height'] * fy); pg.wait_for_timeout(120)
    pg.click('#cgBitir'); pg.wait_for_selector('.ind', timeout=20000); pg.wait_for_timeout(1500)
    pg.screenshot(path=f'{OUT}analiz-cokgen-{tag}.png', full_page=True)
    print(tag, 'çokgen URL:', pg.url)
    # çoklu gösterge + karşılaştırma
    pg.goto(BASE + SC['coklu']); pg.wait_for_selector('.ind', timeout=20000); pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{OUT}analiz-coklu-{tag}.png', full_page=True)
    if tag == 'masaustu':
        pg.goto(BASE + SC['il']); pg.wait_for_selector('.ind', timeout=20000); pg.wait_for_timeout(2000)
        pg.emulate_media(media='print'); pg.wait_for_timeout(600)
        pg.screenshot(path=f'{OUT}analiz-baski-onizleme.png', full_page=True)
        pg.pdf(path=f'{OUT}analiz-rapor.pdf', format='A4', print_background=True, prefer_css_page_size=True)
    print(tag, logs)
    b.close()
with sync_playwright() as p:
    run(1440, 900, 'masaustu', p); run(390, 844, 'mobil', p)
