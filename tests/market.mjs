import assert from 'node:assert/strict';
import {project,phase,merge} from '../market.mjs';
import {nasdaqTime,collect} from '../scripts/providers.mjs';
const ms=Date.parse, now=ms('2026-12-18T18:43:13Z');
const sessions=Object.fromEntries(['16','17','18','21'].map(d=>['2026-12-'+d,ms('2026-12-'+d+'T21:00Z')]));
const data={sessions,thresholds:{offer:65,watch:40},weights:{wma:30,dd:30,rsi:20,pe:20},
 params:{wmaFar:60,ddFull:35,rsiHigh:70,rsiLow:30,peDear:20,peCheap:30}};
const base={date:'2026-12-16',price:123.28,wma200:125.95,high52:238.86,rsi:33,
 daily:{c:Array.from({length:50},(_,i)=>140-i/3)}};
const q={time:now,price:139.02,source:'Yahoo',prev:137.77};
const view=project(base,q,data,now);
assert.equal(view.price,139.02);
assert.equal(view.stale,true);
assert.equal(view.distWma.toFixed(2),'10.38');
assert.equal(view.chgPct.toFixed(2),'0.91');
const latest={...base,date:'2026-12-17',price:137.77};
const good=project(latest,q,data,now);
assert.equal(good.stale,false);
assert.ok(good.score>=0 && good.score<=100);
assert.equal(project(latest,q,data,now+600000).quality,'Amb retard');
for (const minutes of [4,5,15,29,30]) {
  const delayed=project(latest,q,data,now+minutes*60000);
  assert.equal(delayed.stale,false);
  assert.equal(delayed.quality,'Amb retard');
  assert.equal(delayed.score,good.score);
  assert.equal(delayed.ageMinutes,minutes);
}
assert.equal(project(latest,q,data,now+1801000).stale,true);
assert.equal(project(latest,null,data,now).stale,true);
assert.equal(phase(ms('2026-12-18T11:00Z'),sessions),'Premercat');
assert.equal(phase(ms('2026-12-18T22:00Z'),sessions),'Postmercat');
assert.equal(phase(ms('2026-12-19T15:00Z'),sessions),'Tancat');
assert.equal(phase(ms('2026-12-24T18:15Z'),{'2026-12-24':ms('2026-12-24T18:00Z')}),'Postmercat');
assert.equal(project({...latest,date:'2026-12-18'},q,data,ms('2026-12-19T15:00Z')).quality,'Tancament');
const book=merge({},{NVDA:q},['NVDA'],now);
for(const v of [{time:now-1},{price:-1},{time:now+60000},{price:null},{source:'unknown'}])
 merge(book,{NVDA:{...q,price:2,...v}},['NVDA'],now);
assert.equal(book.NVDA.price,139.02);
assert.equal(nasdaqTime('Dec 18, 2026 1:43:13 PM ET'),now);
assert.equal(nasdaqTime('Jul 1, 2026 1:43:13 PM ET'),ms('2026-07-01T17:43:13Z'));
const original=globalThis.fetch;
globalThis.fetch=async()=>{throw Error('offline')};
assert.equal((await collect(['NVDA'],{},book)).NVDA.price,139.02);
globalThis.fetch=original;
const late=project(latest,q,data,ms('2026-12-18T21:56Z'));
assert.equal(late.stale,true);
for(const k of ['price','score','rsi','status']) assert.equal(late[k],good[k]);
assert.equal(project(latest,q,data,ms('2026-12-19T15:00Z')).price,q.price);
console.log('Radar Tech OK');
