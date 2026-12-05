/* Run: node tests/technical-snapshot.test.js */
'use strict';
const assert=require('node:assert/strict');
const {analyzeAt}=require('../p2-technical-snapshot.js');
const core=require('../p2-backtest-core.js');
const macd=require('../p2-macd.js');
const band=require('../p2-band-oscillators.js');
const sample=(n,fn=i=>100+i/4)=>Array.from({length:n},(_,i)=>{const close=fn(i);return {date:new Date(Date.UTC(2024,0,i+1)).toISOString().slice(0,10),open:close,high:close+1,low:close-1,close,volume:1000};});
const test=(name,fn)=>{fn();console.log('PASS',name);};
test('minimum warm-up and explicit historical cutoff',()=>{
 const a=sample(40);assert.equal(analyzeAt(a,34).ok,false);assert.equal(analyzeAt(a,35).asOf,a[34].date);
 for(const end of [-1,41,35.5,NaN,null])assert.equal(analyzeAt(a,end).ok,false);
});
test('flat prices produce neutral evidence and no action',()=>{
 const r=analyzeAt(sample(40,()=>100));assert.equal(r.ok,true);assert.equal(r.agreement,'neutral');assert.equal(r.indicators.rsi14Simple,50);assert.equal(r.tradeAction,null);assert.equal(r.validatedEdge,false);
});
test('exactly matches independent indicator modules on the same prefix',()=>{
 const a=sample(70,i=>100+Math.sin(i/3)*5+i/4),h=a.slice(0,60),c=h.map(b=>b.close),r=analyzeAt(a,60);
 assert.deepEqual(r.indicators.macd,macd.macd12269(c).at(-1));assert.deepEqual(r.indicators.bollinger,band.bollinger20(c).at(-1));assert.deepEqual(r.indicators.stochastic,band.stochastic1433(h).at(-1));assert.equal(r.indicators.rsi14Simple,core.rsi14Simple(c.slice(-15)));assert.equal(r.asOf,h.at(-1).date);
});
test('SMA periods have exact warm-up and expected value',()=>{
 const a=sample(365,i=>100+i),r=analyzeAt(a);for(const n of [5,10,20,50,100,200,365])assert.equal(r.indicators.sma[n],464-(n-1)/2);
 const short=analyzeAt(a,35);for(const n of [50,100,200,365])assert.equal(short.indicators.sma[n],null);
});
test('relative volume excludes the current session; zero baseline is unavailable',()=>{
 const a=sample(40);a[39].volume=1500;assert.equal(analyzeAt(a).indicators.relativeVolume20,1.5);
 for(let i=19;i<39;i++)a[i].volume=0;assert.equal(analyzeAt(a).indicators.relativeVolume20,null);
});
test('future bars cannot change historical evidence even when malformed',()=>{
 const a=sample(100,i=>100+Math.sin(i/3)*5+i/4);
 for(let n=35;n<=100;n++){const expected=analyzeAt(a.slice(0,n)),changed=a.slice();for(let j=n;j<changed.length;j++)changed[j]=null;assert.deepEqual(analyzeAt(changed,n),expected);}
});
test('invalid historical input and inconsistent dates are blocked',()=>{
 for(const mutate of [a=>a[10]=null,a=>a[10].date=a[9].date,a=>a[10].date='2024-02-30',a=>a[10].close=NaN,a=>a[10].volume=-1,a=>a[10].high=a[10].low-1]){const a=sample(40);mutate(a);const r=analyzeAt(a);assert.equal(r.ok,false);assert.equal(r.tradeAction,null);}
});
test('extreme opening gaps and unsupported prices are blocked',()=>{
 const a=sample(40);a[20].open=a[20].high=200;assert.equal(analyzeAt(a).ok,false);assert.equal(analyzeAt(sample(40,()=>1e12)).ok,false);
});
test('read-only inputs and no trade authorization regardless of directional agreement',()=>{
 for(const fn of [i=>100+i,i=>200-i,i=>100+Math.sin(i/3)*10]){const a=Object.freeze(sample(60,fn).map(Object.freeze)),before=JSON.stringify(a),r=analyzeAt(a);assert.equal(r.ok,true);assert.equal(r.tradeAction,null);assert.equal(r.validatedEdge,false);assert.equal(JSON.stringify(a),before);}
});
console.log('Technical snapshot tests passed');
