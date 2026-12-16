// Offline only. Read each saved trajectory and use physical referee boundaries.
const fs=require('fs'),z=require('zlib'),path=require('path')
const root=process.argv[2], rounds=process.argv.slice(3)
const values=[1,2,3,3,5,2,10,1,2,2,10,3,3,5]
const report={}, initial={}
for(const round of rounds){
 const dir=path.join(root,round)
 const result=report[round]=[]
 for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.json.gz')).sort()){
  const d=JSON.parse(z.gunzipSync(fs.readFileSync(path.join(dir,name))))
  const {history:h,seed,hash}=d
  if(h.length!==1201||h.at(-1).t!==120)throw Error('Incomplete '+name)
  const layout=JSON.stringify([h[0].ps,d.teams,h[0].tele[1].engine])
  if(initial[seed]&&initial[seed]!==layout)throw Error('Unpaired '+name)
  initial[seed]=layout
  let prev=[],drops=[],inGoalPush=0,blockedTime=0
  for(const f of h){
   const a=f.tele[0]
   const ids=f.ps.map(([x,y,angle,id,height],idx)=>id>=7&&x< -1133.5&&x> -1466.5&&Math.abs(y)<266.5&&Math.abs(height-8.5)<1.6?idx:-1)
   for(const k of prev)if(k>=0&&ids[k]<0)drops.push({t:f.t,k,points:values[f.ps[k][3]],xy:f.ps[k].slice(0,2),state:a.state})
   prev=ids
   const q=a.target
   if(a.state==='PUSH'&&a.active?.[0]==='MOVE'&&a.active[1]>0&&q&&q[0]<-1163.5&&q[0]>-1436.5&&Math.abs(q[1])<236.5)inGoalPush++
   if(['AVOID','RECOVERY','STOPPED'].includes(a.state))blockedTime++
  }
  const commands=d.logs.filter(l=>l[1]==='K230'&&!l[4])
  const row={seed,hash,mode:h[0].tele[1].engine,score:d.stats.goals,attempts:h.at(-1).tele[0].attempts,
   backoffs:commands.filter(l=>l[2].startsWith('MOVE,-65,')).length,
   pushSeconds:inGoalPush/10,avoidSeconds:blockedTime/10,dropPoints:drops.reduce((sum,x)=>sum+x.points,0),drops}
  result.push(row)
  console.log(round,seed,row.mode,row.score.join('-'),row.attempts,row.backoffs,row.pushSeconds,row.avoidSeconds,row.dropPoints,hash)
 }
}
fs.writeFileSync(path.join(root,'metrics.json'),JSON.stringify(report,null,2))
