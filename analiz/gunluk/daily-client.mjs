// ERA5-Land daily archive v1 browser client. No credentials required.
const SPECS = Object.freeze({
  tmin_utc3: ['<i2', -32768, 'degree_Celsius'],
  tmax_utc3: ['<i2', -32768, 'degree_Celsius'],
  tmean_utc3: ['<i2', -32768, 'degree_Celsius'],
  pr_utc3: ['<u2', 65535, 'mm'],
});
const N = 71 * 201;
const DAY = 86400000;
function assert(ok, msg) { if (!ok) throw new Error(msg); }
function iso(ts) { return new Date(ts).toISOString().slice(0,10); }
function parseDate(str) {
  assert(typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str), 'Geçersiz tarih');
  const ms=Date.parse(str+'T00:00:00Z');
  assert(Number.isFinite(ms) && iso(ms)===str, 'Geçersiz tarih');
  return ms;
}
function yearOk(y) { return Number.isInteger(y)&&y>=1950&&y<=2100; }
export function validateManifest(m, year) {
  assert(m && yearOk(year) && m.year===year && m.schema==='iklimanaliz.daily.v1', 'Manifest sürümü/yılı uyuşmuyor');
  assert(m.first===year+'-01-01', 'Manifest başlangıcı uyuşmuyor');
  const first=parseDate(m.first), through=parseDate(m.through), days=(through-first)/DAY+1, full=(Date.UTC(year+1,0,1)-first)/DAY;
  assert(Number.isInteger(days)&&days===m.days&&days>0&&days<=full&&typeof m.final==='boolean'&&(!m.final||days===full),'Manifest tarih kapsamı uyuşmuyor');
  const g=m.grid;
  assert(m.clock==='UTC+3 fixed'&&m.layout==='C latitude,longitude,day; little endian'&&g&&g.shape?.length===2&&g.shape[0]===71&&g.shape[1]===201&&g.lat_start===42.5&&g.lat_step===-.1&&g.lon_start===25&&g.lon_step===.1,'Manifest grid/saat düzeni uyuşmuyor');
  assert(m.variables&&Object.keys(m.variables).length===4,'Manifest değişkenleri eksik');
  for (const [name,[dtype,fill,unit]] of Object.entries(SPECS)) {
    const v=m.variables[name];
    assert(v&&v.dtype===dtype&&v.fill===fill&&v.units===unit&&v.scale===.01&&v.offset===0,'Manifest kodlama uyuşmuyor: '+name);
    assert(typeof v.sha256==='string'&&/^[0-9a-f]{64}$/.test(v.sha256)&&v.key==='daily/v1/'+year+'/'+name+'-'+v.sha256+'.bin'&&v.bytes===N*days*2,'Manifest nesnesi uyuşmuyor: '+name);
  }
  return m;
}
export function cellAt(lat,lon) {
  assert(Number.isFinite(lat)&&Number.isFinite(lon)&&lat>=35.5&&lat<=42.5&&lon>=25&&lon<=45,'Grid dışında');
  const iy=Math.round((42.5-lat)*10), ix=Math.round((lon-25)*10);
  return {iy,ix,lat:Math.round((42.5-iy*.1)*10)/10,lon:Math.round((25+ix*.1)*10)/10};
}
export function createDailyClient(base,{fetcher=globalThis.fetch}={}) {
  const root=new URL(base);
  assert(root.protocol==='https:'&&!root.username&&!root.password&&root.pathname==='/'&&!root.search&&!root.hash,'Geçersiz veri sunucusu');
  assert(typeof fetcher==='function','Fetch gerekli');
  const url=key=>new URL(key,root).href;
  async function manifest(year,{signal}={}) {
    assert(yearOk(year),'Geçersiz yıl');
    const r=await fetcher(url('daily/v1/'+year+'/manifest.json'),{signal,redirect:'error',cache:'no-cache'});
    if(r.status===404) throw new Error(year+' veri manifesti mevcut değil');
    assert(r.status===200,'Manifest HTTP '+r.status);
    return validateManifest(await r.json(),year);
  }
  async function readYear({year,variable,iy,ix,from,to,signal,metadata}) {
    assert(Number.isInteger(iy)&&iy>=0&&iy<71&&Number.isInteger(ix)&&ix>=0&&ix<201,'Geçersiz grid hücresi');
    assert(Object.hasOwn(SPECS,variable),'Geçersiz değişken');
    const m=metadata?validateManifest(metadata,year):await manifest(year,{signal});
    const first=parseDate(m.first), through=parseDate(m.through);
    const start=Math.max(first,from===undefined?first:parseDate(from));
    const end=Math.min(through,to===undefined?through:parseDate(to));
    if(start>end) return {year,variable,iy,ix,dates:[],values:[],through:m.through,final:m.final};
    const count=(end-start)/DAY+1,a=(start-first)/DAY;
    const v=m.variables[variable], offset=2*((iy*201+ix)*m.days+a), last=offset+2*count-1;
    const r=await fetcher(url(v.key),{signal,redirect:'error',headers:{Range:'bytes='+offset+'-'+last}});
    if (r.status!==206) {
      if(r.body) await r.body.cancel().catch(()=>{});
      throw new Error('Parçalı okuma gerekli; HTTP '+r.status);
    }
    assert(r.headers.get('content-range')==='bytes '+offset+'-'+last+'/'+v.bytes,'Content-Range uyuşmuyor');
    const length=r.headers.get('content-length');
    assert(length===null||Number(length)===count*2,'Yanıt boyutu uyuşmuyor');
    const buf=await r.arrayBuffer();
    assert(buf.byteLength===count*2,'Parçalı veri boyutu uyuşmuyor');
    const dv=new DataView(buf);const dates=[],values=[];
    for(let i=0;i<count;i++){
      const packed=v.dtype==='<i2'?dv.getInt16(2*i,true):dv.getUint16(2*i,true);
      dates.push(iso(start+i*DAY));values.push(packed===v.fill?null:packed*v.scale);
    }
    return {year,variable,iy,ix,dates,values,through:m.through,final:m.final};
  }
  async function series({variable,iy,ix,from,to,signal}) {
    const first=parseDate(from),last=parseDate(to);assert(first<=last,'Tarih sırası yanlış');
    const firstYear=new Date(first).getUTCFullYear(),lastYear=new Date(last).getUTCFullYear();
    assert(yearOk(firstYear)&&yearOk(lastYear),'Geçersiz yıl');
    const dates=[],values=[],coverage=[];
    // Sequential requests: avoids flooding R2, allows cancellation.
    for(let y=firstYear;y<=lastYear;y++) {
      signal?.throwIfAborted();
      const r=await readYear({year:y,variable,iy,ix,from,to,signal});
      dates.push(...r.dates);values.push(...r.values);coverage.push({year:y,through:r.through,final:r.final});
    }
    return {variable,iy,ix,dates,values,coverage};
  }
  return {manifest,readYear,series};
}

