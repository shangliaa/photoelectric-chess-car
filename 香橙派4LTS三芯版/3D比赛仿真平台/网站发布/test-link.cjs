const assert=require('node:assert/strict'),src=require('fs').readFileSync('web.js','utf8')
const seed=2615,frame={t:0},clamp=(x,l,h)=>Math.min(h,Math.max(l,x)),log=()=>{}
const transmit=eval('('+src.slice(src.indexOf('function transmit(')).trim()+')')
function run(i){
 const wire={lag:100,loss:0,cap:22,stop:300},c={spec:{wire,engine:'custom'}}
 function tick(n){frame.t=n/10;let v={pwm:[45,-40]};transmit(c,i,v);return [v.state,...v.pwm]}
 assert.deepEqual(tick(0),['等待首包',0,0])
 wire.loss=100
 for(let j=1;j<=3;j++)assert.deepEqual(tick(j),['执行',22,-22])
 assert.deepEqual(tick(4),['超时停车',0,0])
 wire.loss=0;tick(5);assert.deepEqual(tick(6),['执行',22,-22])
 wire.loss=56
 return Array.from({length:100},(_,n)=>tick(n+7))
}
assert.deepEqual(run(0),run(0));assert.notDeepEqual(run(0),run(1))
console.log('OK: lag, clamp, timeout, recovery, seed, two teams')