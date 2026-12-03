/* PROJECT 100X independent regression tests. Run: node tests/backtest-regression.test.js */
'use strict';
const assert = require('node:assert/strict');
const engine = require('../p2-backtest-core.js');
const day = n => new Date(Date.UTC(2026,0,1+n)).toISOString().slice(0,10);
function sample(n=65) {
  return Array.from({length:n},(_,i)=>({
    date:day(i),open:100+i,high:102+i,low:88+i,close:101+i,volume:1000
  }));
}
function test(name,fn){fn();console.log('PASS',name);}
test('valid ascending OHLCV',()=>assert.equal(engine.validate(sample()).ok,true));
test('duplicate dates rejected',()=>{
 const b=sample();b[10].date=b[9].date;
 assert.equal(engine.validate(b).ok,false);
});
test('invalid OHLC rejected',()=>{
 const b=sample();b[5].high=b[5].low-1;
 assert.equal(engine.validate(b).ok,false);
});
test('insufficient bars rejected',()=>assert.equal(engine.validate(sample(34)).ok,false));
test('future bars cannot alter prior signal',()=>{
 const b=sample(),before=engine.signal(b,40,'추세 눌림목');
 b[55].close=100000;
 assert.deepEqual(engine.signal(b,40,'추세 눌림목'),before);
});
test('unknown strategy rejected',()=>assert.equal(engine.backtest(sample(),'unknown').ok,false));
test('invalid costs rejected',()=>assert.equal(engine.backtest(sample(),'추세 눌림목',{costPct:-1}).ok,false));
test('flat volume does not create breakout',()=>{
 const b=sample();
 assert.equal(engine.backtest(b,'거래량 돌파').count,0);
});
test('zero trades reports null rates',()=>{
 const r=engine.backtest(sample(),'거래량 돌파');
 assert.equal(r.ok,true);
 assert.equal(r.avgNetPct,null);
 assert.equal(r.winRatePct,null);
});
test('entry occurs after signal date',()=>{
 const r=engine.backtest(sample(),'추세 눌림목');
 assert.ok(r.count>0,'Expected at least one trade');
 for(const t of r.trades)assert.ok(t.signalDate<t.entryDate);
});
test('reported net return uses two-sided costs',()=>{
 const r=engine.backtest(sample(),'추세 눌림목',{holdDays:5,costPct:0.15});
 assert.ok(r.count>0,'Expected at least one trade');
 for(const t of r.trades)assert.ok(Math.abs(t.netPct-(t.exit*0.9985/(t.entry*1.0015)-1)*100)<1e-10);
});
test('invalid holding period rejected',()=>assert.equal(engine.backtest(sample(),'추세 눌림목',{holdDays:0}).ok,false));
test('unadjusted extreme opening gap rejected',()=>{const b=sample();b[40].open=1000;b[40].high=1002;assert.equal(engine.backtest(b,'추세 눌림목').ok,false);});
test('unconnected fundamental and news strategies cannot trade',()=>{for(const s of engine.strategies.slice(3))assert.equal(engine.backtest(sample(),s).count,0);});
test('trades cannot overlap for the same strategy',()=>{const r=engine.backtest(sample(),'추세 눌림목',{holdDays:5});assert.ok(r.count>1);for(let i=1;i<r.trades.length;i++)assert.ok(r.trades[i].entryDate>r.trades[i-1].exitDate);});
test('future OHLCV cannot alter prior technical signals',()=>{
 const b=sample(80);
 for(let i=35;i<70;i++)for(const strategy of engine.strategies.slice(0,3)){
  const before=engine.signal(b,i,strategy);
  const changed=b.map(x=>({...x}));
  changed[i+1].open+=20;changed[i+1].high+=30;changed[i+1].close+=25;changed[i+1].volume+=50000;
  assert.deepEqual(engine.signal(changed,i,strategy),before);
 }
});
test('invalid calendar date rejected without throwing',()=>{
 const b=sample();b[10].date='2026-02-30';
 assert.equal(engine.validate(b).ok,false);
});
test('backtest does not mutate input OHLCV',()=>{
 const b=sample(),before=JSON.stringify(b);
 const r=engine.backtest(b,'추세 눌림목');
 assert.equal(r.ok,true);
 assert.equal(JSON.stringify(b),before);
});
test('future appended bars cannot alter completed trades',()=>{
 const b=sample(65),extended=sample(80);
 const a=engine.backtest(b,'추세 눌림목',{holdDays:5});
 const z=engine.backtest(extended,'추세 눌림목',{holdDays:5});
 assert.equal(a.ok,true);assert.equal(z.ok,true);
 assert.deepEqual(z.trades.filter(t=>t.exitDate<=b[b.length-1].date),a.trades);
});
test('zero-volume data never triggers volume breakout',()=>{
 const b=sample(65).map(x=>({...x,volume:0}));
 const r=engine.backtest(b,'거래량 돌파');
 assert.equal(r.ok,true);
 assert.equal(r.count,0);
});
test('single-day holding exits at entry day close',()=>{
 const r=engine.backtest(sample(65),'추세 눌림목',{holdDays:1});
 assert.equal(r.ok,true);
 assert.ok(r.count>0);
 for(const t of r.trades)assert.equal(t.entryDate,t.exitDate);
});
test('fee increases cannot improve a fixed trade net return',()=>{
 const b=sample(65);
 const a=engine.backtest(b,'추세 눌림목',{costPct:0});
 const z=engine.backtest(b,'추세 눌림목',{costPct:0.5});
 assert.equal(a.ok,true);assert.equal(z.ok,true);
 assert.ok(a.count>0);
 assert.equal(a.count,z.count);
 for(let i=0;i<a.count;i++)assert.ok(z.trades[i].netPct<a.trades[i].netPct);
});
test('maximum supported 30-day holding period is accepted',()=>{
 const r=engine.backtest(sample(80),'추세 눌림목',{holdDays:30});
 assert.equal(r.ok,true);
});
test('transaction costs of 10 percent or more are rejected',()=>{
 assert.equal(engine.backtest(sample(),'추세 눌림목',{costPct:10}).ok,false);
});
test('upward opening gaps above 50 percent are rejected',()=>{
 const b=sample();b[40].open=b[39].close*1.6;b[40].high=b[40].open+1;
 const r=engine.backtest(b,'추세 눌림목');
 assert.equal(r.ok,false);
 assert.match(r.reason,/50%/);
});
test('exactly 50 percent upward opening gap is not rejected by gap gate',()=>{
 const b=sample();b[40].open=b[39].close*1.5;b[40].high=b[40].open+1;
 assert.equal(engine.backtest(b,'추세 눌림목').ok,true);
});
test('downward opening gaps above 50 percent are rejected',()=>{
 const b=sample();b[40].open=b[39].close*.49;
 assert.equal(engine.backtest(b,'추세 눌림목').ok,false);
});
test('signal rejects missing and out-of-range indices without throwing',()=>{
 const b=sample(65);
 for(const i of [-1,29,65,66,35.5,NaN,Infinity,undefined]){
  assert.equal(engine.signal(b,i,'추세 눌림목').active,false);
 }
 assert.equal(engine.signal(null,40,'추세 눌림목').active,false);
});
test('last available bar is not treated as a future entry bar',()=>{
 const b=sample(65);
 assert.equal(engine.signal(b,b.length,'추세 눌림목').active,false);
 assert.equal(typeof engine.signal(b,b.length-1,'추세 눌림목').active,'boolean');
});
test('invalid options are rejected without throwing',()=>{
 for(const options of [null,[],0,'invalid',false]){
  const result=engine.backtest(sample(),'추세 눌림목',options);
  assert.equal(result.ok,false);
  assert.match(result.reason,/설정 오류/);
 }
 assert.equal(engine.backtest(sample(),'추세 눌림목').ok,true);
});
test('fractional and unsafe OHLCV volumes are rejected',()=>{
 for(const volume of [0.5, -0.5, Number.MAX_SAFE_INTEGER+1]){
  const b=sample();b[40].volume=volume;
  assert.equal(engine.validate(b).ok,false);
  assert.equal(engine.backtest(b,'추세 눌림목').ok,false);
 }
 assert.equal(engine.validate(sample().map(b=>({...b,volume:0}))).ok,true);
});
test('negative integer volume is rejected by validation and backtest',()=>{
 for(const volume of [-1,-100]){
  const b=sample();b[40].volume=volume;
  assert.equal(engine.validate(b).ok,false);
  assert.equal(engine.backtest(b,'추세 눌림목').ok,false);
 }
});
test('signal safely rejects sparse or invalid historical windows',()=>{
 for(const strategy of engine.strategies){
  for(const mutate of [b=>delete b[39],b=>b[39]=null,b=>b[39].close=NaN,b=>b[39].volume=-1]){
   const b=sample(65);mutate(b);
   assert.equal(engine.signal(b,40,strategy).active,false,strategy);
  }
 }
});
test('signal does not inspect the entry bar',()=>{
 const b=sample(65);
 for(const strategy of engine.strategies){
  const before=engine.signal(b,40,strategy);
  const changed=sample(65);changed[40]=null;
  assert.deepEqual(engine.signal(changed,40,strategy),before,strategy);
 }
});
test('signal rejects internally inconsistent historical OHLC bars',()=>{
 for(const strategy of engine.strategies){
  for(const mutate of [
   b=>{b[39].high=b[39].close-1;},
   b=>{b[39].low=b[39].close+1;},
   b=>{b[39].high=b[39].low-1;}
  ]){
   const b=sample(65);mutate(b);
   assert.equal(engine.validate(b).ok,false,'global validation must reject invalid OHLC');
   assert.equal(engine.signal(b,40,strategy).active,false,'signal must reject invalid OHLC: '+strategy);
  }
 }
});
test('signal rejects malformed, duplicate or reversed historical dates',()=>{
 for(const strategy of engine.strategies){
  for(const mutate of [
   b=>{b[39].date=b[38].date;},
   b=>{b[39].date=b[37].date;},
   b=>{b[39].date='2026-02-30';},
   b=>{b[39].date='invalid';},
   b=>{delete b[39].date;}
  ]){
   const b=sample(65);mutate(b);
   assert.equal(engine.signal(b,40,strategy).active,false,strategy);
  }
 }
});
test('historical date guard does not inspect the entry bar',()=>{
 for(const strategy of engine.strategies){
  const b=sample(65),before=engine.signal(b,40,strategy);
  b[40]=null;
  assert.deepEqual(engine.signal(b,40,strategy),before,strategy);
 }
});
test('breakout compares volume against the preceding 20 sessions only',()=>{
 const b=sample();Object.assign(b[39],{high:145,close:143,volume:1501});
 assert.equal(engine.signal(b,40,'거래량 돌파').active,true);
 b[39].volume=1500;
 assert.equal(engine.signal(b,40,'거래량 돌파').active,false);
 b[39].volume=1499;
 assert.equal(engine.signal(b,40,'거래량 돌파').active,false);
});
test('breakout requires a positive historical volume baseline and a price breakout',()=>{
 const b=sample();Object.assign(b[39],{high:145,close:143,volume:2000});
 for(let i=19;i<39;i++)b[i].volume=0;
 assert.equal(engine.signal(b,40,'거래량 돌파').active,false);
 for(let i=19;i<39;i++)b[i].volume=1000;
 b[39].close=140;
 assert.equal(engine.signal(b,40,'거래량 돌파').active,false);
});
test('breakout uses exactly 20 historical sessions and never reads the entry bar',()=>{
 const b=sample();Object.assign(b[39],{high:145,close:143,volume:1501});
 b[18].volume=10000000;b[40]=null;
 assert.equal(engine.signal(b,40,'거래량 돌파').active,true);
 b[19].volume=2000;
 assert.equal(engine.signal(b,40,'거래량 돌파').active,false);
});
test('simple 14-session RSI handles flat, rising, falling and balanced prices',()=>{
 const seq=fn=>Array.from({length:15},(_,i)=>fn(i));
 assert.equal(engine.rsi14Simple(seq(()=>100)),50);
 assert.equal(engine.rsi14Simple(seq(i=>100+i)),100);
 assert.equal(engine.rsi14Simple(seq(i=>100-i)),0);
 assert.equal(engine.rsi14Simple(seq(i=>100+i%2)),50);
});
test('simple RSI rejects malformed or incomplete price windows',()=>{
 for(const bad of [null,[],Array(14).fill(100),Array(16).fill(100),Array(15),...[-1,0,NaN,Infinity,'100'].map(x=>[x,...Array(14).fill(100)])]){
  assert.equal(engine.rsi14Simple(bad),null);
 }
});
test('oversold rebound requires a bullish signal bar and ignores entry and future bars',()=>{
 const b=sample();
 for(let i=25;i<40;i++){const close=140-(i-25)*2;b[i]={...b[i],open:close+1,high:close+2,low:close-2,close};}
 assert.equal(engine.signal(b,40,'과매도 반등').active,false);
 b[39].open=b[39].close-1;
 assert.equal(engine.signal(b,40,'과매도 반등').active,true);
 b[40]=null;b[41]=null;
 assert.equal(engine.signal(b,40,'과매도 반등').active,true);
 for(let i=25;i<40;i++)b[i]={...b[i],open:99,high:101,low:98,close:100};
 assert.equal(engine.signal(b,40,'과매도 반등').active,false);
});
console.log('Regression tests passed');
