// veri/indisler ve veri/yagis altındaki <KOD>.bin dosyalarının sıkıştırılmış kopyalarını üretir ya da denetler.
//   node v2/tools/paketle.mjs            → veri/<aile>/paket/<KOD>.ikz yazar (.bin dosyalarına dokunmaz)
//   node v2/tools/paketle.mjs --denetle  → her paketi tarayıcıdaki çözücüyle açar, .bin ile bayt bayt karşılaştırır
// .bin dosyaları yeniden üretilirse bu araç yeniden çalıştırılmalı ve app.js içindeki PAKET_V artırılmalıdır.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { encode, decode } from '../js/paket.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../veri');
const check = process.argv.includes('--denetle');
let n = 0, raw = 0, packed = 0, bad = 0;
for (const fam of ['indisler', 'yagis']) {
  const dir = path.join(root, fam), out = path.join(dir, 'paket'), meta = JSON.parse(readFileSync(path.join(dir, 'meta.json'), 'utf8'));
  if (!check) mkdirSync(out, { recursive: true });
  const names = new Set();
  for (const [code, e] of Object.entries(meta.indices)) {
    const bin = readFileSync(path.join(dir, e.file)), f = path.join(out, code + '.ikz'); names.add(code + '.ikz');
    if (!check) writeFileSync(f, gzipSync(encode(new Uint8Array(bin), meta.years.n, meta.ncells), { level: 9 }));
    let ok = false, z = null;
    if (existsSync(f)) { z = readFileSync(f); try { const u = gunzipSync(z); ok = Buffer.from(decode(u.buffer.slice(u.byteOffset, u.byteOffset + u.length))).equals(bin); } catch (err) { console.error(code, err.message); } }
    if (!ok) { bad++; console.log('HATA   ' + fam + '/' + code + ': paket .bin ile aynı değil'); }
    n++; raw += bin.length; packed += z ? z.length : 0;
  }
  if (existsSync(out)) for (const f of readdirSync(out)) if (!names.has(f)) { bad++; console.log('HATA   fazladan dosya: ' + fam + '/paket/' + f); }
}
console.log(`${bad ? 'HATA' : 'TAMAM'}  ${n} gösterge, .bin ${(raw / 1e6).toFixed(1)} MB → paket ${(packed / 1e6).toFixed(1)} MB; ${bad} sorun`);
process.exit(bad ? 1 : 0);
