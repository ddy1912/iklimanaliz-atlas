// Sıkıştırılmış yıllık dizi (.ikz): veri/<aile>/paket/<KOD>.ikz. Aynı adlı .bin dosyasının birebir (bit düzeyinde) kopyasını taşır.
// Biçim (gzip açıldıktan sonra): 'IKZ1' | uint32 NY | uint32 N | uint32 CRC32(.bin) | NY*N düşük bayt | NY*N yüksek bayt.
// Her değer: zigzag(d mod 2^16), d = a[y,c] − a[y−1,c] − a[y,c−1] + a[y−1,c−1] (sınır dışı 0). Üreten araç: v2/tools/paketle.mjs.
const HEAD = 16;
let T = null;
export function crc32(u8) {
  if (!T) { T = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; T[n] = c >>> 0; } }
  let c = 0xffffffff; for (let i = 0; i < u8.length; i++) c = T[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
export function encode(bin, NY, N) { // bin: Uint8Array (.bin içeriği) → gzip'lenmemiş paket
  const a = new Int16Array(bin.slice().buffer), M = NY * N;
  if (a.length !== M) throw new Error('beklenmeyen boyut');
  const out = new Uint8Array(HEAD + 2 * M), dv = new DataView(out.buffer);
  out.set([73, 75, 90, 49]); dv.setUint32(4, NY, true); dv.setUint32(8, N, true); dv.setUint32(12, crc32(bin), true);
  for (let y = 0, i = 0; y < NY; y++) for (let c = 0; c < N; c++, i++) {
    const d = ((a[i] - (y ? a[i - N] : 0) - (c ? a[i - 1] : 0) + (y && c ? a[i - N - 1] : 0)) << 16) >> 16;
    const z = (d << 1) ^ (d >> 15);
    out[HEAD + i] = z & 255; out[HEAD + M + i] = (z >> 8) & 255;
  }
  return out;
}
export function decode(buf) { // gzip'i açılmış ArrayBuffer → .bin ile aynı ArrayBuffer
  const u = new Uint8Array(buf), dv = new DataView(buf);
  if (u.length < HEAD || u[0] !== 73 || u[1] !== 75 || u[2] !== 90 || u[3] !== 49) throw new Error('paket biçimi tanınmadı');
  const NY = dv.getUint32(4, true), N = dv.getUint32(8, true), M = NY * N;
  if (u.length !== HEAD + 2 * M) throw new Error('paket eksik');
  const a = new Int16Array(M);
  for (let y = 0, i = 0; y < NY; y++) {
    let row = 0; // satır içi birikimli fark; Int16Array ataması mod 2^16 sarar
    for (let c = 0; c < N; c++, i++) {
      const z = u[HEAD + i] | (u[HEAD + M + i] << 8);
      row += (z >>> 1) ^ -(z & 1);
      a[i] = row + (y ? a[i - N] : 0);
    }
  }
  if (crc32(new Uint8Array(a.buffer)) !== dv.getUint32(12, true)) throw new Error('paket sağlaması tutmadı');
  return a.buffer;
}
export const supported = () => typeof DecompressionStream === 'function' && new Uint8Array(new Uint16Array([1]).buffer)[0] === 1;
export async function loadPacked(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
  return decode(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
