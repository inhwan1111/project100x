/* PROJECT 100X — offline MACD research. Not a validated trading strategy. */
(function(root){'use strict';
// SMA-seeded EMA; signal starts after 9 available MACD values.
// Input: ascending, completed, consistently adjusted daily closes.
function macd12269(closes){
 if(!Array.isArray(closes)||closes.length<34)return null;
 for(const p of closes)if(typeof p!=='number'||!Number.isFinite(p)||p<=0||p>1e12)return null;
 let fast=0,slow=0,signal=0,count=0,previous=null;
 const result=[];
 for(let i=0;i<closes.length;i++){
  const p=closes[i];
  if(i===11)fast=closes.slice(0,12).reduce((a,b)=>a+b,0)/12;
  else if(i>11)fast+=(p-fast)*2/13;
  if(i===25)slow=closes.slice(0,26).reduce((a,b)=>a+b,0)/26;
  else if(i>25)slow+=(p-slow)*2/27;
  if(i<25){result.push(null);continue;}
  const macd=fast-slow;
  if(count<9){signal+=macd/9;count++;}
  else signal+=(macd-signal)*2/10;
  if(count<9){result.push({macd,signal:null,histogram:null,cross:'none'});continue;}
  const histogram=macd-signal;
  const cross=previous===null?'none':previous<=0&&histogram>0?'bullish':previous>=0&&histogram<0?'bearish':'none';
  result.push({macd,signal,histogram,cross});
  previous=histogram;
 }
 return result;
}
const api=Object.freeze({macd12269});
if(typeof module!=='undefined'&&module.exports)module.exports=api;
if(root)root.Project100XMacd=api;
})(typeof globalThis!=='undefined'?globalThis:this);
