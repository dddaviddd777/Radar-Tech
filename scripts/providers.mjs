import {merge,ny} from '../market.mjs';
async function json(url,headers={}) {
  const r=await fetch(url,{headers:{Accept:'application/json','User-Agent':'Mozilla/5.0 RadarTech/1.0',...headers},
    signal:AbortSignal.timeout(6500)});
  if(!r.ok) throw Error(String(r.status));
  return r.json();
}
export async function yahoo(t) {
  const x=await json('https://query1.finance.yahoo.com/v8/finance/chart/'+t+'?range=1d&interval=1m&includePrePost=true');
  const r=x.chart.result[0],m=r.meta;
  if(m.currency!=='USD' || m.symbol!==t) throw Error('Símbol o moneda');
  const c=r.indicators.quote[0].close;
  const i=c.findLastIndex(v=>Number.isFinite(v)&&v>0);
  const extended=i>=0 && r.timestamp[i]>m.regularMarketTime;
  const time=1000*(extended?r.timestamp[i]:m.regularMarketTime);
  const same=ny(time).day===ny(m.regularMarketTime*1000).day;
  return {source:'Yahoo',time,price:extended?c[i]:m.regularMarketPrice,
    prev:same?m.chartPreviousClose:m.regularMarketPrice,
    high:same?m.regularMarketDayHigh:null,low:same?m.regularMarketDayLow:null};
}
export function nasdaqTime(s) {
  const clean=s.replace(/as of|ET|EST|EDT/gi,'').trim();
  const wall=Date.parse(clean+' UTC');
  if(!Number.isFinite(wall) || !/\d{4}/.test(clean)) return NaN;
  for(const hours of [4,5]){
    const ms=wall+hours*3600000;
    if(ny(ms).minute===new Date(wall).getUTCHours()*60+new Date(wall).getUTCMinutes()) return ms;
  }
  return NaN;
}
export async function nasdaq(t) {
  const {data}=await json('https://api.nasdaq.com/api/quote/'+t+'/info?assetclass=stocks');
  if(data.symbol!==t) throw Error('Símbol');
  const x=data.primaryData;
  return {source:'Nasdaq',time:nasdaqTime(x.lastTradeTimestamp),
    price:Number(x.lastSalePrice.replace(/[$,]/g,''))};
}
export async function collect(symbols,env,book={}) {
  if(env.APCA_API_KEY_ID && env.APCA_API_SECRET_KEY) {
    try {
      const {trades}=await json('https://data.alpaca.markets/v2/stocks/trades/latest?feed=iex&symbols='+symbols.join(','),
        {'APCA-API-KEY-ID':env.APCA_API_KEY_ID,'APCA-API-SECRET-KEY':env.APCA_API_SECRET_KEY});
      for(const [t,x] of Object.entries(trades)) merge(book,{[t]:{time:Date.parse(x.t),price:x.p,source:'Alpaca IEX'}},symbols);
    } catch { console.warn('IEX no disponible'); }
  }
  for(const provider of [yahoo,nasdaq]) {
    const pending=symbols.filter(t=>!(book[t]?.time>Date.now()-60000));
    for(let i=0;i<pending.length;i+=5) await Promise.all(pending.slice(i,i+5).map(async t=>{
      try { merge(book,{[t]:await provider(t)},[t]); }
      catch { console.warn(provider.name,t,'sense dades'); }
    }));
  }
  return book;
}
