import {rad,wrap,clamp,random} from './world'
export const styles={near:'就近抢子',value:'高分优先',edge:'外围清扫',cluster:'密集扫推',guard:'回防收子',mix:'动态权衡'}
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export class Pilot{
 constructor(spec,i,seed){
  this.mode=spec.engine=='random'?Object.keys(styles)[Math.floor(random(seed*997+83)()*6)]:spec.engine
  this.portableA=!i&&spec.engine=='mix'
  this.state='NAV_CENTER'
  this.side=i?-1:1
 }
 drive(o){
  let {pose:p,pieces,goal,time:t,opponent}=o,[x,y,a]=p
  let bearing=q=>wrap(Math.atan2(q[1]-y,q[0]-x)/rad-a)
  const steer=(q,speed)=>{
   let e=bearing(q), turn=clamp(e*.46,-16,16)
   if(Math.abs(e)>12)speed=0
   return [speed-turn,speed+turn]
  }
  let enter=state=>{this.state=state;this.since=t}
  if(this.target&&t-this.since>12){this.target=null;enter('SEARCH')}
  if(opponent&&Math.abs(opponent[0])<42&&opponent[1]<295&&this.state!='AVOID'){
    enter('AVOID');this.target=null;this.side=Math.sign(opponent[0])||1
  }
  if(this.state=='AVOID'){
   if(t-this.since<.45)return [-22,-22]
   if(t-this.since<1.03)return [-13*this.side,13*this.side]
   enter('SEARCH')
  }
  if(this.state=='RETREAT'){
   if(t-this.since<.8)return [-23,-23]
   enter('SEARCH')
  }
  if(!this.target){
   let best=-Infinity
   for(let m of pieces){
    let b=[m.x,m.y],D=dist(b,goal),L=dist(p,b)
    if(!m.own||(Math.abs(m.x-goal[0])<166&&Math.abs(m.y)<265))continue
    let q=b.map((v,j)=>v+(v-goal[j])*316/D)
    if(Math.abs(q[0])>1290||Math.abs(q[1])>790)continue
    let near=pieces.filter(n=>n.own&&dist(b,[n.x,n.y])<175).length
    let merit={near:-L,value:m.value*600-L,edge:Math.hypot(...b)-L*.15,guard:-D,cluster:near*460-L,mix:m.value/(D+dist(p,q)+400)}[this.mode]
    if(merit>best){best=merit;this.target=b;this.pre=q;this.id=m.id}
   }
   if(this.target){
    this.side=wrap(Math.atan2(this.pre[1]-this.target[1],this.pre[0]-this.target[0])/rad-Math.atan2(y-this.target[1],x-this.target[0])/rad)>0?1:-1
    enter('APPROACH')
   }else{
    if(Math.hypot(x,y)>525)return steer([0,0],28)
    enter('SEARCH')
    return [-10,10]
   }
  }
  if(this.state=='APPROACH'){
   let q=this.pre,b=this.target
   if(dist(p,q)>34){
    const A=Math.atan2(y-b[1],x-b[0]),B=Math.atan2(q[1]-b[1],q[0]-b[0])
    if(Math.abs(wrap((B-A)/rad))>58){
     let w=A+this.side*.78
     q=[b[0]+355*Math.cos(w),b[1]+355*Math.sin(w)]
    }
    return steer(q,clamp(dist(p,q)*.16,10,32))
   }
   enter('ALIGN')
  }
  if(this.state=='ALIGN'){
   if(Math.abs(bearing(this.target))>4)return steer(this.target,0)
   enter('PUSH')
  }
  if(dist(p,goal)<244||Math.abs(x)>1310||Math.abs(y)>815){
   this.target=null;enter('RETREAT')
   return [-20,-20]
  }
  const hit=pieces.find(m=>m.id==this.id&&dist([m.x,m.y],this.target)<115)
  if(hit)this.target=[hit.x,hit.y]
  // Direct-drive demonstration only. Keep all reference opponents unchanged.
  if(this.portableA&&hit&&Math.abs(hit.x-goal[0])<136.5&&Math.abs(hit.y)<236.5){
   this.target=null;enter('RETREAT')
   return [-20,-20]
  }
  return steer(goal,24)
 }
}
export function script(src){
 let worker=new Worker(URL.createObjectURL(new Blob([WORKER_CODE],{type:'text/javascript'})))
 return {stop:()=>worker.terminate(),run:obs=>new Promise((ok,bad)=>{
  const timer=setTimeout(()=>{worker.terminate();bad(Error('JS 策略超时'))},1200)
  worker.onmessage=e=>{clearTimeout(timer);e.data.error?bad(Error(e.data.error)):ok(e.data)}
  worker.postMessage({src,obs})
 })}
}
