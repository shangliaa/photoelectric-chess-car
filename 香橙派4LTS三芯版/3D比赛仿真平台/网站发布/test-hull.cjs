const assert=require('assert/strict'),es=require('esbuild')
const src=es.buildSync({entryPoints:['../node_modules/.cache/opto-web/world.js'],bundle:true,platform:'browser',write:false,format:'cjs'}).outputFiles[0].text
const m={exports:{}}
new Function('module','exports','require',src)(m,m.exports,require)
;(async()=>{
 const {init,Match}=m.exports
 await init()
 const s={length:270.4,width:288,body:153,speed:950,mass:1.65,track:148}
 const game=new Match(2615,[{...s,slope:0},{...s,slope:20}],.38)
 const [a,b]=game.cars.map(c=>c.b.collider(1))
 assert(Math.abs(a.rotation().y)<1e-5)
 assert(b.halfExtents().z>a.halfExtents().z)
 console.log('Rapier flat / V half lengths',a.halfExtents().z,b.halfExtents().z)
 game.w.free()
})().catch(e=>{console.error(e);process.exitCode=1})
