// Run from the simulation directory. Keep evidence separately from published replays.
const fs=require('fs'),{spawn}=require('child_process'),path=require('path')
const [folder,...seeds]=process.argv.slice(2)
if(!folder||!seeds.length||seeds.some(s=>!/^\d+$/.test(s)))throw Error('node tests/series.cjs folder seed ...')
fs.mkdirSync(folder,{recursive:true})
async function worker(){
 while(seeds.length){
  const seed=seeds.shift(),base=path.join(folder,seed)
  const log=fs.openSync(base+'.log','wx')
  const proc=spawn(process.execPath,['tests/match.cjs','--online'],{windowsHide:true,
   stdio:['ignore',log,log],env:{...process.env,LAB_SEED:seed,LAB_OUT:base,OPENBLAS_NUM_THREADS:'1'}})
  const code=await new Promise(r=>proc.on('exit',r))
  fs.closeSync(log)
  if(code||!fs.existsSync(base+'.json.gz'))throw Error('failed '+seed)
  console.log('complete',seed)
 }
}
Promise.all(Array.from({length:4},worker)).catch(e=>{console.error(e);process.exitCode=1})
