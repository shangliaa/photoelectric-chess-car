const es=require('esbuild'),assert=require('node:assert/strict'),{spawn}=require('node:child_process')
const code=es.buildSync({stdin:{contents:"export * from './src/world';export * from './src/pilot'",resolveDir:process.cwd()},bundle:true,platform:'browser',format:'cjs',write:false}).outputFiles[0].text
const library={}
new Function('module','require',code)(library,require)
const {init,layout,Match,H,Pilot,observe,score,wrap}=library.exports
async function run(online){
 let proc,api,id,hash
 try{
 if(online){
  proc=spawn('python',['-B','-X','utf8','server.py','--quiet'],{windowsHide:true})
  proc.stderr.pipe(process.stderr)
  const url=await new Promise(r=>proc.stdout.once('data',d=>r(String(d).trim().split(' ')[1])))
  let token=(await(await fetch(url)).text()).match(/name="lab" content="(.*?)"/)[1]
  api=async (s,d)=>{
   let r=await(await fetch(url+s,{method:'POST',headers:{'X-Lab':token},body:JSON.stringify(d)})).json()
   if(r.error)throw Error(r.error)
   return r
  }
 }
 for(let width of online?[288]:[288,144]){
 const seed=Number(process.env.LAB_SEED||2615),teams=[0,1].map(i=>({length:i||width==288?270.4:252.4,width:i?288:width,mass:1.65,track:148,speed:950,body:153,H,engine:i?'random':online?'project':'mix',seed}))
 if(online)({id,hash}=await api('reset',{teams}))
 const m=new Match(seed,teams,.38),bots=teams.map((a,i)=>new Pilot(a,i,seed)),states=new Set()
 m.cars.forEach((c,i)=>observe(m.snap(),i,c,4,''))
 const history=[],logs=[],tele=[0,1].map(i=>({engine:i?bots[1].mode:'project',pwm:[0,0],state:'READY'}))
 let max=0,errors=new Set(),maxScore=[0,0]
 while(m.tick<14400){
  const f=m.snap()
  if(!(m.tick%12))history.push({...f,ps:f.ps.map(p=>p.map(x=>Math.round(x*100)/100)),tele:structuredClone(tele)})
  for(let [i,c] of m.cars.entries()){ 
   const o=m.tick%12?null:observe(f,i,c,4,'')
   if(i===0&&online){
    const [r]=await api('tick',{id,data:[{ms:Math.round(f.t*1000),enc:c.enc,imu:wrap(-f.cars[0][2]),fault:'',loss:0,delay:0,...(o?{scan:o.scan,boxes:o.boxes}:{})},null]})
    for(let [ch,line,drop] of r.logs)logs.push([f.t,ch,line,i,drop]);delete r.logs
    tele[i]={...r,engine:'project',scan:o?.scan||tele[i].scan,enc:[...c.enc]}
    c.pwm=r.pwm;states.add(r.state);if(r.reason)errors.add(r.reason)
   }else if(o){c.pwm=bots[i].drive(o);tele[i]={engine:bots[i].mode,pwm:c.pwm,state:bots[i].state,scan:o.scan,boxes:o.boxes,target:bots[i].target,enc:[...c.enc],pose:o.pose};if(!i)states.add(bots[i].state)}
  }
  max=Math.max(max,Math.hypot(f.cars[0][0]+1320,f.cars[0][1]+800))
  if(m.tick%1200==0)console.log(m.tick/120,f.cars.map(p=>p.map(Math.round)),score(f.ps))
  for(let j=0;j<4;j++)m.step()
  for(const [x,y,,id,z] of f.ps)assert.ok(Math.abs(x)<1500&&Math.abs(y)<1000&&z>3&&z<50)
  score(f.ps).forEach((v,i)=>maxScore[i]=Math.max(v,maxScore[i]))
 }
 for(let j=0;j<360;j++){
  m.step('',true)
  if(j>35&&m.disks.every(({b})=>Math.hypot(b.linvel().x,b.linvel().z)<.002))break
 }
 history.push({...m.snap(),t:120,tele});
 if(online&&(process.env.LAB_OUT||process.argv.includes('--save'))){
  teams[0].name='甲队 · 红方';teams[1].name='乙队 · 白方';
  const json=JSON.stringify({schema:1,hash,history,logs,teams,seed,limit:120,cfg:{det:'ideal',cal:'virtual',light:100},stats:{goals:score(m.snap().ps)}})
  if(process.env.LAB_OUT){
    require('fs').writeFileSync(process.env.LAB_OUT+'.json.gz',require('zlib').gzipSync(json))
  }else require('fs').writeFileSync('示例队伍/工程对局-2615.json',json)
 }
 console.log({online,width,max,states:[...states],errors:[...errors],maxScore,score:score(m.snap().ps)})
 assert(max>320)
 m.w.free()
 }
 }finally{proc?.kill()}
}
;(async()=>{
 await init()
 for(let seed=1;seed<=100;seed++){
  const ps=layout(seed)
  assert.equal(ps.length,32)
  assert.deepEqual(ps,layout(seed))
  assert.deepEqual(score(ps.map(([x,y,a,id,h])=>[id<7?1300:-1300,0,a,id,h])),[45,45])
  ps.forEach(([x,y],j)=>{assert(Math.max(Math.abs(x),Math.abs(y))<=266.5);assert(ps.every(([a,b],k)=>k==j||Math.hypot(a-x,b-y)>67))})
 }
 assert.deepEqual(score([[-1133.5,0,0,10,8.5],[1300,0,0,6,25.5]]),[0,0])
 await run(process.argv.includes('--online'))
})().catch(e=>{console.error(e);process.exitCode=1})
