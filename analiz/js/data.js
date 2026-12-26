// Veri yükleme: aileler (sıcaklık, yağış…), gösterge kataloğu, önbellek. Yeni aile meta.json görününce kendiliğinden eklenir.
import * as core from '../../v2/js/core.js';
import { INDICES, GROUPS } from '../../v2/js/indices.js?v=10';

export const FAMILIES = [
  { id: 'sicaklik', ad: 'Sıcaklık', dir: 'veri/indisler/', cur: 'veri/indisler/guncel/' },
  { id: 'yagis', ad: 'Yağış', dir: 'veri/yagis/', cur: 'veri/yagis/guncel/' },
  { id: 'isi', ad: 'Isı stresi', dir: 'veri/isi/' },
];
export const SEASONS = [
  { id: 'yil', ad: 'Yıllık', pre: '' },
  { id: 'JJA', ad: 'Yaz (HAZ–AĞU)', pre: 'JJA_' },
  { id: 'DJF', ad: 'Kış (ARA–ŞUB)', pre: 'DJF_' },
  { id: 'MAM', ad: 'Bahar (MAR–MAY)', pre: 'MAM_' },
  { id: 'SON', ad: 'Sonbahar (EYL–KAS)', pre: 'SON_' },
];

export function browserIO(root) {
  const U = p => new URL(p, root).href;
  return {
    json: async p => { const r = await fetch(U(p), { cache: 'no-cache' }); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); },
    buf: async (p, v) => { const r = await fetch(U(p) + (v ? '?v=' + encodeURIComponent(v) : '')); if (!r.ok) throw new Error(p + ' ' + r.status); return r.arrayBuffer(); },
  };
}

export async function openData(io) {
  const cb = await io.buf(FAMILIES[0].dir + 'cells.bin'), pb = await io.buf(FAMILIES[0].dir + 'province_of_cell.bin');
  const cells = core.parseCells(cb), provOf = core.parseProvinces(pb, cells.N);
  const fams = [];
  for (const f of FAMILIES) {
    let meta; try { meta = await io.json(f.dir + 'meta.json'); } catch (e) { continue; }
    if (meta.ncells !== cells.N || !meta.indices) continue;
    let cur = null; if (f.cur && (f.id === 'sicaklik' || meta.current)) try { cur = await io.json(f.cur + 'meta_cur.json'); } catch (e) { /* güncel yıl yok */ }
    fams.push({ ...f, meta, curMeta: cur });
  }
  return { io, cells, provOf, fams, cache: new Map(), catalog: buildCatalog(fams) };
}

// Gösterge kataloğu: mevsimli varyantlar (JJA_/DJF_ …) temel göstergeye bağlanır, listede ayrı görünmez.
export function buildCatalog(fams) {
  const entries = [], byId = new Map();
  for (const fam of fams) {
    const codes = Object.keys(fam.meta.indices), has = new Set(codes);
    const seasonOf = c => SEASONS.find(s => s.pre && c.startsWith(s.pre));
    const trName = c => (INDICES[c] && INDICES[c].ad) || fam.meta.indices[c].label_tr || fam.meta.indices[c].label || c;
    const add = (c, grp) => {
      if (seasonOf(c) || byId.has(c)) return;
      const seasons = { yil: c };
      for (const s of SEASONS) if (s.pre && has.has(s.pre + c)) seasons[s.id] = s.pre + c;
      const m = fam.meta.indices[c], I = INDICES[c];
      const e = { id: c, fam: fam.id, famAd: fam.ad, grup: grp, ad: trName(c), tanim: (I && I.tanim) || '', unit: (I && I.birim) || m.unit, dir: I ? I.dir : 1, seasons, label: m.label };
      entries.push(e); byId.set(c, e);
    };
    if (fam.id === 'sicaklik') for (const g of GROUPS) { if (g.termal) continue; for (const c of g.kodlar) if (has.has(c)) add(c, g.ad); }
    for (const c of codes) add(c, fam.meta.indices[c].group_tr || fam.meta.indices[c].group || fam.ad);
  }
  return { entries, byId };
}
// Seçili mevsim için gerçek dosya kodu ve ad; mevsim desteklenmiyorsa yıllığa düşer (fallback: true)
export function resolveIndicator(cat, id, season) {
  const e = cat.byId.get(id); if (!e) return null;
  const code = e.seasons[season] || e.seasons.yil, fallback = season !== 'yil' && !e.seasons[season];
  const se = SEASONS.find(s => s.id === season);
  const nm = (!fallback && season !== 'yil' && INDICES[code] && INDICES[code].ad) || e.ad;
  return { ...e, code, fallback, not: (INDICES[code] && INDICES[code].not) || '', adMevsim: nm, mevsim: !fallback && season !== 'yil' && se ? se.ad : '' };
}

export function loadIndex(D, famId, code) {
  const key = famId + '/' + code;
  if (!D.cache.has(key)) {
    const fam = D.fams.find(f => f.id === famId), m = fam.meta.indices[code];
    D.cache.set(key, Promise.all([D.io.buf(fam.dir + m.file), D.io.buf(fam.dir + m.normal_file)]).then(([data, normal]) => {
      const ix = { meta: m, scale: m.scale, N: D.cells.N, nY: fam.meta.years.n, y0: fam.meta.years.first, data: new Int16Array(data), normal: new Int16Array(normal) };
      if (ix.data.length !== ix.nY * ix.N) throw new Error(code + ' beklenen boyutta değil');
      return ix;
    }));
  }
  return D.cache.get(key);
}
export function loadCur(D, famId, code) {
  const fam = D.fams.find(f => f.id === famId), cm = fam && fam.curMeta, e = cm && cm.indices && cm.indices[code];
  if (!e) return Promise.resolve(null);
  const key = 'cur/' + famId + '/' + code;
  if (!D.cache.has(key)) D.cache.set(key, Promise.all([D.io.buf(fam.cur + code + '_cur.bin', cm.generated_utc), D.io.buf(fam.cur + code + '_cur_normal.bin', cm.generated_utc)]).then(([data, normal]) => core.parseCur(cm, e, { data, normal }, D.cells.N)).catch(() => null));
  return D.cache.get(key);
}
