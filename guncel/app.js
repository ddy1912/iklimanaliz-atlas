(async function(){
const $=id=>document.getElementById(id);
const places=[...cities].sort((a,b)=>a[0].localeCompare(b[0],'tr'));
const near=(x,y)=>data.reduce((a,b)=>dist(a,x,y)<=dist(b,x,y)?a:b),dist=(p,x,y)=>(p[0]-x)**2+1.65*(p[1]-y)**2;
places.forEach(([n,x,y],i)=>$('city').add(new Option(n,i)));$('city').add(new Option('Haritadan seçilen nokta','map'));$('city').lastChild.disabled=true;
let mode=0,sel=near(91.6,33.5);
$('city').value=places.findIndex(p=>p[0]==='Kırşehir');
const zipped=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));const nums=new Float32Array(await new Response(new Blob([zipped]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
const L=data.length,days=[31,28,31,30,31,30,31,31,30,31,30,31],months='Ocak Şubat Mart Nisan Mayıs Haziran Temmuz Ağustos Eylül Ekim Kasım Aralık'.split(' ');
const eventsRaw=events.map(atobSafe);function atobSafe(x){return atob(x)}
const hot=['#faf8ef','#fee8b9','#fdcf88','#f9a05d','#e86540','#c33529','#922036','#581535'],blue=['#faf8ef','#deebf7','#c6dbef','#9ecae1','#6baed6','#4292c6','#2171b5','#084594'];
const titles=['Günlük minimum kaç gün 20 °C’yi aştı?','Sıcaklık kaç gün 30 °C’ye ulaştı?','Sıcaklık kaç gün 35 °C’ye ulaştı?','Kaç gün sıcaklık sıfırın altına indi?','Saatlik ölçekte hesaplanan dönem ortalaması kaç dereceydi?','Günlük en yüksek ve en düşük sıcaklıklar arasındaki ortalama fark neydi?','Gündüz 35 °C’ye ulaştıktan sonra gece boyunca sıcaklık kaç kez 20 °C’nin üzerinde kaldı?'];
const ids=new Map(data.map((p,i)=>[p,i]));
let colors,cuts,metric,yr,mon,unit,dec,range,shown,slot;
const fullDays=[31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31],currentDays=[31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const fmt=x=>x.toLocaleString('tr-TR',{maximumFractionDigits:dec,minimumFractionDigits:dec});
function partial(){return mon!==-1&&mon!==13}
function countDays(m,y=0){return m===latest-1&&partial()?Math.min(14,(y?currentDays:fullDays)[m]):(y?currentDays:fullDays)[m]}
function value(i,y,m){return nums[((((!y&&m===latest-1&&partial())?24:y*12+m)*2+mode)*7+metric)*L+i]}
function aggregate(i,y){let n=0,d=0;for(let m of range){n+=value(i,y,m);d+=countDays(m,y)}return dec?n/d:n}
function setup(){
 metric=+$('metric').value;yr=+$('year').value;mon=+$('month').value;
 dec=+(metric===4||metric===5);unit=dec?'°C':metric===0?'gece':metric===6?'olay':'gün';
 range=mon===13?[latest-1]:mon>0?[mon-1]:Array.from({length:mon===-1?12:latest},(_,i)=>i);
 shown=data.map((p,i)=>yr===2?aggregate(i,1)-aggregate(i,0):aggregate(i,yr));
 let lim=dec?[.5,1,2]:[2,5,10];
 colors=yr===2?['#234e84','#528eca','#b0d4ed','#f8f6ec','#f5bf91','#e47644','#a02724']:metric===3?blue:hot;
 cuts=yr===2?[-Infinity,...lim.slice().reverse().map(x=>-x),...lim]:metric===4?[-Infinity,0,5,10,15,20,25,30]:metric===5?[-Infinity,4,6,8,10,12,14,16]:mon>0?[0,1,3,5,10,15,20,25]:[0,1,5,10,20,40,60,90];
 const label=(x,i)=>!i?'&lt;'+fmt(cuts[1]):'≥'+fmt(x);
 $('scale').style.gridTemplateColumns='repeat('+colors.length+',1fr)';
 $('scale').innerHTML=colors.map((c,i)=>'<span><b style="background:'+c+'"></b>'+label(cuts[i],i)+'</span>').join('');
 $('question').textContent=titles[metric];
 $('coverage').textContent='2025 tam yıl ve 1 Ocak–14 Aralık 2026 verileri mevcut. İki yıl karşılaştırılırken aynı aylar kullanılır. 2026 verileri yayımlandıkça dönem genişler.';
}
function options(){
 let v=+$('month').value||0;
 $('month').replaceChildren(new Option('1 Oca – 14 Ara',0));
 if(+$('year').value===0)$('month').add(new Option('Tam yıl',-1));
 months.slice(0,+$('year').value===0?12:latest).forEach((m,i)=>$('month').add(new Option(i===latest-1?'1–14 Aralık':m,i+1)));
 if(+$('year').value===0)$('month').add(new Option('Tam Aralık',13));
 $('month').value=String(+$('year').value!==0&&(v<0||v>latest)?0:v);
}
function csv(a,rows,f){if(a.href.startsWith('blob:'))URL.revokeObjectURL(a.href);a.href=URL.createObjectURL(new Blob([rows.join('\n')],{type:'text/csv'}));a.download=f+'.csv'}
function display(){
 let i=ids.get(sel),both=mon!==-1&&mon!==13&&mon<=latest;
 $('period').textContent=$('month').selectedOptions[0].text+' · '+(mode?'UTC':'UTC+3');
 let orig=metric,d0=dec;
 $('comparebody').innerHTML=['Tropikal gece','Tmax ≥30 °C','Tmax ≥35 °C','Don günü','Ortalama (°C)','Günlük fark (°C)','Sıcak gün ve gece'].map((label,j)=>{
 metric=j;dec=+(j===4||j===5);
 let p=aggregate(i,0),q=both?aggregate(i,1):null;
 return '<tr data-sel="'+(j===orig)+'"><td><button>'+label+'</button></td><td>'+fmt(p)+'</td><td>'+(both?fmt(q):'—')+'</td><td>'+(both?fmt(q-p):'—')+'</td></tr>'}).join('');
 metric=orig;dec=d0;
 Array.from($('comparebody').querySelectorAll('button')).forEach((b,j)=>b.onclick=()=>{$('metric').value=String(j);refresh();$('metric').scrollIntoView({block:'center'})});
 $('count').textContent=fmt(shown[i]);$('unit').textContent=unit;
 $('trval').textContent=both?fmt(aggregate(i,1))+' '+unit:'—';
 $('utval').textContent=fmt(aggregate(i,0))+' '+unit;
 $('note').textContent=both?'2026 − 2025 farkı '+fmt(aggregate(i,1)-aggregate(i,0))+' '+unit:'2026 için bu dönem henüz tamamlanmadı.';
 $('place').textContent=places[$('city').value]?.[0]||'Seçili hücre';
 $('notice').textContent=unit+' · '+(mode?'UTC':'UTC+3')+' · '+(yr===2?'Fark':2025+yr);
 $('chartlabel').innerHTML='<span style="color:#536e83">■ 2025</span> &nbsp; <span style="color:#ae351d">■ 2026</span> &nbsp; Aylık '+unit;
 const a=months.map((m,j)=>[value(i,0,j),j<latest&&(both||j!==latest-1)?value(i,1,j):null].map((x,y)=>x===null?null:x/(dec?countDays(j,y):1)));
 let low=Math.min(0,...a.flat()),high=Math.max(1,...a.flat()),k=90/(high-low);
 $('bars').innerHTML=a.map((pair,j)=>{let l=months[j]+' · 2025 '+fmt(pair[0])+(pair[1]===null?'':' · 2026 '+fmt(pair[1]));return '<button class="bar '+(mon===j+1?'active':'')+'" title="'+l+'" aria-label="'+l+'">'+pair.map(x=>x===null?'':'<i style="bottom:'+(21+(Math.min(0,x)-low)*k)+'px;height:'+Math.max(1,Math.abs(x)*k)+'px"></i>').join('')+'<em>'+months[j].slice(0,3)+'</em></button>'}).join('');
 Array.from($('bars').children).forEach((el,j)=>el.onclick=()=>{if(j>=latest){$('year').value='0';options()}if(+$('year').value===0)$('month').add(new Option('Tam Aralık',13));
 $('month').value=String(!both&&j===latest-1?13:j+1);refresh()});
 let rows=['lat,lon,morning,clock'],badges=[],longest=0,streak=0;
 const y=yr===0?0:1;
 for(let j of range){let s=eventsRaw[(y*12+j)*2+mode];for(let d=0;d<countDays(j,y);d++){
 if(s.charCodeAt(i*4+(d>>3))&(1<<(d%8))){streak++;longest=Math.max(streak,longest);badges.push('<span>'+(d+1)+' '+months[j]+'</span>');rows.push([(sel[1]*-0.1+42.5).toFixed(1),(25+sel[0]/10).toFixed(1),(2025+y)+'-'+String(j+1).padStart(2,'0')+'-'+String(d+1).padStart(2,'0'),mode?'UTC':'UTC+3'].join(','))}else streak=0}}
 $('dates').innerHTML=badges.join('');
 $('caltext').textContent=(2025+y)+' · '+(mode?'UTC':'UTC+3')+' · '+badges.length+' olay. En uzun kesintisiz dizi '+longest+' gün. Tarihler gecenin bittiği sabahı gösterir.';
 csv($('eventlink'),rows,'geceler-'+(2025+y));
}
function refresh(){setup();draw()}
options();
$('year').onchange=()=>{options();refresh()};
$('metric').onchange=$('month').onchange=refresh;
$('download').onclick=()=>{let code=['Tmin_gt20','Tmax_ge30','Tmax_ge35','Tmin_lt0','Tmean_C','DTR_C','paired'][metric];csv($('download'),['lat,lon,'+code,...data.map((p,i)=>[(42.5-p[1]/10).toFixed(1),(25+p[0]/10).toFixed(1),shown[i].toFixed(dec?3:0)].join(','))],'IA_'+code+'_'+['2025','2026','2026-2025'][yr]+'_'+(range[0]+1)+'-'+(range.at(-1)+1)+'_'+(mode?'UTC':'UTC3')+(partial()?'_to1412':''))};


const index=new Map(data.map(p=>[p[1]*201+p[0],p]));
const cart=atlas({
find:(x,y)=>index.get(Math.round((42.5-y)*10)*201+Math.round((x-25)*10)),
title:p=>fmt(shown[ids.get(p)])+' '+unit+' · '+(42.5-p[1]/10).toFixed(1)+'°K '+(25+p[0]/10).toFixed(1)+'°D',
pick:p=>{$('city').value='map';sel=p;draw()}
});
function draw(){
 let x=25+sel[0]/10,y=42.5-sel[1]/10;
 const rows=data.map(([u,v],i)=>[24.95+u/10,42.45-v/10,25.05+u/10,42.55-v/10,colors[Math.max(0,cuts.filter(a=>shown[i]>=a).length-1)]]);
 cart.show(rows,null,[x,y]);
$('coords').textContent=(42.5-sel[1]/10).toFixed(1).replace('.',',')+'° K  ·  '+(25+sel[0]/10).toFixed(1).replace('.',',')+'° D';
display();
$('tip').hidden=true;
['local','utc'].forEach((n,i)=>$(n).setAttribute('aria-pressed',i===mode))}
$('local').onclick=()=>{mode=0;refresh()};$('utc').onclick=()=>{mode=1;refresh()};
$('city').onchange=e=>{let [,x,y]=places[+e.target.value];sel=near((x-25)*10,(42.5-y)*10);draw();cart.focus(x,y)};

refresh();
document.querySelector('a[href="#method"]').onclick=()=>document.querySelector('details').open=true;
})().catch(e=>{document.getElementById("question").textContent="Veri açılamadı. Güncel bir tarayıcıda tekrar deneyin.";console.error(e)})
