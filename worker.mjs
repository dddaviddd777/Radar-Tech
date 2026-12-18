import {collect} from './scripts/providers.mjs';
const symbols='NVDA GOOGL MSFT AAPL AMZN META AVGO TSM ASML AMD TSLA MU QCOM INTC ADBE'.split(' ');
export default {
  async fetch(request,env,ctx){
    if(request.method!=='GET'||new URL(request.url).pathname!=='/quotes') return new Response(null,{status:404});
    const key=new Request(new URL('/quotes',request.url));
    const cache=caches.default;
    const hit=await cache.match(key);
    if(hit) return hit;
    const result=await collect(symbols,env);
    const r=Response.json(result,{headers:{'Access-Control-Allow-Origin':'https://dddaviddd777.github.io','Cache-Control':'public, max-age=45'}});
    ctx.waitUntil(cache.put(key,r.clone()));
    return r;
  }
};
