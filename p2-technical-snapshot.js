/* PROJECT 100X — read-only technical research snapshot, not a trading recommendation. */
(function(root){'use strict';
const node=typeof module!=='undefined'&&module.exports;
const core=node?require('./p2-backtest-core.js'):root.Project100XBacktest;
const macd=node?require('./p2-macd.js'):root.Project100XMacd;
const bands=node?require('./p2-band-oscillators.js'):root.Project100XBandOscillators;
const fail=reason=>({ok:false,reason,validatedEdge:false,tradeAction:null});
const mean=a=>a.reduce((sum,x)=>sum+x,0)/a.length;
const direction=(a,b,tolerance=0)=>a-b>tolerance?'up':b-a>tolerance?'down':'neutral';
// endExclusive is the first unread bar; all calculations use completed bars before it.
function analyzeAt(bars,endExclusive=Array.isArray(bars)?bars.length:0){
 if(!core||!macd||!bands)return fail('기술지표 모듈 로드 필요');
 if(!Array.isArray(bars)||!Number.isInteger(endExclusive)||endExclusive<35||endExclusive>bars.length)return fail('최소 35거래일 및 유효한 분석 범위 필요');
 const history=bars.slice(0,endExclusive),v=core.validate(history);
 if(!v.ok)return fail(v.reason);
 for(let i=0;i<history.length;i++){
  const b=history[i];
  if(Math.max(b.open,b.high,b.low,b.close)>1e12)return fail('지원 가격 범위 초과');
  if(i>0){const gap=b.open/history[i-1].close;if(gap<0.5||gap>1.5)return fail('50% 초과 가격 갭: 수정주가 확인 필요');}
 }
 const closes=history.map(b=>b.close),last=history[history.length-1];
 const m=macd.macd12269(closes).at(-1),bb=bands.bollinger20(closes).at(-1),st=bands.stochastic1433(history).at(-1);
 const rsi=core.rsi14Simple(closes.slice(-15));
 const sma=Object.fromEntries([5,10,20,50,100,200,365].map(n=>[n,closes.length>=n?mean(closes.slice(-n)):null]));
 const priorVolume=mean(history.slice(-21,-1).map(b=>b.volume));
 const relativeVolume=priorVolume>0?last.volume/priorVolume:null;
 const trend={priceVsSma20:direction(last.close,sma[20],last.close*1e-10),macdHistogram:direction(m.histogram,0,last.close*1e-10),stochastic:direction(st.k,st.d,1e-9)};
 const votes=Object.values(trend),agreement=votes.every(x=>x==='up')?'up':votes.every(x=>x==='down')?'down':votes.every(x=>x==='neutral')?'neutral':'mixed';
 return {ok:true,asOf:last.date,observations:history.length,close:last.close,indicators:{sma,rsi14Simple:rsi,macd:m,bollinger:bb,stochastic:st,relativeVolume20:relativeVolume},trend,agreement,rsiZone:rsi<30?'oversold':rsi>70?'overbought':'neutral',bandZone:last.close>bb.upper?'above':last.close<bb.lower?'below':'inside',validatedEdge:false,tradeAction:null,limitations:'지표 방향의 일치 여부만 표시. 수익률 예측 또는 매매 추천 아님. 시세 출처·수정주가·거래일·전략 독립 검증 필요.'};
}
const api=Object.freeze({analyzeAt});
if(node)module.exports=api;
if(root)root.Project100XTechnicalSnapshot=api;
})(typeof globalThis!=='undefined'?globalThis:this);
