const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone:'America/New_York', year:'numeric', month:'2-digit', day:'2-digit',
  hour:'2-digit', minute:'2-digit', hourCycle:'h23'
});
export function ny(ms) {
  const [day,hm] = clock.format(ms).split(' ');
  return {day, minute:Number(hm.slice(0,2))*60 + Number(hm.slice(3))};
}
export function phase(ms, sessions) {
  const {day,minute} = ny(ms);
  const end = sessions?.[day];
  if (!end || minute < 240 || ms >= end+14400000) return 'Tancat';
  return minute < 570 ? 'Premercat' : ms < end ? 'Sessió' : 'Postmercat';
}
export function merge(book, incoming, symbols, now=Date.now()) {
  for (const t of symbols) {
    const q = incoming?.[t];
    if (!q || !['Yahoo','Nasdaq','Alpaca IEX'].includes(q.source) ||
        !Number.isFinite(q.price) || q.price<=0 || !Number.isSafeInteger(q.time) ||
        q.time>now+30000 || q.time <= (book[t]?.time||0)) continue;
    book[t]={time:q.time,price:q.price,source:q.source};
    for (const k of ['prev','low','high']) if(Number.isFinite(q[k]) && q[k]>0) book[t][k]=q[k];
  }
  return book;
}
export function project(base,q,data,now=Date.now()) {
  const t={...base,close:base.price};
  const sessions=data.sessions||{};
  const today=ny(now).day;
  const dates=Object.keys(sessions).sort();
  const expected=dates.filter(d=>sessions[d]+1200000<=now).at(-1);
  const active=phase(now,sessions);
  const valid=dates.at(-1)>=today && expected===base.date && !base.stale;
  const trade=q && phase(q.time,sessions);
  const use=q && trade!=='Tancat' && q.time>(sessions[base.date]||Date.parse(base.date+'T21:00Z')) &&
    (active!=='Tancat' || ny(q.time).day>base.date);
  const age=use ? (now-q.time)/60000 : Infinity;
  const same=use && ny(q.time).day===today && trade===active;
  const fresh=same && age<=(active==='Sessió'?3:7);
  t.market=dates.at(-1)>=today?' '+active:'Calendari pendent';
  t.quality=active==='Tancat' && valid && !use ? 'Tancament' :
    fresh ? 'Recent' : same && age<=30 ? 'Amb retard' : 'Desactualitzada';
  t.stale=!valid || t.quality==='Desactualitzada';
  t.ageMinutes=use ? Math.max(0,Math.floor(age)) : null;
  t.historyLate=!valid;
  t.prev=base.daily.c.at(-2);
  if (!use) return t;
  t.quote=q;
  t.trade=trade;
  t.price=q.price;
  t.prev=trade==='Postmercat' && ny(q.time).day===base.date ? base.price :
    q.prev || (valid && base.date<ny(q.time).day ? base.price : null);
  t.chgPct=t.prev ? 100*(t.price/t.prev-1) : null;
  t.distWma=base.wma200 ? 100*(t.price/base.wma200-1) : null;
  t.high52=Math.max(base.high52,t.price);
  t.drawdown=100*(1-t.price/t.high52);
  if(base.target) t.targetUp=100*(base.target/t.price-1);
  for(const key of ['pe','fwdPE']) if(base[key]) t[key]=base[key]*t.price/base.price;
  if(t.pe && t.peMed) t.peVsHist=100*(t.pe/t.peMed-1);
  // RSI provisional de Wilder sobre els tancaments disponibles.
  const c=base.daily.c;
  const prior=dates.filter(d=>d<ny(q.time).day).at(-1);
  if(!base.stale && c.length>15 && base.date===prior) {
    let g=0,l=0;
    for(let i=1;i<=c.length;i++){
      const delta=(i===c.length?t.price:c[i])-c[i-1];
      const a=i===1 ? 1 : 1/14;
      g=(1-a)*g+a*Math.max(0,delta);
      l=(1-a)*l+a*Math.max(0,-delta);
    }
    t.rsi=g+l ? 100*g/(g+l) : 100;
  }
  const p=data.params,w=data.weights,h=data.thresholds;
  const factors={wma:t.distWma==null?0:1-t.distWma/p.wmaFar,dd:t.drawdown/p.ddFull,
    rsi:(p.rsiHigh-t.rsi)/(p.rsiHigh-p.rsiLow),pe:(p.peDear-(t.peVsHist??0))/(p.peDear+p.peCheap)};
  t.parts={};
  let sum=0;
  for(const k of Object.keys(factors)){
    const value=w[k]*Math.max(0,Math.min(1,factors[k]));
    sum+=value; t.parts[k]=Math.round(value);
  }
  t.score=Math.round(sum);
  t.status=t.score>=h.offer?'oferta':t.score>=h.watch?'vigilar':'alt';
  return t;
}
