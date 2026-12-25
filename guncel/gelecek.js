(()=>{
const names=Object.keys(coarse),points=cities.slice().sort((a,b)=>a[0].localeCompare(b[0],'tr'));
for(let n of names)by('model').add(new Option(n,n));
points.forEach(([n],i)=>by('city').add(new Option(n,i)));
by('city').add(new Option('Harita seçimi','map'));by('city').lastChild.disabled=true;
by('city').value=points.findIndex(p=>p[0]==='Kırşehir');
let x=34.16,y=39.15,layer,idx,spread,rows;
const num=v=>v.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2}),signed=v=>(v>0?'+':'')+num(v);
const at=(rows,x,y)=>rows.find(([w,s,e,n])=>x>=w&&x<e&&y>=s&&y<n);
const cart=atlas({future:true,find:(a,b)=>at(rows,a,b),pick:(_,a,b)=>{x=a;y=b;by('city').value='map';update()},title:(r,a,b)=>num(r[5][idx])+' °C  ·  '+num(b)+'°K '+num(a)+'°D'});
const red=['#649ac3','#fff3cf','#ffdf97','#ffbc6a','#f68a4d','#df5533','#bd302c','#962430','#701c37','#461539'];
const purple=['#f1f0fa','#dcdbf3','#beb8e2','#a197ce','#8178b5','#664a9b','#512578','#361655'];
function update(){
 layer=by('model').value;spread=layer==='spread';
 const j=by('time').selectedIndex,k=by('ssp').selectedIndex;
 idx=4+k*4+j;
 const colors=spread?purple:red;
 // Period-specific bins. Use the same scale across scenarios for each period.
 const step=spread ? .5:[.25,.25,.5,.5][j];
 const start=spread?0:[.25,1,1.5,2.5][j];
 const bin=v=>Math.max(0,Math.min(colors.length-1,Math.floor((v-start)/step)+(spread?0:1)));
 rows=grids[layer].map(r=>[...r.slice(0,4),colors[bin(r[idx])],r]);
 const r=at(rows,x,y),common=at(grids.median,x,y);
 if(!r||!common){by('notice').textContent='Hücre bulunamadı.';return}
 const v=r[5][idx],val=(spread?num(v):signed(v))+' °C';
 cart.show(rows,r,[x,y]);
 by('value').textContent=val;
 by('now').textContent=(spread?'Açıklık ':layer==='median'?'Medyan ':'Değişim ')+val;
 by('scale').style.gridTemplateColumns='repeat('+colors.length+',1fr)';
 by('scale').innerHTML=colors.map((c,i)=>'<span><b style="background:'+c+'"></b>'+(!i&&!spread?'&lt;':i===colors.length-1?'≥':'')+String(start+step*Math.max(0,i-(spread?0:1))).replace('.',',')+'</span>').join('');
 by('notice').textContent=(spread?'Model açıklığı':'ΔT')+' (°C) · '+num(r[2]-r[0])+'° × '+num(r[3]-r[1])+'° · Hücre seçmek için dokunun';
 by('bounds').textContent=num(r[1])+'–'+num(r[3])+'° K   /   '+num(r[0])+'–'+num(r[2])+'° D';
 by('hint').textContent=by('model').selectedOptions[0].text+' · '+by('ssp').value+' · '+by('time').value;
 by('trend').textContent=by('ssp').value+' · '+(spread?'Açıklık':'Değişim')+' (°C)';
 by('seq').innerHTML=Array.from(by('time').options,(o,i)=>'<button class="lrow" aria-pressed="'+(i===j)+'">'+o.text+'<i style="width:'+Math.abs(r[5][idx-j+i])*10+'%"></i><b>'+num(r[5][idx-j+i])+'</b></button>').join('');
 by('seq').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{by('time').selectedIndex=i;update();by('seq').querySelectorAll('button')[i].focus()});
 by('models').innerHTML=names.map(n=>{let v=at(coarse[n],x,y)[idx];return '<div class="lrow">'+n+'<i style="width:'+Math.abs(v)*10+'%"></i><b>'+signed(v)+'</b></div>'}).join('');
 const a=by('download');
 if(a.href.startsWith('blob:'))URL.revokeObjectURL(a.href);
 a.href=URL.createObjectURL(new Blob([['west,south,east,north,JJA_'+(spread?'range':'delta')+'_C',...grids[layer].map(p=>[...p.slice(0,4),p[idx]].join(','))].join('\n')],{type:'text/csv'}));
 a.download=layer+'_'+by('ssp').value+'_'+by('time').value+'.csv';
}
by('city').onchange=e=>{[,x,y]=points[e.target.value];cart.focus(x,y);update()};
for(let id of ['time','model','ssp'])by(id).onchange=update;
document.querySelector('a[href="#method"]').onclick=()=>document.querySelector('details').open=true;
update();
})();
