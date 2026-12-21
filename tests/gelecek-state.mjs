import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
class Element{
 constructor(tag='div',text='',value=''){this.tagName=tag;this.children=[];this.textContent=text;this.value=value;this.style={};this._index=0;this.classList={add:()=>{}};this.attrs={}}
 append(...items){this.children.push(...items)}
 add(item){this.append(item)}
 replaceChildren(...items){this.children=items;this.textContent=''}
 setAttribute(k,v){this.attrs[k]=v}
 querySelector(tag){return this.children.find(e=>e.tagName===tag)}
 get options(){return this.children.flatMap(e=>e.tagName==='optgroup'?e.children:[e])}
 get lastChild(){return this.children.at(-1)}
 get selectedOptions(){return [this.options.find(p=>p.value===this.value)||this.options[this._index]]}
 get selectedIndex(){return this._index}
 set selectedIndex(i){this._index=i;this.value=this.options[i].value}
 get valueAsNumber(){return Number(this.value)}
}
const opt=(label,value=label)=>new Element('option',label,String(value));
const $=Object.fromEntries(['model','native-models','city','time','ssp','coord-lat','coord-lon','coords-form','legend-title','scale','value','now','notice','bounds','hint','trend','seq','scenarios','compare-period','models','model-note','download'].map(k=>[k,new Element()]));
$.model.append(opt('5 model · Medyan','median'),opt('5 model · Model açıklığı','spread'),Object.assign($['native-models'],{tagName:'optgroup'}));$.model.value='median';
$.time.append(...['2021–2040','2041–2060','2061–2080','2081–2100'].map(x=>opt(x)));$.time.selectedIndex=1;
$.ssp.append(...['SSP1-2.6','SSP2-4.5','SSP3-7.0','SSP5-8.5'].map(x=>opt(x)));$.ssp.selectedIndex=1;
$.download.href='CMIP6-grid.csv';
let config,paint,blob,revoked=0;
const context=vm.createContext({by:id=>$[id],cities:[['Kırşehir',34.16,39.15],['İstanbul',28.978,41.01]],Option:opt,document:{createElement:tag=>new Element(tag),querySelector:()=>({})},atlas:cfg=>{config=cfg;return {show:(rows,selected,point)=>paint={rows,selected,point},focus:()=>{},inside:(x,y)=>x>25.6&&y>35.8}},URL:{createObjectURL:b=>{blob=b;return 'blob:fake'},revokeObjectURL:()=>revoked++},Blob,console});
// Option() must be constructible in JS.
context.Option=function(label,value){return opt(label,value)};
vm.runInContext(fs.readFileSync('guncel/grids.js','utf8')+'\nthis.g=grids;this.c=coarse;',context);
vm.runInContext(fs.readFileSync('guncel/gelecek.js','utf8'),context);
const {g,c}=context;
const fmt=v=>v.toLocaleString('tr-TR',{minimumFractionDigits:2,maximumFractionDigits:2});
assert.equal($.model.options.length,7);
let count=0;
for(const layer of Object.keys(g)){
 $.model.value=layer;$.model.onchange();
 const fixed=$.scale.children.map(e=>e.children[1]).join('|');
 for(let s=0;s<4;s++)for(let j=0;j<4;j++){
  $.ssp.selectedIndex=s;$.time.selectedIndex=j;$.time.onchange();
  const r=g[layer].find(([w,s,e,n])=>34.16>=w&&34.16<e&&39.15>=s&&39.15<n),idx=4+4*s+j,v=r[idx];
  assert.equal($.value.textContent,(layer==='spread'?'':v>0?'+':'')+fmt(v)+' °C');
  assert.equal($.scale.children.map(e=>e.children[1]).join('|'),fixed);
  assert.equal(paint.rows.length,g[layer].length);
  assert.strictEqual(paint.selected[5],r);
  assert.equal($.models.children.length,5);
  assert.equal($.scenarios.children.length,4);
  assert.equal($.seq.children.length,4);
  const lines=(await blob.text()).trim().split('\n');assert.equal(lines.length,g[layer].length+1);
  assert(lines.every((line,i)=>i===0||line.startsWith(layer+',')));
  assert(lines.every((line,i)=>i===0||line.endsWith(',1995,2014')));
  count++;
 }
}
$.model.value='median';$.model.onchange();$.scenarios.children[0].onclick();assert.equal($.ssp.selectedIndex,0);$.seq.children[3].onclick();assert.equal($.time.selectedIndex,3);
config.pick(null,28.978,41.01);assert.equal($.city.value,'map');assert.equal($['coord-lon'].value,'28.978');assert.equal($['coord-lat'].value,'41.01');
$['coord-lon'].value='25.1';$['coord-lat'].value='35.1';$['coords-form'].onsubmit({preventDefault(){}});assert($.notice.textContent.includes('Geçerli'));
$['coord-lon'].value='34.16';$['coord-lat'].value='39.15';$['coords-form'].onsubmit({preventDefault(){}});assert(paint.selected);
g['ACCESS-CM2']=g['ACCESS-CM2'].filter(([w,s,e,n])=>!(34.16>=w&&34.16<e&&39.15>=s&&39.15<n));
$.model.value='ACCESS-CM2';$.model.onchange();
assert.equal($.value.textContent,'Veri yok');assert.equal($.seq.textContent,'Seçili hücre yok.');assert.equal(paint.selected,undefined);assert.equal(paint.rows.length,g['ACCESS-CM2'].length);assert($.download.download.startsWith('ACCESS-CM2_'));
const lines=(await blob.text()).split('\n');assert(lines[1].startsWith('ACCESS-CM2,'));assert(revoked>0);
console.log('PASS',count,'real combinations; legend/row state/export; period/SSP control; coordinate click+invalid input; synthetic missing-cell regression; no stale map or CSV');
