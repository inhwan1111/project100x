/* Run: node tests/band-oscillators.test.js */
'use strict';
const assert=require('node:assert/strict');
const {bollinger20,stochastic1433}=require('../p2-band-oscillators.js');
const test=(name,fn)=>{fn();console.log('PASS',name);};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);
const bars=a=>a.map(close=>({high:close+1,low:close-1,close}));
test('Bollinger warm-up and constant prices',()=>{
 const r=bollinger20(Array(25).fill(100));
 assert.ok(r.slice(0,19).every(x=>x===null));
 for(const x of r.slice(19))assert.deepEqual(x,{middle:100,upper:100,lower:100});
});
test('Bollinger population variance and rolling window',()=>{
 const r=bollinger20(Array.from({length:21},(_,i)=>i+1));
 near(r[19].middle,10.5);near(r[19].upper,10.5+2*Math.sqrt(33.25));
 near(r[19].lower,10.5-2*Math.sqrt(33.25));near(r[20].middle,11.5);
});
test('stochastic warm-up and flat range',()=>{
 const r=stochastic1433(Array.from({length:25},()=>({high:100,low:100,close:100})));
 assert.ok(r.slice(0,13).every(x=>x===null));
 assert.deepEqual(r[13],{rawK:50,k:null,d:null});
 assert.deepEqual(r[15],{rawK:50,k:50,d:null});
 assert.deepEqual(r[17],{rawK:50,k:50,d:50});
});
test('stochastic rising and falling series',()=>{
 for(const sign of [1,-1]){
  const r=stochastic1433(bars(Array.from({length:40},(_,i)=>100+sign*i)));
  for(const x of r.slice(17))for(const v of [x.rawK,x.k,x.d])near(v,100*(sign===1?14:1)/15);
 }
});
test('stochastic two smoothing stages use the correct windows',()=>{
 const a=Array.from({length:18},(_,i)=>({high:110,low:100,close:i<13?105:100+(i-13)*2}));
 const r=stochastic1433(a);
 near(r[17].rawK,80);near(r[17].k,60);near(r[17].d,40);
});
test('valid prefixes are independent of future data',()=>{
 const a=Array.from({length:100},(_,i)=>100+Math.sin(i/4)*10),b=bars(a);
 const bands=bollinger20(a),stoch=stochastic1433(b);
 for(let n=20;n<=a.length;n++){
  assert.deepEqual(bollinger20(a.slice(0,n)),bands.slice(0,n));
  assert.deepEqual(stochastic1433(b.slice(0,n)),stoch.slice(0,n));
 }
});
test('invalid and incomplete inputs are rejected',()=>{
 for(const a of [null,[],Array(19).fill(100),Array(20),...[0,-1,NaN,Infinity,'100',1e13].map(x=>[...Array(19).fill(100),x])])assert.equal(bollinger20(a),null);
 for(const b of [null,[],Array(18),bars(Array(17).fill(100))])assert.equal(stochastic1433(b),null);
 for(const bad of [null,{high:99,low:100,close:100},{high:101,low:99,close:102},{high:101,low:99,close:NaN}])assert.equal(stochastic1433([...bars(Array(17).fill(100)),bad]),null);
});
test('inputs are not mutated and bounded data yield finite indicators',()=>{
 const a=Object.freeze(Array.from({length:50},(_,i)=>i%2?1e12:2));
 const b=Object.freeze(bars(a).map(x=>Object.freeze({...x,high:Math.min(x.high,1e12)})));
 assert.ok(bollinger20(a).slice(19).every(x=>Object.values(x).every(Number.isFinite)));
 assert.ok(stochastic1433(b).slice(17).every(x=>Object.values(x).every(v=>Number.isFinite(v)&&v>=0&&v<=100)));
});
console.log('Band and oscillator tests passed');
