import test from 'node:test';
import assert from 'node:assert/strict';
import { cellAt,createDailyClient } from './daily-client.mjs';
import { readDaily,validateDates,summarize,makeCsv,VARIABLES,ENDPOINT } from './daily.mjs';
const cell=cellAt(39.1,34.2);
const client={
  async manifest(y){return {first:y+'-01-01',through:y+'-12-31'}},
  async readYear({year,variable,from,to}){
    const start=Date.parse(from>year+'-01-01'?from:year+'-01-01');
    const end=Date.parse(to<year+'-12-31'?to:year+'-12-31');
    const dates=[],values=[];
    for(let d=start;d<=end;d+=86400000){
      dates.push(new Date(d).toISOString().slice(0,10));values.push(variable==='pr_utc3'?0:10.25)
    }
    return {dates,values}
  }
};
test('date validation and grid index',()=>{
 assert.deepEqual(cell,{lat:39.1,lon:34.2,iy:34,ix:92});
 for(const [a,b] of [['2023-01-01','2024-01-01'],['2025-01-01','2024-01-01'],['2025-02-29','2025-03-01']]) assert.throws(()=>validateDates(a,b));
});
test('cross year / leap day / CSV',async()=>{
 const r=await readDaily(client,cell,'2024-02-28','2025-01-02');
 assert.equal(r.dates.length,310);assert.equal(r.dates[1],'2024-02-29');assert.equal(r.dates.at(-1),'2025-01-02');
 assert.deepEqual(summarize(r).pr_utc3,{count:310,value:0});
 assert.match(makeCsv(r),/2024-02-29,39\.1,34\.2,UTC\+03:00,10\.25,10\.25,10\.25,0\.00/);
});
test('missing values distinct from zero',async()=>{
 const r=await readDaily(client,cell,'2025-01-01','2025-01-02');
 r.values.pr_utc3[0]=null;r.values.tmin_utc3=[null,null];
 assert.deepEqual(summarize(r).pr_utc3,{count:1,value:0});
 assert.deepEqual(summarize(r).tmin_utc3,{count:0,value:null});
 assert.match(makeCsv(r),/2025-01-01,39\.1,34\.2,UTC\+03:00,,10\.25,10\.25,\r\n/);
});
test('bad dates and data rejected; abort respected',async()=>{
 const ac=new AbortController();ac.abort();
 await assert.rejects(readDaily(client,cell,'2024-01-01','2024-01-02',ac.signal),{name:'AbortError'});
 await assert.rejects(readDaily({...client,async readYear(){return {dates:[],values:[]}}},cell,'2024-01-01','2024-01-02'),/kapsamı uyuşmuyor/);
 await assert.rejects(readDaily({...client,async manifest(){return {first:'2024-01-01',through:'2024-01-01'}}},cell,'2024-01-01','2024-01-02'),/hazır değil/);
});
test('live Worker, Kırşehir 1 July 2025 and sea sentinel', {skip:process.env.IA_LIVE!=='1'}, async()=>{
 const c=createDailyClient(ENDPOINT);
 const r=await readDaily(c,cell,'2025-07-01','2025-07-01',AbortSignal.timeout(60000));
 assert.deepEqual(VARIABLES.map(v=>Number(r.values[v][0].toFixed(2))),[13.22,21.17,27.30,0]);
 const sea=await readDaily(c,{iy:0,ix:25,lat:42.5,lon:27.5},'2025-07-01','2025-07-01',AbortSignal.timeout(60000));
 assert(VARIABLES.every(v=>sea.values[v][0]===null));
});
