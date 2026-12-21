import { createDailyClient, cellAt } from './daily-client.mjs';

// Read-only public data endpoint. Change here after a custom domain is verified.
export const ENDPOINT = 'https://iklimanaliz-veri.dugun-albumu.workers.dev';
export const CATALOG_URL = '../../veri/daily-catalog.json';
export const VARIABLES = ['tmin_utc3','tmean_utc3','tmax_utc3','pr_utc3'];
const DAY=86400000, TABLE_PREVIEW_LIMIT=366;
const fail=message=>{throw new Error(message)};
const day=s=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)) fail('Geçersiz tarih.');
  const t=Date.parse(s+'T00:00:00Z');
  if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==s) fail('Geçersiz tarih.');
  return t;
};
const fmtDateTr=s=>s.slice(8,10)+'.'+s.slice(5,7)+'.'+s.slice(0,4);

export function parseCatalog(raw){
  if(!raw||typeof raw!=='object'||raw.schema!=='iklimanaliz.daily.catalog.v1') fail('Arşiv kataloğu biçimi geçersiz.');
  if(!Array.isArray(raw.years)||!raw.years.length) fail('Arşiv kataloğunda doğrulanmış yıl yok.');
  const byYear=new Map(), years=[];
  for(const y of raw.years){
    const num=Number(y?.year);
    if(!Number.isInteger(num)||num<1950||num>2100||byYear.has(num)) fail('Katalog yıl kaydı geçersiz.');
    if(day(y.first)>day(y.through)) fail('Katalog tarih aralığı geçersiz.');
    const entry={year:num,first:y.first,through:y.through,days:Number(y.days),final:Boolean(y.final)};
    byYear.set(num,entry);
    years.push(entry);
  }
  years.sort((a,b)=>a.year-b.year);
  const ranges=[];
  for(const e of years){
    const prev=ranges.at(-1);
    if(prev&&day(prev.through)+DAY===day(e.first)){
      prev.through=e.through;
      prev.years.push(e.year);
    }else{
      ranges.push({first:e.first,through:e.through,years:[e.year]});
    }
  }
  return {
    schema:raw.schema,
    generatedAt:raw.generated_at||null,
    firstDate:years[0].first,
    lastDate:years.at(-1).through,
    totalYears:years.length,
    years,
    byYear,
    ranges,
  };
}

export async function loadCatalog(url=CATALOG_URL,signal){
  const resp=await fetch(url,{cache:'no-cache',signal});
  if(!resp.ok) fail(`Arşiv kataloğu okunamadı (HTTP ${resp.status}).`);
  return parseCatalog(await resp.json());
}

export function validateDates(from,to,catalog){
  if(day(from)>day(to)) fail('Başlangıç tarihi bitişten sonra olamaz.');
  if(!catalog) return;
  if(from<catalog.firstDate||to>catalog.lastDate){
    fail(`Tarih aralığı doğrulanmış arşiv içinde olmalı (${fmtDateTr(catalog.firstDate)} – ${fmtDateTr(catalog.lastDate)}).`);
  }
  const firstY=+from.slice(0,4), lastY=+to.slice(0,4);
  for(let y=firstY;y<=lastY;y++){
    const entry=catalog.byYear.get(y);
    if(!entry) fail(`Seçilen tarih aralığı henüz yüklenmemiş bir yılı (${y}) içeriyor.`);
    const segStart=y===firstY?from:y+'-01-01';
    const segEnd=y===lastY?to:y+'-12-31';
    if(segStart<entry.first||segEnd>entry.through){
      fail(`${y} yılı için doğrulanmış kapsam ${fmtDateTr(entry.first)} – ${fmtDateTr(entry.through)} arasındadır.`);
    }
  }
}

export async function readDaily(client,cell,from,to,signal,catalog){
  validateDates(from,to,catalog);
  const dates=[], values=Object.fromEntries(VARIABLES.map(v=>[v,[]]));
  const first=+from.slice(0,4),last=+to.slice(0,4);
  for(let year=first;year<=last;year++){
    signal?.throwIfAborted();
    const metadata=await client.manifest(year,{signal});
    const segmentStart=from>metadata.first?from:metadata.first;
    const segmentEnd=to<year+'-12-31'?to:year+'-12-31';
    if(metadata.through<segmentEnd) fail('Arşiv seçilen bitiş tarihine kadar hazır değil.');
    const expected=(day(segmentEnd)-day(segmentStart))/DAY+1;
    const outputs=await Promise.all(VARIABLES.map(variable=>client.readYear({year,variable,iy:cell.iy,ix:cell.ix,from,to,signal,metadata})));
    for(let j=0;j<outputs.length;j++){
      const out=outputs[j];
      if(out.dates.length!==expected||out.values.length!==expected) fail('Günlük veri kapsamı uyuşmuyor.');
      for(let i=0;i<expected;i++) if(out.dates[i]!==new Date(day(segmentStart)+DAY*i).toISOString().slice(0,10)) fail('Günlük tarih dizisi uyuşmuyor.');
      values[VARIABLES[j]].push(...out.values);
    }
    dates.push(...outputs[0].dates);
  }
  if(dates.length!==(day(to)-day(from))/DAY+1) fail('Günlük veri kapsamı eksik.');
  return {cell,from,to,dates,values};
}

const finite=arr=>arr.filter(Number.isFinite);
export function summarize(r){
  const stats={};
  for(const v of VARIABLES){
    const list=finite(r.values[v]), total=list.reduce((s,x)=>s+x,0);
    stats[v]={count:list.length,value:list.length?(v==='pr_utc3'?total:total/list.length):null};
  }
  return stats;
}
export function makeCsv(r){
  const rows=['date,latitude_deg_n,longitude_deg_e,utc_offset,tmin_c,tmean_c,tmax_c,precip_mm'];
  for(let i=0;i<r.dates.length;i++) rows.push([r.dates[i],r.cell.lat.toFixed(1),r.cell.lon.toFixed(1),'UTC+03:00',...VARIABLES.map(v=>Number.isFinite(r.values[v][i])?r.values[v][i].toFixed(2):'')].join(','));
  return rows.join('\r\n')+'\r\n';
}

const $=id=>document.getElementById(id);
const locale=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('tr-TR',{minimumFractionDigits:d,maximumFractionDigits:d}):'—';
const displayCell=c=>`${locale(c.lat,1)}° K, ${locale(c.lon,1)}° D`;
const colors={tmin_utc3:'#28798d',tmean_utc3:'#162e40',tmax_utc3:'#a7311d',pr_utc3:'#28798d'};
const dateLabel=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(2,4);

function drawPlot(cv,r,rain){
  const W=Math.floor(cv.clientWidth), H=Math.floor(cv.clientHeight);
  if(W<80||H<80) return;
  const ratio=Math.min(window.devicePixelRatio||1,2);
  cv.width=Math.round(W*ratio);cv.height=Math.round(H*ratio);
  const ctx=cv.getContext('2d');ctx.scale(ratio,ratio);
  const vars=rain?['pr_utc3']:VARIABLES.slice(0,3), nums=vars.flatMap(v=>finite(r.values[v]));
  const l=52,t=12,rp=12,b=32, pw=W-l-rp,ph=H-t-b,n=r.dates.length;
  ctx.font='12px "IBM Plex Sans",sans-serif';ctx.fillStyle='#4a5f6d';
  if(!nums.length){ctx.fillText('Geçerli değer yok.',l,t+20);return}
  let lo=rain?0:Math.min(...nums),hi=Math.max(...nums);
  if(!rain){lo=Math.floor(lo/5)*5;hi=Math.ceil(hi/5)*5}
  else{hi=Math.max(1,Math.ceil(hi/5)*5)}
  if(hi<=lo){lo-=1;hi+=1}
  const X=i=>l+(i+.5)*pw/n,Y=v=>t+(hi-v)*ph/(hi-lo);
  ctx.lineWidth=1;
  for(let i=0;i<=4;i++){
    const val=lo+(hi-lo)*i/4,y=Y(val);
    ctx.strokeStyle='#d3dcdf';ctx.beginPath();ctx.moveTo(l,y);ctx.lineTo(W-rp,y);ctx.stroke();
    ctx.fillStyle='#4a5f6d';ctx.textAlign='right';ctx.fillText(locale(val,1),l-7,y+4);
  }
  ctx.strokeStyle='#a4b4bc';ctx.strokeRect(l,t,pw,ph);
  const ticks=Math.min(n,Math.max(2,Math.floor(pw/95)));
  for(let j=0;j<ticks;j++){
    const i=ticks===1?0:Math.round((n-1)*j/(ticks-1));
    ctx.fillStyle='#4a5f6d';ctx.textAlign=j===0?'left':j===ticks-1?'right':'center';
    ctx.fillText(dateLabel(r.dates[i]),ticks===1?l:j===0?l:j===ticks-1?W-rp:X(i),H-10);
  }
  if(rain){
    ctx.fillStyle=colors.pr_utc3;const bw=Math.max(.6,pw/n*.78);
    r.values.pr_utc3.forEach((v,i)=>{if(Number.isFinite(v)) ctx.fillRect(X(i)-bw/2,Y(v),bw,Math.max(0,Y(0)-Y(v)))});
  }else for(const v of vars){
    ctx.strokeStyle=colors[v];ctx.lineWidth=1.35;ctx.beginPath();let prev=false;
    r.values[v].forEach((z,i)=>{if(!Number.isFinite(z)){prev=false;return}if(prev)ctx.lineTo(X(i),Y(z));else ctx.moveTo(X(i),Y(z));prev=true});
    ctx.stroke();
    ctx.fillStyle=colors[v];
    r.values[v].forEach((z,i)=>{if(Number.isFinite(z)&&!Number.isFinite(r.values[v][i-1])&&!Number.isFinite(r.values[v][i+1])){ctx.beginPath();ctx.arc(X(i),Y(z),2.3,0,Math.PI*2);ctx.fill()}});
  }
}

export function buildPresets(catalog){
  const latestSpan=catalog.ranges.at(-1);
  const latestYear=catalog.years.at(-1);
  const presets=[], seen=new Set();
  const add=(label,from,to)=>{
    const k=from+'|'+to;
    if(!seen.has(k)){seen.add(k);presets.push({label,from,to})}
  };
  add(String(latestYear.year),latestYear.first,latestYear.through);
  if(catalog.years.length>=2){
    const prev=catalog.years.at(-2);
    add(String(prev.year),prev.first,prev.through);
  }
  if(latestSpan.years.length>=5){
    const start5=catalog.byYear.get(latestSpan.years.at(-5));
    add(`${start5.year}–${latestYear.year}`,start5.first,latestYear.through);
  }
  if(latestSpan.years.length>=2){
    const firstY=latestSpan.years[0], lastY=latestSpan.years.at(-1);
    add(`Tümü (${firstY}–${lastY})`,latestSpan.first,latestSpan.through);
  }
  return presets;
}

function start(){
  const client=createDailyClient(ENDPOINT);
  let catalog=null, controller=null, token=0, result=null, map=null, marker=null;
  const form=$('dailyForm'), output=$('dailyOutput'), empty=$('dailyEmpty'), status=$('dailyStatus');
  const submitBtn=$('dailySubmit');
  const tell=(txt,error=false)=>{status.textContent=txt;status.classList.toggle('err',error)};
  const clearResult=(msg='Seçilen hücrenin günlük serisi burada gösterilecek.')=>{
    result=null; output.hidden=true; empty.hidden=false;empty.textContent=msg;$('dailyCsv').disabled=true;
  };
  const stop=()=>{++token;controller?.abort();controller=null;$('dailyCancel').disabled=true;$('dailyResults').setAttribute('aria-busy','false')};
  const reset=()=>{stop();clearResult();if(catalog)tell('Seçim değişti. Seriyi yeniden getirin.')};
  const coords=()=>cellAt($('dailyLat').valueAsNumber,$('dailyLon').valueAsNumber);
  function setCell(c,replaceInput=false){
    if(replaceInput){$('dailyLat').value=c.lat.toFixed(1);$('dailyLon').value=c.lon.toFixed(1)}
    $('dailyCell').textContent='Grid merkezi: '+displayCell(c);
    if(marker) marker.setBounds([[c.lat-.05,c.lon-.05],[c.lat+.05,c.lon+.05]]);
  }
  function rerender(){if(result&&!output.hidden){drawPlot($('dailyTempChart'),result,false);drawPlot($('dailyRainChart'),result,true)}}
  function render(r){
    const stats=summarize(r), total=Object.values(stats).reduce((s,x)=>s+x.count,0);
    if(!total){clearResult('Bu hücrede seçilen tarih aralığı için geçerli veri yok (deniz veya boş grid hücresi).');tell('Geçerli veri bulunamadı. Başka bir hücre seçin.');return}
    result=r;empty.hidden=true;output.hidden=false;$('dailyCsv').disabled=false;
    $('dailyTitle').textContent=displayCell(r.cell)+' — günlük seri';
    $('dailyCoverage').textContent=`${r.from} – ${r.to} · ${r.dates.length} gün · ERA5-Land 0,1° · UTC+3`;
    const metrics=$('dailyMetrics');metrics.replaceChildren();
    const names=['Ort. minimum sıcaklık','Ort. günlük sıcaklık','Ort. maksimum sıcaklık','Toplam yağış'];
    for(let j=0;j<VARIABLES.length;j++){
      const v=VARIABLES[j], s=stats[v], div=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd'),small=document.createElement('small');
      dt.textContent=names[j];dd.textContent=s.count?locale(s.value)+(j===3?' mm':' °C'):'—';
      small.textContent=`${s.count}/${r.dates.length} geçerli gün`+(j===3&&s.count&&s.count<r.dates.length?' · kısmi toplam':'');
      div.append(dt,dd,small);metrics.append(div);
    }
    const tableNote=$('dailyTableNote');
    const shown=Math.min(r.dates.length,TABLE_PREVIEW_LIMIT);
    const frag=document.createDocumentFragment();
    for(let i=0;i<shown;i++){
      const tr=document.createElement('tr');
      for(const x of [r.dates[i],...VARIABLES.map(v=>locale(r.values[v][i]))]){const td=document.createElement('td');td.textContent=x;tr.append(td)}
      frag.append(tr);
    }
    $('dailyTable').replaceChildren(frag);
    if(r.dates.length>TABLE_PREVIEW_LIMIT){
      tableNote.hidden=false;
      tableNote.textContent=`Tabloda performans için ilk ${TABLE_PREVIEW_LIMIT} gün gösteriliyor (toplam ${r.dates.length.toLocaleString('tr-TR')} gün). Tüm seriyi almak için CSV indirin.`;
    }else{
      tableNote.hidden=true;
      tableNote.textContent='';
    }
    tell(total===r.dates.length*4?'Tüm günlük değerler okundu.':'Seri okundu; bazı değerler eksik. Eksik değerler sıfır değildir.');
    requestAnimationFrame(rerender);
  }
  function applyCatalog(cat){
    catalog=cat;
    const fromEl=$('dailyFrom'), toEl=$('dailyTo'), latest=cat.years.at(-1);
    fromEl.min=cat.firstDate; fromEl.max=cat.lastDate;
    toEl.min=cat.firstDate; toEl.max=cat.lastDate;
    fromEl.value=latest.first; toEl.value=latest.through;
    fromEl.disabled=false; toEl.disabled=false;
    const presetsEl=$('dailyPresets'); presetsEl.replaceChildren();
    for(const p of buildPresets(cat)){
      const b=document.createElement('button');
      b.type='button'; b.textContent=p.label;
      b.addEventListener('click',()=>{fromEl.value=p.from;toEl.value=p.to;reset()});
      presetsEl.append(b);
    }
    const spans=cat.ranges.map(s=>`${fmtDateTr(s.first)} – ${fmtDateTr(s.through)}`).join(', ');
    $('dailyCatalogHint').textContent=`Doğrulanmış arşiv: ${spans} (${cat.totalYears} yıl). Türkiye yerel günü (sabit UTC+3).`;
    submitBtn.disabled=false;
    tell('Seriyi getirmek için düğmeye basın.');
  }
  for(const id of ['dailyLat','dailyLon','dailyFrom','dailyTo']) $(id).addEventListener('input',()=>{
    reset();
    if(id==='dailyLat'||id==='dailyLon'){try{setCell(coords())}catch{ $('dailyCell').textContent='Arşiv koordinat sınırları içinde bir hücre seçin.'}}
  });
  $('dailyCancel').addEventListener('click',()=>{stop();clearResult();tell('İstek iptal edildi.')});
  $('dailyCsv').addEventListener('click',()=>{
    if(!result)return;
    const blob=new Blob(['\ufeff'+makeCsv(result)],{type:'text/csv;charset=utf-8'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download=`iklimanaliz-gunluk-${result.cell.lat.toFixed(1)}-${result.cell.lon.toFixed(1)}-${result.from}_${result.to}.csv`;
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  });
  form.addEventListener('submit',async e=>{
    e.preventDefault();stop();clearResult();
    if(!catalog){tell('Arşiv kataloğu henüz hazır değil.',true);return}
    let c,from=$('dailyFrom').value,to=$('dailyTo').value;
    try{c=coords();validateDates(from,to,catalog);setCell(c,true)}catch(err){tell(err.message,true);return}
    const my=++token;controller=new AbortController();const signal=controller.signal;
    $('dailyCancel').disabled=false;$('dailyResults').setAttribute('aria-busy','true');
    tell('Arşivden yalnızca seçilen hücrenin günlük değerleri okunuyor…');
    try{const r=await readDaily(client,c,from,to,signal,catalog);if(my===token) render(r)}
    catch(err){if(my===token){controller?.abort();clearResult();tell('Veri okunamadı: '+(err.message||'Bağlantı hatası')+'. Tekrar deneyin.',true)}}
    finally{if(my===token){controller=null;$('dailyCancel').disabled=true;$('dailyResults').setAttribute('aria-busy','false')}}
  });
  if(window.ResizeObserver){const observer=new ResizeObserver(rerender);observer.observe($('dailyOutput'))}
  else window.addEventListener('resize',rerender);
  loadCatalog().then(applyCatalog).catch(err=>{
    $('dailyCatalogHint').textContent='Arşiv kataloğu yüklenemedi.';
    tell('Arşiv kataloğu yüklenemedi: '+(err.message||'Bağlantı hatası')+'. Sayfayı yenileyin.',true);
  });
  // Independent map; coordinate entry and data access work even when the map cannot load.
  async function initMap(){
    if(!window.L) fail('Harita bileşeni açılamadı.');
    const L=window.L;
    map=L.map('dailyMap',{zoomSnap:.25,zoomDelta:.75,attributionControl:false,preferCanvas:true,scrollWheelZoom:false,maxBounds:[[30,18],[46,50]],maxBoundsViscosity:.9,keyboard:true});
    const ext=[[35.5,25],[42.5,45]];
    map.fitBounds(ext,{padding:[8,8]});map.setMinZoom(map.getZoom()-1);
    map.createPane('dailySelection').style.zIndex=450;
    const c=coords();marker=L.rectangle([[c.lat-.05,c.lon-.05],[c.lat+.05,c.lon+.05]],{color:'#a7311d',weight:2,fillColor:'#a7311d',fillOpacity:.45,interactive:false,pane:'dailySelection'}).addTo(map);
    map.on('click',e=>{try{const c=cellAt(e.latlng.lat,e.latlng.lng);reset();setCell(c,true)}catch{tell('Tıklanan konum arşiv gridinin dışında.',true)}});
    const resp=await fetch('../../v2/data/geo.json');if(!resp.ok)fail('Harita sınırları açılamadı.');
    const geo=await resp.json(); const rr=L.canvas({padding:.2}),ll=ring=>ring.map(([x,y])=>[y,x]);
    for(const ring of geo.land)L.polygon(ll(ring),{renderer:rr,color:'#7b919f',weight:.9,fillColor:'#e5e2d9',fillOpacity:1,interactive:false}).addTo(map);
    if(Array.isArray(geo.tr)){
      for(const ring of geo.tr)L.polygon(ll(ring),{renderer:rr,color:'#263f50',weight:1.3,fillColor:'#f7f5ee',fillOpacity:1,interactive:false}).addTo(map);
    }
    for(const ring of geo.lakes)L.polygon(ll(ring),{renderer:rr,color:'#5b8199',weight:.6,fillColor:'#9ec0d4',fillOpacity:1,interactive:false}).addTo(map);
    for(const ring of geo.provinces)L.polygon(ll(ring),{renderer:rr,color:'#6d8290',weight:.7,fill:false,interactive:false}).addTo(map);
    marker.bringToFront();
  }
  initMap().catch(()=>{$('dailyMapHint').textContent='Harita sınırları yüklenemedi. Enlem ve boylam yazarak veri okuyabilirsiniz.'});
}
if(typeof document!=='undefined') start();
