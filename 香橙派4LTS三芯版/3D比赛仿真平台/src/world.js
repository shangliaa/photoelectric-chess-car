import R from '@dimforge/rapier3d-compat'
export const init=()=>R.init(), rad=Math.PI/180, clamp=(x,min,max)=>Math.max(min,Math.min(max,x)), wrap=x=>((x%360)+540)%360-180
export const names='卒象馬炮車士將兵相仕帥馬炮車',values=[1,2,3,3,5,2,10,1,2,2,10,3,3,5]
export function random(seed){return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)}
const V=(x,y,z)=>({x,y,z}), rot=a=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)})
const yaw=b=>2*Math.atan2(b.rotation().y,b.rotation().w)
const pos=b=>[b.translation().x*1000,-b.translation().z*1000,wrap(yaw(b)/rad)]
export function score(ps){
 const out=[0,0]
 for(const [x,y,a,id,h] of ps){
   const i=id<7?1:0
   if((i?x:-x)>1133.5&&(i?x:-x)<1466.5&&Math.abs(y)<266.5&&Math.abs(h-8.5)<1.6)out[i]+=values[id]
 }
 return out
}
export function layout(seed){
 const rng=random(seed),out=[]
 for(let id=0;id<14;id++)for(let j=0;j<(values[id]==1?5:values[id]==10?1:2);j++){
  let x,y
  do{x=rng()*532-266;y=rng()*532-266}while(out.some(p=>Math.hypot(p[0]-x,p[1]-y)<69))
  out.push([x,y,rng()*360,id,8.5])
 }
 return out
}
export class Match{
 constructor(seed,teams,friction,initial){
  const w=this.w=new R.World(V(0,-9.81,0))
  w.timestep=1/120
  w.numSolverIterations=6
  this.tick=0
  const box=(x,y,z,a,b,c)=>R.ColliderDesc.cuboid(a/2,b/2,c/2).setTranslation(x,y,z)
  w.createCollider(box(0,-.05,0,3.3,.1,2.3).setFriction(friction))
  for(let s of [-1,1]){
   w.createCollider(box(s*1.525,.15,0,.05,.3,2.1))
   w.createCollider(box(0,.15,s*1.025,3,.3,.05))
  }
  this.disks=(initial||layout(seed)).map(([x,y,a,id])=>{
   let b=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x/1000,.0085,-y/1000).setRotation(rot(a*rad))
    .enabledRotations(false,true,false).setLinearDamping(.3).setAngularDamping(2).setCcdEnabled(true))
   w.createCollider(R.ColliderDesc.cylinder(.0085,.0335).setMass(.032).setFriction(friction).setRestitution(.09),b)
   return {b,id}
  })
  this.cars=teams.map((spec,i)=>{
   let s=i?1:-1,b=w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(s*1.32,0,-s*.8)
    .enabledTranslations(true,false,true).enabledRotations(false,true,false).setRotation(rot(Math.PI*i)).setCcdEnabled(true))
   let half=spec.width/2000, rake=half*.249, rear=spec.length/1000-.122-rake, width=spec.body/1000
   w.createCollider(box((.097-rear)/2,.052,0,rear+.097,.093,width).setMass(spec.mass).setFriction(.35),b)
   for(let j of [-1,1]) w.createCollider(box(.122+rake/2,.0125,j*half/2,.009,.019,Math.hypot(half,rake)+.001)
    .setRotation(rot(j*.244)).setMass(.001).setFriction(.32),b)
   return {b,spec,pwm:[0,0],enc:[0,0],rpm:[0,0],rng:random(seed+i+70),path:[]}
  })
 }
 snap(){
  return {t:this.tick/120,cars:this.cars.map(c=>pos(c.b)),ps:this.disks.map(({b,id})=>[...pos(b),id,b.translation().y*1000])}
 }
 step(fault='',stop=false){
  for(let [i,c] of this.cars.entries()){
   const b=c.b,a=yaw(b),co=Math.cos(a),si=Math.sin(a),v=b.linvel(),m=c.spec.mass
   const jam=fault=='stall'&&!i
   for(let j=0;j<2;j++){
    let cmd=stop||jam?0:clamp(c.pwm[j],-60,60)*c.spec.speed/100000
    c.rpm[j]+=(cmd-c.rpm[j])*(stop||!cmd?.47:.21)
    c.enc[j]+=c.rpm[j]*1000/120
   }
   let [l,r]=c.rpm, forward=v.x*co-v.z*si, side=v.x*si+v.z*co
   let acc=clamp(((l+r)/2-forward)*.38,-.037,.037)*m
   let grip=clamp(-side*.65,-.048,.048)*m
   let spin=clamp(((r-l)*1000/c.spec.track-b.angvel().y)*.4,-.63,.63)
   b.applyImpulse(V(acc*co+grip*si,0,-acc*si+grip*co),true)
   b.applyTorqueImpulse(V(0,spin*b.principalInertia().y,0),true)
  }
  this.w.step()
  this.tick++
 }
 move(id,x,y){
  if(Math.abs(x)>266.5||Math.abs(y)>266.5||this.disks.some(({b},j)=>j!=id&&Math.hypot(pos(b)[0]-x,pos(b)[1]-y)<67.2))return
  this.disks[id].b.setTranslation(V(x/1000,.0085,-y/1000),true)
 }
}
const pitch=32*rad,d=183,f=240/Math.tan(35*rad),s=Math.sin(pitch),c=Math.cos(pitch),base=50
export const H=[0,base*c-d*s,base*(f*s-240*c)+d*(f*c+240*s),-d,0,d*320,0,c,f*s-240*c]
export function observe(frame,i,car,noise,fault){
 const [x,y,h]=frame.cars[i], [u,v,g]=frame.cars[1-i],a=h*rad,co=Math.cos(a),si=Math.sin(a)
 const scan=[],boxes=[],pieces=[],rng=car.rng
 const C=Math.cos(g*rad),S=Math.sin(g*rad),ox=(x-u)*C+(y-v)*S,oy=(y-v)*C-(x-u)*S
 let opponent=null
 for(let j=0;j<360;j++){
  let X=Math.cos(a-j*rad)||1e-9,Y=Math.sin(a-j*rad)||1e-9
  let range=Math.min((Math.sign(X)*1500-x)/X,(Math.sign(Y)*1000-y)/Y)
  let rx=(X*C+Y*S)||1e-9,ry=(Y*C-X*S)||1e-9
  let near=Math.max(-ox/rx-105/Math.abs(rx),-oy/ry-90/Math.abs(ry))
  if(near>0&&near<range&&near<Math.min(-ox/rx+105/Math.abs(rx),-oy/ry+90/Math.abs(ry))){
   range=near
   if(!opponent||near<opponent[1])opponent=[wrap(j),Math.round(near)]
  }
  scan.push(Math.round(range+(rng()-.5)*noise*2))
 }
 if(fault!='blind')for(let [px,py,_,id,height] of frame.ps){
  let X=(px-x)*co+(py-y)*si-base,L=(py-y)*co-(px-x)*si
  let depth=X*c+d*s
  if(X<20||X>1750||height>12)continue
  const dx=px-x,dy=py-y,len=Math.hypot(dx,dy),q=((u-x)*dx+(v-y)*dy)/len
  if(q>0&&q<len&&Math.abs((u-x)*dy-(v-y)*dx)<95*len)continue
  let U=320-f*L/depth,V=240+f*(d*c-X*s)/depth,rx=33.5*f/depth,ry=rx*(d/depth+.22)
  if(U<0||U>=640||V<0||V>=480||rx<6)continue
  const e=(rng()-.5)*noise*.24
  boxes.push([Math.max(0,U-rx+e),Math.max(0,V-ry),Math.min(639,U+rx+e),Math.min(479,V+ry),.96,id])
  pieces.push({x:Math.round(px+e),y:Math.round(py-e),value:values[id],own:(id<7)==!!i,id})
 }
 pieces.sort((p,b)=>Math.hypot(p.x-x,p.y-y)-Math.hypot(b.x-x,b.y-y))
 return {scan,boxes,pieces,opponent,pose:[x,y,h].map(Math.round),goal:[i?1300:-1300,0],time:frame.t}
}
