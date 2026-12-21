(()=>{
const names=Object.keys(coarse),points=cities.slice().sort((a,b)=>a[0].localeCompare(b[0],'tr'));
for(const n of names)by('native-models').append(new Option(n,n));
points.forEach(([n],i)=>by('city').add(new Option(n,i)));
by('city').add(new Option('Harita / koordinat seçimi','map'));by('city').lastChild.disabled=true;
by('city').value=points.findIndex(p=>p[0]==='Kırşehir');
let x=34.16,y=39.15,rows=[],idx=0,spread=false;
const num=v=>v.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}),signed=v=>(v>0?'+':'')+num(v);
const at=(cells,x,y)=>cells.find(([w,s,e,n])=>x>=w&&x<e&&y>=s&&y<n);
const cart=atlas({future:true,find:(a,b)=>at(rows,a,b),pick:(_,a,b)=>{x=a;y=b;by('city').value='map';update()},title:(r,a,b)=>(spread?num(r[5][idx]):signed(r[5][idx]))+' °C  ·  '+num(b)+'°K '+num(a)+'°D'});
// Fixed breakpoints; all displayed scenarios, periods and models use the same bins.
const warming={cuts:[0,1,2,3,4,5,6,7,8],colors:['#427ba3','#fff6dc','#fee2a7','#fec875','#fa9a54','#e9723d','#d64730','#ac302b','#7e2134','#4b153d']};
const uncertainty={cuts:[.5,1,1.5,2,2.5,3,3.5],colors:['#f1f0fa','#dcdbf3','#beb8e2','#a197ce','#8178b5','#664a9b','#512578','#361655']};
const breaksText=(cuts,i)=>i===0?(spread?'0–'+String(cuts[0]).replace('.',','):'< 0'):i===cuts.length?'≥ '+String(cuts.at(-1)).replace('.',','):String(cuts[i-1]).replace('.',',')+'–'+String(cuts[i]).replace('.',',');
const makeRow=(label,v,active,click,limit)=>{
 const el=document.createElement(click?'button':'div');el.className='lrow';
 if(click){el.type='button';el.setAttribute('aria-pressed',String(active));el.onclick=click}
 const title=document.createElement('span');title.textContent=label;el.append(title);
 const bar=document.createElement('i');bar.style.width=100*Math.min(1,Math.abs(v)/limit)+'%';if(v<0)bar.classList.add('negative');bar.setAttribute('aria-hidden','true');el.append(bar);
 const val=document.createElement('b');val.textContent=spread?num(v):signed(v);el.append(val);return el;
};
function update(){
 const layer=by('model').value;spread=layer==='spread';
 const j=by('time').selectedIndex,k=by('ssp').selectedIndex;
 idx=4+k*4+j;
 const {cuts,colors}=spread?uncertainty:warming;
 const bin=v=>cuts.reduce((count,b)=>count+(v>=b?1:0),0);
 const format=v=>(spread?num(v):signed(v))+' °C';
 rows=grids[layer].map(r=>[...r.slice(0,4),colors[bin(r[idx])],r]);
 const r=at(rows,x,y),common=at(grids.median,x,y);
 // Update map, legend and CSV even when selection is not covered by this layer.
 cart.show(rows,r,[x,y]);
 by('coord-lat').value=String(Math.round(y*10000)/10000);
 by('coord-lon').value=String(Math.round(x*10000)/10000);
 by('legend-title').textContent=spread?'Modeller arası fark · °C':'Yaz sıcaklığı değişimi · °C';
 by('scale').style.gridTemplateColumns='repeat('+colors.length+',minmax(0,1fr))';
 by('scale').replaceChildren(...colors.map((c,i)=>{
  const span=document.createElement('span');const sw=document.createElement('b');sw.style.background=c;span.append(sw,breaksText(cuts,i));return span;
 }));
 const location=num(y)+'° K / '+num(x)+'° D';
 by('value').textContent=r?format(r[5][idx]):'Veri yok';
 by('now').textContent=r?(spread?'Açıklık ':layer==='median'?'Medyan ':'Değişim ')+format(r[5][idx]):'Seçili konum bu katmanın dışında';
 by('notice').textContent=r?rows.length+' hücre · '+num(r[2]-r[0])+'° × '+num(r[3]-r[1])+'° · Hücre seçmek için dokunun':'Seçili konumda veri yok. Haritada gösterilen başka bir hücreyi seçin.';
 by('bounds').textContent=r?'Hücre: '+num(r[1])+'–'+num(r[3])+'° K / '+num(r[0])+'–'+num(r[2])+'° D':'Konum: '+location;
 by('hint').textContent=by('model').selectedOptions[0].text+' · '+by('ssp').value+' · '+by('time').value+' · Konum: '+location;
 by('trend').textContent=by('ssp').value+' · '+(spread?'Açıklık':'Değişim')+' (°C)';
 by('seq').replaceChildren();
 by('scenarios').replaceChildren();
 by('compare-period').textContent=by('time').value+' · '+by('model').selectedOptions[0].text+' (°C)';
 if(r){
  const limit=spread?4:9;
  by('seq').append(...Array.from(by('time').options,(o,i)=>makeRow(o.text,r[5][idx-j+i],i===j,()=>{by('time').selectedIndex=i;update()},limit)));
  by('scenarios').append(...Array.from(by('ssp').options,(o,i)=>makeRow(o.text,r[5][4+i*4+j],i===k,()=>{by('ssp').selectedIndex=i;update()},limit)));
 }else{by('seq').textContent='Seçili hücre yok.';by('scenarios').textContent='Seçili hücre yok.'}
 by('models').replaceChildren();
 if(common){
  // These are values regridded to the common grid, not values from native model grids.
  // For spread, model entries are still temperature anomalies, not spread.
  for(const n of names){
   const cell=at(coarse[n],x,y);if(!cell)continue;
   const v=cell[idx],row=makeRow(n,v,false,null,9);row.querySelector('b').textContent=signed(v);by('models').append(row);
  }
  const mm=names.map(n=>at(coarse[n],x,y)?.[idx]).filter(Number.isFinite);
  by('model-note').textContent='2° × 2° ortak grid · ΔT (°C) · '+mm.length+'/5 model'+(mm.length===5?' · Aralık '+num(Math.max(...mm)-Math.min(...mm))+' °C':'');
 }else{
  by('models').textContent='Bu konumda 5 model için ortak hücre yok.';
  by('model-note').textContent='2° × 2° ortak grid';
 }
 const a=by('download');
 if(a.href.startsWith('blob:'))URL.revokeObjectURL(a.href);
 // Same schema as the full grid CSV plus the explicit baseline; sufficient provenance for reuse.
 const scenario=['ssp126','ssp245','ssp370','ssp585'][k],start=2021+j*20,end=start+19;
 const csv=['layer,west,south,east,north,scenario,start_year,end_year,JJA_delta_or_range_C,baseline_start,baseline_end',...grids[layer].map(p=>[layer,...p.slice(0,4),scenario,start,end,p[idx],1995,2014].join(','))].join('\n')+'\n';
 a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 a.download=layer+'_'+scenario+'_'+start+'-'+end+'.csv';
}
by('city').onchange=e=>{const p=points[Number(e.target.value)];if(!p)return;[,x,y]=p;cart.focus(x,y);update()};
by('coords-form').onsubmit=e=>{
 e.preventDefault();
 const a=by('coord-lon').valueAsNumber,b=by('coord-lat').valueAsNumber;
 if(!Number.isFinite(a)||!Number.isFinite(b)||!cart.inside(a,b)){
  by('notice').textContent='Geçerli bir Türkiye kara koordinatı girin.';return;
 }
 x=a;y=b;by('city').value='map';cart.focus(x,y);update();
};
for(const id of ['time','model','ssp'])by(id).onchange=update;
document.querySelector('a[href="#method"]').onclick=()=>document.querySelector('details').open=true;
update();
})();
