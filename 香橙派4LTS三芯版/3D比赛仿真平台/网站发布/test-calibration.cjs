const assert=require('assert/strict'),es=require('esbuild')
const src=es.buildSync({stdin:{contents:"export * from './world';export * from './calibration'",resolveDir:require('path').resolve('../node_modules/.cache/opto-web')},bundle:true,platform:'browser',write:false,format:'cjs'}).outputFiles[0].text
const m={exports:{}}
new Function('module','exports','require',src)(m,m.exports,require)
;(async()=>{
 const {init,Match,observe,H,settings,lens}=m.exports
 await init()
 assert.deepEqual(H,lens().H)
 assert.throws(()=>settings({pitch:99}))
 function detect(q){
  return observe({t:0,cars:[[0,0,0],[-900,600,0]],ps:[[500,0,0,0,8.5]]},0,{spec:{calibration:settings(q)},rng:()=>.5},0,'')
 }
 assert.equal(detect({}).scan[0],1500)
 assert.equal(detect({lx:50,bias:5}).scan[0],1455)
 assert.equal(detect({ly:40,yaw:90}).scan[0],960)
 assert(detect({}).boxes.length)
 assert.equal(detect({pitch:70,fov:40}).boxes.length,0)
 for(const q of [{},{pitch:38,height:215,front:40,fov:65}]){
  const [x1,y1,x2,y2]=detect(q).boxes[0],v=(y1+y2)/2,h=lens(settings(q)).H
  assert(Math.abs((h[1]*v+h[2])/(h[7]*v+h[8])-500)<.01)
 }
 function trial(opts){
  const s={length:270.4,width:288,body:153,speed:1000,mass:1.65,track:148,calibration:settings(opts)}
  const game=new Match(2615,[s,s],.38,[]),c=game.cars[0]
  c.pwm=[40,40]
  let prev=game.snap().cars[0]
  for(let i=0;i<120;i++)game.step()
  let p=game.snap().cars[0],result={cmd:opts,mm:Math.round(p[0]-prev[0]),degrees:p[2],encoder:Math.round(c.enc[0])}
  console.log(result);game.w.free();return result
 }
 const ref=trial({}),slip=trial({slip:10})
 assert.equal(ref.encoder,slip.encoder)
 assert(Math.abs(slip.mm/ref.mm-.9)<.02)
 assert(trial({lag:200}).mm<ref.mm)
 assert(trial({trim:10}).degrees>1)
 console.log('PASS sensor projection / lidar offset / motor lag / slip / right gain')
})().catch(e=>{console.error(e);process.exitCode=1})
