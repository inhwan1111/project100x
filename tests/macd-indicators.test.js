/* Offline MACD verification: node tests/macd-indicators.test.js */
'use strict';
const assert=require('node:assert/strict');
const {macd12269}=require('../p2-macd.js');
const test=(name,fn)=>{fn();console.log('PASS MACD',name);};
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,`${a} != ${b}`);
test('warm-up and constant prices',()=>{
 const r=macd12269(Array(60).fill(100));
 assert.equal(r.length,60);
 assert.ok(r.slice(0,25).every(x=>x===null));
 assert.ok(r.slice(25,33).every(x=>x.macd===0&&x.signal===null));
 for(const x of r.slice(33))assert.deepEqual(x,{macd:0,signal:0,histogram:0,cross:'none'});
});
test('linear rising and falling prices match analytic MACD',()=>{
 for(const sign of [1,-1]){
  const r=macd12269(Array.from({length:80},(_,i)=>100+sign*i));
  for(const x of r.slice(33)){near(x.macd,sign*7);near(x.signal,sign*7);near(x.histogram,0);}
 }
});
test('one-day price jump matches hand calculation and bullish cross',()=>{
 const r=macd12269([...Array(40).fill(100),110]);
 const expected=10*(2/13-2/27);
 near(r[40].macd,expected);near(r[40].signal,expected/5);near(r[40].histogram,expected*4/5);
 assert.equal(r[40].cross,'bullish');
});
test('one-day price drop produces a bearish cross',()=>{
 const r=macd12269([...Array(40).fill(100),90]);
 assert.equal(r[40].cross,'bearish');assert.ok(r[40].histogram<0);
});
test('every valid prefix is unchanged by later prices',()=>{
 const a=Array.from({length:120},(_,i)=>100+Math.sin(i/3)*10+i/4),r=macd12269(a);
 for(let n=34;n<=a.length;n++)assert.deepEqual(macd12269(a.slice(0,n)),r.slice(0,n));
});
test('malformed or insufficient data are rejected',()=>{
 for(const bad of [null,[],Array(33).fill(100),Array(34),...[0,-1,NaN,Infinity,'100',1e13].map(x=>[...Array(33).fill(100),x])])assert.equal(macd12269(bad),null);
});
test('input is read-only and results remain finite at the supported upper bound',()=>{
 const a=Object.freeze(Array.from({length:70},(_,i)=>i%2?1e12:1));
 const r=macd12269(a);
 assert.ok(r.slice(33).every(x=>[x.macd,x.signal,x.histogram].every(Number.isFinite)));
});
console.log('MACD tests passed');
