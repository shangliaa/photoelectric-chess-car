const fs=require('node:fs'),assert=require('node:assert/strict')
function board(name){
 const self={}
 let result
 new Function('self','postMessage',fs.readFileSync('wasm-worker.js','utf8'))(self,msg=>result=msg)
 const src=fs.readFileSync('sdk/'+name+'.wasm')
 return (time,dist,pulses=[0,0])=>{
  self.onmessage({data:{src,obs:{time,scan:[dist],pulses}}})
  assert(!result.error,result.error)
  return result
 }
}
const stm=board('stm32'),esp=board('esp32')
assert.deepEqual(stm(0,400).pwm,[30,30])
assert.deepEqual(stm(.1,400,[25,15]).pwm,[29,31])
assert.deepEqual(stm(.2,400,[65536,65535]).pwm,[29.9,30.1])
assert.deepEqual(stm(.3,100).pwm,[-30,-30])
assert.deepEqual(esp(0,400).io.raw,[80,80])
assert.deepEqual(esp(3.4,400).io.raw,[-35,35])
assert.deepEqual(esp(4,400).io.raw,[80,80])
assert.deepEqual(esp(4.2,90).io.raw,[-35,35])
console.log('OK: STM32 encoder feedback / rollover / reverse; ESP32 LEDC / timer / turns')
