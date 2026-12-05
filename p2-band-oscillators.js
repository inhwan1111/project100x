/* PROJECT 100X — offline research indicators; no trading or storage. */
(function(root){'use strict';
const price=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=1e12;
const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
// 20 completed closes, population standard deviation, two standard deviations.
function bollinger20(closes){
 if(!Array.isArray(closes)||closes.length<20)return null;
 for(const x of closes)if(!price(x))return null;
 return closes.map((_,i)=>{
  if(i<19)return null;
  const w=closes.slice(i-19,i+1),middle=avg(w);
  const sd=Math.sqrt(avg(w.map(x=>(x-middle)**2)));
  return {middle,upper:middle+2*sd,lower:middle-2*sd};
 });
}
// Slow stochastic (14,3,3): raw %K, three-period slow %K, three-period %D.
// Zero price range is neutral (50), not a directional signal.
// Bars must be ascending, completed and consistently adjusted by the caller.
function stochastic1433(bars){
 if(!Array.isArray(bars)||bars.length<18)return null;
 for(const b of bars)if(!b||![b.high,b.low,b.close].every(price)||b.low>b.close||b.close>b.high)return null;
 const raw=[],slow=[],out=[];
 for(let i=0;i<bars.length;i++){
  if(i<13){out.push(null);continue;}
  const w=bars.slice(i-13,i+1),hi=Math.max(...w.map(b=>b.high)),lo=Math.min(...w.map(b=>b.low));
  const k=hi===lo?50:100*((bars[i].close-lo)/(hi-lo));
  raw.push(k);
  const slowK=raw.length<3?null:avg(raw.slice(-3));
  if(slowK!==null)slow.push(slowK);
  const d=slow.length<3?null:avg(slow.slice(-3));
  out.push({rawK:k,k:slowK,d});
 }
 return out;
}
const api=Object.freeze({bollinger20,stochastic1433});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.Project100XBandOscillators=api;
})(typeof globalThis!=='undefined'?globalThis:this);
