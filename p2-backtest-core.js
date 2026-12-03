/* PROJECT 100X P2 — deterministic, offline, read-only strategy research engine.
 * Input: ascending daily OHLCV bars. Signals use data through prior close;
 * orders fill at next day's open. No prediction or live execution.
 */
(function(root){'use strict';
const strategies=Object.freeze(['추세 눌림목','거래량 돌파','과매도 반등','뉴스·가격 역행','저평가 회복','이벤트 모멘텀']);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
// Simple rolling RSI (not Wilder smoothing): 14 changes from exactly 15 closes.
function rsi14Simple(closes){
 if(!Array.isArray(closes)||closes.length!==15)return null;
 for(const c of closes)if(typeof c!=='number'||!Number.isFinite(c)||c<=0)return null;
 let up=0,down=0;
 for(let j=1;j<closes.length;j++){
  const change=closes[j]-closes[j-1];
  up+=Math.max(change,0)/14;down+=Math.max(-change,0)/14;
 }
 if(up===0&&down===0)return 50;
 if(down===0)return 100;
 return 100-100/(1+up/down);
}
function validate(bars){
 if(!Array.isArray(bars)||bars.length<35)return {ok:false,reason:'최소 35거래일 OHLCV 데이터 필요'};
 let prev='';
 for(const b of bars){
  if(!b||typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date+'T00:00:00Z'))||new Date(b.date+'T00:00:00Z').toISOString().slice(0,10)!==b.date||b.date<=prev)return {ok:false,reason:'날짜 중복·역순·오류'};
  if(![b.open,b.high,b.low,b.close,b.volume].every(x=>typeof x==='number'&&Number.isFinite(x))||Math.min(b.open,b.high,b.low,b.close)<=0||(!Number.isSafeInteger(b.volume))||b.volume<0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high))return {ok:false,reason:'OHLCV 값 오류'};
  prev=b.date;
 }
 return {ok:true};
}
function signal(bars,i,strategy){
 if(!Array.isArray(bars)||!Number.isInteger(i)||i<30||i>=bars.length||!strategies.includes(strategy))return {active:false,reason:'지표 부족·인덱스 범위 오류 또는 미지원 전략'};
 // Guard sparse or malformed historical windows without reading the entry bar.
 const history=Array.from({length:21},(_,offset)=>bars[i-21+offset]);
 // A direct signal call must not silently accept duplicate, reversed or invalid historical dates.
 let previousDate='';
 for(const b of history){
  if(!b||typeof b.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date+'T00:00:00Z'))||new Date(b.date+'T00:00:00Z').toISOString().slice(0,10)!==b.date||b.date<=previousDate)return {active:false,reason:'과거 날짜 중복·역순·오류'};
  previousDate=b.date;
 }
 if(history.some(b=>!b||![b.open,b.high,b.low,b.close,b.volume].every(x=>typeof x==='number'&&Number.isFinite(x))||Math.min(b.open,b.high,b.low,b.close)<=0||!Number.isSafeInteger(b.volume)||b.volume<0||b.high<Math.max(b.open,b.close,b.low)||b.low>Math.min(b.open,b.close,b.high)))return {active:false,reason:'과거 OHLCV 데이터 오류'};
 const recent=history.slice(1),last=history[20],ma20=mean(recent.map(x=>x.close));
 // Compare the signal bar against the preceding 20 sessions, excluding itself.
 const prior=history.slice(0,-1),high20=Math.max(...prior.map(x=>x.high)),vol20=mean(prior.map(x=>x.volume));
 if(strategy==='추세 눌림목')return {active:last.close>ma20&&last.low<=ma20*1.015&&last.close>bars[i-6].close,reason:'20일선 근처 상승 추세'};
 if(strategy==='거래량 돌파')return {active:vol20>0&&last.close>high20&&last.volume>vol20*1.5,reason:'전고점 및 거래량 돌파'};
 if(strategy==='과매도 반등'){
  const rsi=rsi14Simple(history.slice(-15).map(b=>b.close));
  return {active:rsi!==null&&rsi<30&&last.close>last.open,reason:'14일 RSI 과매도·양봉'};
 }
 return {active:false,reason:'외부 뉴스·재무·이벤트 검증 데이터 미연동: 신호 보류'};
}
function backtest(bars,strategy,options={}){
 const v=validate(bars);if(!v.ok)return {ok:false,reason:v.reason};
 if(!strategies.includes(strategy))return {ok:false,reason:'알 수 없는 전략'};
 if(options===null||typeof options!=='object'||Array.isArray(options))return {ok:false,reason:'보유기간·거래비용 설정 오류'};
 const hold=options.holdDays??5,fee=options.costPct??0.15;
 if(!Number.isInteger(hold)||hold<1||hold>30||typeof fee!=='number'||!Number.isFinite(fee)||fee<0||fee>=10)return {ok:false,reason:'보유기간·거래비용 설정 오류'};
 // Data quality gate: missing trading days cannot be reliably distinguished
 // from holidays here, but duplicate/unsorted dates and invalid bars are blocked.
 // Reject unadjusted extreme gaps rather than silently reporting misleading P&L.
 for(let i=1;i<bars.length;i++){
  const gap=bars[i].open/bars[i-1].close;
  if(gap<0.5||gap>1.5)return {ok:false,reason:'전일 종가 대비 50% 초과 가격 갭 발견: 액면분할·수정주가·데이터 오류 확인 필요 ('+bars[i].date+')'};
 }
 const trades=[];let nextEligible=30;
 for(let i=30;i+hold-1<bars.length;i++){
  if(i<nextEligible)continue;
  const s=signal(bars,i,strategy);if(!s.active)continue;
  const entry=bars[i],exit=bars[i+hold-1];
  const gross=(exit.close/entry.open-1)*100;
  const net=(exit.close*(1-fee/100)/(entry.open*(1+fee/100))-1)*100;
  trades.push({signalDate:bars[i-1].date,entryDate:entry.date,exitDate:exit.date,entry:entry.open,exit:exit.close,grossPct:gross,netPct:net,reason:s.reason});
  nextEligible=i+hold;
 }
 const avg=trades.length?mean(trades.map(t=>t.netPct)):null;
 const wins=trades.filter(t=>t.netPct>0).length;
 let equity=1,peak=1,mdd=0;
 for(const t of trades){equity*=1+t.netPct/100;peak=Math.max(peak,equity);mdd=Math.max(mdd,(peak-equity)/peak*100);}
 return {ok:true,strategy,trades,count:trades.length,avgNetPct:avg,winRatePct:trades.length?wins/trades.length*100:null,compoundedReturnPct:(equity-1)*100,tradeSequenceMddPct:mdd,assumptions:'전일 종가 신호·익일 시가 매수·보유 마지막 날 종가 매도·양방향 비용. 공백기간 현금 보유. 실제 체결·슬리피지·세금·환율·포트폴리오 일별 MDD 미반영.',validatedEdge:false};
}
const api=Object.freeze({strategies,validate,signal,backtest,rsi14Simple});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.Project100XBacktest=api;
})(typeof globalThis!=='undefined'?globalThis:this);
