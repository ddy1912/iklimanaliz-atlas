const by=id=>document.getElementById(id);
const cities=[['İstanbul',28.978,41.01],['Ankara',32.85,39.93],['İzmir',27.14,38.42],['Diyarbakır',40.22,37.91],['Samsun',36.33,41.28],['Antalya',30.7,36.9],['Erzurum',41.27,39.9],['Van',43.38,38.49],['Adana',35.32,37],['Trabzon',39.72,41],['Kırşehir',34.16,39.15],['Bursa',29.06,40.19],['Şanlıurfa',38.8,37.16],['Muğla',28.36,37.22],['Mersin',34.63,36.82],['Konya',32.49,37.87],['Sivas',37.02,39.75],['Kayseri',35.49,38.72],['Edirne',26.56,41.68],['Eskişehir',30.52,39.77],['Malatya',38.31,38.35],['Kars',43.1,40.6],['Gaziantep',37.38,37.06],['Çanakkale',26.41,40.15]];
function atlas(config){
 const map=L.map('map',{zoomSnap:.1,zoomDelta:.7,wheelPxPerZoomLevel:110,zoomAnimation:false,attributionControl:false,maxZoom:10,maxBounds:[[28,16],[47,51]],maxBoundsViscosity:1,scrollWheelZoom:false});
 const extent=L.latLngBounds([[35.7,25.5],[42.35,45.15]]);
 function home(){map.setMinZoom(2);map.fitBounds(extent,{padding:[10,12]});map.setMinZoom(map.getZoom())}
 const surukle=()=>{if(matchMedia('(pointer: coarse)').matches)map.dragging[map.getZoom()>map.getMinZoom()+.05?'enable':'disable']()};map.on('zoomend resize',surukle); // dokunmatikte ilk görünümde sayfa kayar
 home();surukle();by('reset').onclick=()=>{home();surukle()};
 L.control.scale({imperial:false,maxWidth:85}).addTo(map);
 const cv=L.DomUtil.create('canvas','climate',map.getPane('overlayPane')),ctx=cv.getContext('2d'),img=new Image(),water='#c4deea';
 const toX=x=>(x+180)/360*65536,toY=y=>(1-Math.asinh(Math.tan(y*Math.PI/180))/Math.PI)*32768;
 const paths={};
 for(let k of ['land','lakes','tr','provinces']){
  let path=paths[k]=new Path2D();
  for(const ring of geo[k]){ring.forEach(([x,y],i)=>path[i?'lineTo':'moveTo'](toX(x),toY(y)));path.closePath()}
 }
 let current,frame;
 const inside=(x,y)=>{ctx.save();ctx.resetTransform();let ok=ctx.isPointInPath(paths.tr,toX(x),toY(y))&&!ctx.isPointInPath(paths.lakes,toX(x),toY(y));ctx.restore();return ok}
 function render(){
  if(!current)return;
  const {x:w,y:h}=map.getSize(),q=Math.min(2,devicePixelRatio||1),factor=2**(map.getZoom()-8),origin=map.getPixelBounds().min;
  L.DomUtil.setPosition(cv,map.containerPointToLayerPoint([0,0]));
  cv.width=w*q;cv.height=h*q;cv.style.width=w+'px';cv.style.height=h+'px';
  ctx.scale(q,q);ctx.fillStyle=water;ctx.fillRect(0,0,w,h);ctx.save();
  ctx.translate(-origin.x,-origin.y);ctx.scale(factor,factor);ctx.lineJoin='round';
  function line(path,color,width){ctx.strokeStyle=color;ctx.lineWidth=width/factor;ctx.stroke(path)}
  function fill(path,color){ctx.fillStyle=color;ctx.fill(path)}
  function shade(amount){
   if(!by('terrain').checked||!img.naturalWidth)return;
   ctx.save();ctx.globalCompositeOperation='multiply';ctx.globalAlpha=amount;ctx.drawImage(img,70*512,45*512,12*512,9*512);ctx.restore()
  }
  ctx.save();fill(paths.land,'#f3f3ec');ctx.clip(paths.land);shade(.52);ctx.restore();
  line(paths.land,'#9faeae',.65);
  fill(paths.tr,'#edeee9');ctx.save();ctx.clip(paths.tr);
  const pro=config.future;
  ctx.globalAlpha=+by('opacity').value/100;
  let selected;
  for(const r of current.rows){
   const x=toX(r[0]),y=toY(r[3]),a=toX(r[2])-x,b=toY(r[1])-y;
   if(x*factor>origin.x+w||(x+a)*factor<origin.x||y*factor>origin.y+h||(y+b)*factor<origin.y)continue;
   ctx.fillStyle=r[4];ctx.fillRect(x,y,a+.45/factor,b+.45/factor);
   if(pro||map.getZoom()>8.6){ctx.strokeStyle=pro?'#4f251d55':'#19292740';ctx.lineWidth=.65/factor;ctx.strokeRect(x,y,a,b)}
   if(r===current.selected)selected=[x,y,a,b];
  }
  ctx.globalAlpha=1;shade(.66);
  if(by('admin').checked){line(paths.provinces,'#fff9',1.4);line(paths.provinces,'#344552af',.58)}
  if(selected&&pro){ctx.lineWidth=4/factor;ctx.strokeStyle='#fff';ctx.strokeRect(...selected);ctx.lineWidth=2/factor;ctx.strokeStyle='#162e40';ctx.strokeRect(...selected)}
  ctx.restore();line(paths.tr,'#fff',2.7);line(paths.tr,'#253e49',1.24);
  fill(paths.lakes,water);line(paths.lakes,'#7596a6',.5);
  ctx.restore();
  const px=x=>toX(x)*factor-origin.x,py=y=>toY(y)*factor-origin.y;
  ctx.textAlign='center';ctx.font='italic 14px Georgia';ctx.fillStyle='#497384';
  for(let [n,x,y] of [['K a r a d e n i z',34.2,42.42],['A k d e n i z',32,35.9],['Ege',25.6,38],['Marmara',28.3,40.67]]){
   if(w>650||y>41)ctx.fillText(n,px(x),py(y))}
  if(by('names').checked){
   let boxes=[];ctx.font='bold '+(w<600?10:12)+'px Arial';ctx.lineJoin='round';
   for(let [n,x,y] of cities){
    let a=px(x),b=py(y),d=ctx.measureText(n).width/2+5;
    if(a<d||a>w-d||b<19||b>h-5||boxes.some(([c,e,f])=>Math.abs(a-c)<d+f&&Math.abs(b-e)<23))continue;
    boxes.push([a,b,d]);ctx.fillStyle='#1a3240';ctx.strokeStyle='#fffffff0';ctx.lineWidth=3;ctx.strokeText(n,a,b-6);ctx.fillText(n,a,b-6);
    ctx.beginPath();ctx.arc(a,b,2.2,0,Math.PI*2);ctx.lineWidth=1.4;ctx.stroke();ctx.fill()
   }
  }
  const [mx,my]=current.point;
  ctx.beginPath();ctx.arc(px(mx),py(my),5,0,Math.PI*2);ctx.lineWidth=2.5;ctx.strokeStyle='white';ctx.fillStyle='#0e2737';ctx.fill();ctx.stroke()
 }
 function paint(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render)}
 img.onload=paint;img.src='relief.webp';
 map.on('move zoom resize',paint);
 for(let i of ['names','terrain','admin','opacity'])by(i).oninput=paint;
 const tip=by('tip');
 map.on('mousemove click',e=>{
  let {lng:x,lat:y}=e.latlng,r=inside(x,y)&&config.find(x,y);
  tip.hidden=true;
  if(e.type==='click'){if(r)config.pick(r,x,y);else by('notice').textContent='Bu konumda veri yok. Türkiye içinde bir kara hücresi seçin.';return}
  if(!r)return;
  tip.textContent=config.title(r,x,y);tip.hidden=false;
  tip.style.left=Math.max(0,Math.min(e.containerPoint.x+12,map.getSize().x-tip.offsetWidth))+'px';
  tip.style.top=Math.max(0,e.containerPoint.y-42)+'px';
 });
 map.on('mouseout movestart',()=>tip.hidden=true);
 return {show:(rows,selected,point)=>{current={rows,selected,point};paint()},focus:(x,y)=>{if(!map.getBounds().pad(-.08).contains([y,x]))map.panTo([y,x])},inside};
}
