import fs from 'node:fs';
import {collect} from './providers.mjs';
import {merge,phase} from '../market.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const data=read('data/data.json'), path='data/quotes.json';
const symbols=data.tickers.map(t=>t.t);
const old=fs.existsSync(path)?read(path):{};
const book=merge({},old,symbols);
if(!data.demo && (!data.sessions || phase(Date.now(),data.sessions)!=='Tancat')) {
  await collect(symbols,process.env,book);
  if(!symbols.some(t=>book[t]?.time> (old[t]?.time||0))) console.warn('::warning::Cap cotització més recent');
}
fs.writeFileSync(path,JSON.stringify({...old,...book}));
