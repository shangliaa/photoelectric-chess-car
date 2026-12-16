import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {names,rad} from './world'
const color=['#ff614f','#53baff'],vec=(x,y,z)=>new T.Vector3(x,y,z),black=0x14191d,steel=0x89959f
function texture(w,h,paint){
 let c=document.createElement('canvas');c.width=w;c.height=h
 paint(c.getContext('2d'))
 let map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map
}
function mesh(parent,geo,mat,x=0,y=0,z=0){
 let m=new T.Mesh(geo,mat.isMaterial?mat:new T.MeshStandardMaterial({color:mat,roughness:.65,metalness:.16}))
 m.position.set(x,y,z);parent.add(m);return m
}
function box(p,col,x,y,z,a,b,c){return mesh(p,new T.BoxGeometry(a,b,c),col,x,y,z)}
function cyl(p,col,x,y,z,r,h,n=32){return mesh(p,new T.CylinderGeometry(r,r,h,n),col,x,y,z)}
function print(p,x,y,z,w,h,map,alpha=false){
 const m=mesh(p,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,transparent:alpha,depthWrite:!alpha}),x,y,z)
 m.rotation.x=-Math.PI/2;return m
}
function mat(c){
 c.fillStyle='#313e46';c.fillRect(0,0,3000,2000)
 function line(x,y,X,Y,col,w=2,dash=[]){
  c.strokeStyle=col;c.lineWidth=w;c.setLineDash(dash);c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
 }
 c.textAlign='center';c.textBaseline='middle'
 for(let j=0;j<=3000;j+=100){
  const col=j%500?'#404e57':'#51616b'
  line(j,0,j,2000,col)
  line(0,j,3000,j,col)
 }
 for(let x=100;x<3000;x+=100)for(let y=100;y<2000;y+=100)if(!(x%500||y%500)){
  line(x-10,y,x+10,y,'#92a1a8',3);line(x,y-10,x,y+10,'#92a1a8',3)
 }
 line(1500,0,1500,2000,'#afc1c8',4,[16,18])
 line(0,1000,3000,1000,'#869ba8',3,[16,18])
 c.fillStyle='#91abbc16';c.fillRect(1200,700,600,600)
 c.setLineDash([25,15]);c.lineWidth=5;c.strokeStyle='#d5e2e5';c.strokeRect(1200,700,600,600)
 c.setLineDash([])
 for(let j=0;j<2;j++){
  c.save()
  if(j){c.translate(3000,2000);c.rotate(Math.PI)}
  let col=color[j]
  c.strokeStyle=col;c.fillStyle=col+'33';c.fillRect(0,700,400,600);c.lineWidth=7;c.strokeRect(0,700,400,600)
  for(let y=712;y<1290;y+=32)line(0,y+18,38,y-1,col,7)
  c.save();if(j){c.translate(424,2000);c.rotate(Math.PI)}
  c.fillStyle=col;c.font='bold 136px Arial';c.fillText(j?'B':'A',213,978)
  c.font='bold 32px Arial';c.fillText('G O A L',212,1075);c.restore()
  c.fillStyle=col+'20';c.fillRect(50,1650,300,300);c.lineWidth=4;c.strokeRect(50,1650,300,300)
  c.fillStyle=col;c.font='bold 30px Arial';c.fillText('START   ››',477,1800)
  for(let z of [750,2250]){
   for(let k=0;k<3;k++){
    let x=z+38*k
    line(x,94,x+25,118,'#718791',6);line(x+25,118,x,142,'#718791',6)
   }
  }
  c.restore()
 }
 for(let j=0;j<2;j++){
  c.save()
  if(j){c.translate(3000,2000);c.rotate(Math.PI)}
  line(0,15,3000,15,'#9aafb8',3);line(15,15,15,2000,'#9aafb8',3)
  for(let k=0;k<3000;k+=25){
   let h=k%100?25:42
   line(k,15,k,h,'#a0b0b9',2);line(15,k,h,k,'#a0b0b9',2)
  }
  c.restore()
 }
}
function flatten(group){
 const parts={}
 group.updateMatrixWorld(true)
 for(let m of group.children){
  if(!m.isMesh||m.material.map||m.material.transparent)continue
  let key=m.material.color.getHex()
  let g=m.geometry.index?m.geometry.toNonIndexed():m.geometry
  g.applyMatrix4(m.matrix);g.deleteAttribute('uv');g.deleteAttribute('color')
  ;(parts[key]??=[]).push(g)
 }
 for(let m of [...group.children])if(m.isMesh&&!m.material.map&&!m.material.transparent)group.remove(m)
 for(let k in parts)mesh(group,mergeGeometries(parts[k]),Number(k))
}
function arena(scene){
 let base=new T.Group();scene.add(base)
 box(base,0x151d23,0,-.044,0,3.1,.085,2.1)
 print(base,0,0,0,3,2,texture(3000,2000,mat))
 for(let s of [-1,1])for(let j=0;j<2;j++){
   let x=j?1.52*s:0,z=j?0:s*1.02,w=j?.04:3.08,d=j?2:.04
   box(base,0x73828c,x,.009,z,w,.022,d)
   box(base,0x212c32,x,.021,z,w*.99,.006,d*.99)
   box(base,new T.MeshBasicMaterial({color:0xa2bcc8,transparent:true,opacity:.054,depthWrite:false}),x,.15,z,w,.3,d)
   for(let i=-(j?5:7);i<=(j?5:7);i++){
    let y=i*.2
    cyl(base,steel,j?x:y,.026,j?y:z,.005,.003,8)
   }
   for(let side of [-1,1]){
    let t=side*(j?.84:1.34)
    for(let k=0;k<5;k++)box(base,0xffc451,j?x:t+k*.028*side,.025,j?t+k*.028*side:z,j?.028:.014,.003,j?.014:.028).rotation.y=-.4
   }
 }
 for(let x of [-1.52,1.52])for(let z of [-1.02,1.02]){
  box(base,0x5a6770,x,.04,z,.056,.09,.056);box(base,black,x,.087,z,.047,.005,.047)
  cyl(base,steel,x,.091,z,.009,.004,6)
 }
 flatten(base)
 const grid=new T.GridHelper(12,120,0x354047,0x354047);grid.material.transparent=true;grid.material.opacity=.25;grid.position.y=-.097;scene.add(grid)
}
const disks={},shades={}
function shadow(p,w,h){
 const map=shades.map??=texture(128,128,c=>{
  let g=c.createRadialGradient(64,64,0,64,64,64);g.addColorStop(0,'#000e');g.addColorStop(.64,'#000a');g.addColorStop(1,'#0000');c.fillStyle=g;c.fillRect(0,0,128,128)
 })
 print(p,0,.00035,0,w,h,map,true)
}
function disk(id){
 if(!disks[id]){
  const p=new T.Group()
  const top=texture(160,160,c=>{
    c.fillStyle='#171a1c';c.fillRect(0,0,160,160)
    c.strokeStyle=c.fillStyle=id<7?'#fff6e2':'#ff5545'
    for(let r of [73,65]){c.beginPath();c.arc(80,80,r,0,7);c.lineWidth=r==73?4:2;c.stroke()}
    c.textAlign='center';c.textBaseline='middle';c.font='bold 95px KaiTi,SimSun,serif';c.fillText(names[id],80,87)
  })
  cyl(p,black,0,.0085,0,.0335,.017)
  const m=mesh(p,new T.CircleGeometry(.0326,40),new T.MeshBasicMaterial({map:top}),0,.0171,0)
  m.rotation.x=-Math.PI/2
  shadow(p,.093,.093);disks[id]=p
 }
 return disks[id].clone()
}
const blades={}
function robot(i,spec){
 let p=new T.Group(),col=color[i], brass=0xf4ae3a
 shadow(p,.39,.30)
 box(p,black,-.009,.038,0,.206,.019,.128)
 box(p,steel,-.009,.047,0,.202,.004,.126)
 for(let j of [-1,1]){
  let z=j*spec.track/2000
  function wheel(m,z,r,t){cyl(p,m,0,.0325,z,r,t).rotation.x=Math.PI/2}
  wheel(0x090b0d,z,.0325,.021)
  wheel(steel,z+j*.011,.022,.004);wheel(brass,z+j*.014,.012,.004)
  for(let k=0;k<18;k++){
   let a=k*Math.PI/9
   box(p,0x272a2c,.0325*Math.sin(a),.0325+.0325*Math.cos(a),z,.006,.003,.023).rotation.z=-a
  }
  for(let x of [-.093,.076]){
   cyl(p,brass,x,.066,j*.052,.004,.041,8)
   cyl(p,steel,x,.092,j*.052,.004,.006,8)
  }
  box(p,col,-.004,.076,j*.063,.176,.022,.006)
 }
 box(p,black,-.01,.085,0,.194,.009,.119)
 box(p,col,-.01,.090,0,.19,.003,.116)
 box(p,0x20282e,-.009,.093,0,.171,.004,.081)
 for(let k=0;k<6;k++)box(p,steel,-.086+k*.006,.097,0,.003,.006,.068)
 cyl(p,black,-.01,.11,0,.037,.028)
 cyl(p,col,-.01,.124,0,.036,.006)
 cyl(p,black,-.01,.13,0,.033,.01)
 cyl(p,steel,-.01,.136,0,.024,.003)
 box(p,black,.052,.143,0,.013,.111,.028)
 box(p,col,.052,.197,0,.025,.027,.058)
 cyl(p,black,.069,.197,0,.012,.018).rotation.z=Math.PI/2
 cyl(p,0x285471,.08,.197,0,.009,.005).rotation.z=Math.PI/2
 let width=spec.width
 if(!blades[width]){
  let data=width==288?STL288:STL144
  let g=new STLLoader().parse(Uint8Array.from(atob(data),v=>v.charCodeAt(0)).buffer)
  g.computeBoundingBox();let {min,max}=g.boundingBox
  g.translate(-(max.x+min.x)/2,3-min.y,11).rotateY(Math.PI/2).scale(.001,.001,.001)
  blades[width]=g
 }
 mesh(p,blades[width].clone(),col)
 flatten(p)
 return p
}
export async function importModel(ext,data,spec){
 const manager=new T.LoadingManager()
 manager.setURLModifier(url=>{if(!/^(blob:|data:)/.test(url))throw Error('请内嵌外部资源');return url})
 let obj=ext=='stl'?new T.Mesh(new STLLoader().parse(data),new T.MeshStandardMaterial({color:steel})):
 ext=='obj'?new OBJLoader().parse(new TextDecoder().decode(data)):(await new GLTFLoader(manager).parseAsync(data,'')).scene
 let bb=new T.Box3().setFromObject(obj),v=bb.getSize(vec()),mid=bb.getCenter(vec())
 let k=spec.length/1000/v.x
 if(!(k>0&&isFinite(k))||v.y*k>.6||v.z*k>.6)throw Error('请使用 +X 朝前、+Y 向上的整车模型')
 obj.scale.multiplyScalar(k);obj.position.sub(vec(mid.x,bb.min.y,mid.z).multiplyScalar(k))
 let p=new T.Group();p.add(obj);shadow(p,.35,.33);return p
}
export class View{
 constructor(host){
  const r=this.r=new T.WebGLRenderer({antialias:true,alpha:true})
  host.appendChild(r.domElement);this.host=host
  this.scene=new T.Scene()
  let light=new T.DirectionalLight(0xfffaf4,2.38)
  light.position.set(-2,6,4)
  this.scene.add(new T.HemisphereLight(0xf1faff,0x697885,2.05),light)
  arena(this.scene)
  this.cam=new T.OrthographicCamera(-2,2,1,-1,.01,60)
  this.eye=new T.PerspectiveCamera(70,4/3,.012,10)
  this.controls=new OrbitControls(this.cam,r.domElement)
  this.controls.maxPolarAngle=Math.PI*.48;this.controls.minZoom=.6;this.controls.maxZoom=12
  this.mode='orbit';this.home('orbit')
  this.extra=new T.Group();this.scene.add(this.extra)
  this.size()
  new ResizeObserver(()=>this.size()).observe(host)
 }
 size(){
  let w=this.host.clientWidth,h=this.host.clientHeight
  this.r.setSize(w,h)
  let s=Math.max(3.6,2.18*w/h)/2
  Object.assign(this.cam,{left:-s,right:s,top:s*h/w,bottom:-s*h/w})
  this.cam.updateProjectionMatrix()
 }
 home(mode){
  this.mode=mode;this.controls.enabled=mode=='orbit'||mode=='top'
  this.controls.target.set(0,0,0);this.cam.zoom=mode=="top"?.84:1
  this.cam.position.set(...(mode=='top'?[0,7,.0001]:[.88,5.3,5.2]))
  this.controls.update();this.cam.updateProjectionMatrix()
 }
 set(teams,ps){
  for(let p of [...(this.bots||[]),...(this.pawns||[])])this.scene.remove(p)
  this.stock??=new Map()
  this.bots=teams.map((s,i)=>{
   if(s.object)return s.object.clone()
   let key=[i,s.width,s.track].join('/')
   if(!this.stock.has(key))this.stock.set(key,robot(i,s))
   return this.stock.get(key)
  })
  this.pawns=ps.map(p=>disk(p[3]));this.scene.add(...this.bots,...this.pawns)
 }
 place(frame){
  const put=(m,[x,y,a,id,h])=>{m.position.set(x/1000,h?(h-8.5)/1000:0,-y/1000);m.rotation.y=a*rad}
  frame.cars.forEach((p,i)=>put(this.bots[i],p));frame.ps.forEach((p,i)=>put(this.pawns[i],p))
 }
 aim(frame,i){
  const [x,y,h]=frame.cars[i],a=h*rad,c=Math.cos(a),s=Math.sin(a)
  const eye=this.eye;eye.position.set(x/1000+c*.05,.20,-y/1000-s*.05)
  eye.lookAt(eye.position.clone().add(vec(c,-Math.tan(32*rad),-s)))
 }
 capture(frame,i,canvas){
  this.place(frame);this.aim(frame,i)
  let r=this.r,el=r.domElement
  this.extra.visible=false;this.bots[i].visible=false
  let w=Math.min(640,el.width,el.height*4/3)|0,h=Math.floor(w*.75)
  r.setViewport(0,0,w,h);r.render(this.scene,this.eye)
  let ctx=canvas.getContext('2d')
  ctx.fillStyle='#182128';ctx.fillRect(0,0,640,480)
  ctx.drawImage(el,0,el.height-h,w,h,0,0,640,480)
  r.setViewport(0,0,el.width,el.height);this.extra.visible=true;this.bots[i].visible=true
 }
 draw(frame,tele,paths,opt){
  this.place(frame)
  let ex=this.extra
  for(let m of ex.children){m.material.dispose();m.geometry.dispose()}
  ex.clear()
  const line=(ps,col,h=.004)=>{
   let g=new T.BufferGeometry().setFromPoints(ps.map(p=>vec(p[0]/1000,h,-p[1]/1000)))
   ex.add(new T.Line(g,new T.LineBasicMaterial({color:col,transparent:true,opacity:.85})))
  }
  frame.cars.forEach(([x,y,a],i)=>{
   if(opt.trails&&paths[i].length>1)line(paths[i],color[i])
   if(opt.sensors){
    let p=[x,y],edges=[-42,42].map(b=>[x+740*Math.cos((a+b)*rad),y+740*Math.sin((a+b)*rad)])
    line([p,edges[0],edges[1],p],color[i])
   }
   let t=tele[i]?.target
   if(t&&opt.trails){
    line([[x,y],...(tele[i].pre?[tele[i].pre]:[]),t],color[i],.021)
    line(Array.from({length:33},(_,k)=>[t[0]+46*Math.sin(k*Math.PI/16),t[1]+46*Math.cos(k*Math.PI/16)]),color[i],.022)
   }
  })
  const mode=this.mode,i=opt.i
  if(opt.comm&&mode!='eye'&&tele[i]?.scan){
   const t=tele[i],[x,y,h]=t.pose||frame.cars[i]
   let pts=t.scan.map((d,j)=>vec((x+d*Math.cos((h-j)*rad))/1000,.049,-(y+d*Math.sin((h-j)*rad))/1000))
   ex.add(new T.Points(new T.BufferGeometry().setFromPoints(pts),new T.PointsMaterial({color:0x8aefcc,size:2.8,sizeAttenuation:false})))
   for(let j=0;j<360;j+=30)line([[x,y],[pts[j].x*1000,-pts[j].z*1000]],'#517b77',.012)
  }
  if(mode=='follow'){
   let [x,y,h]=frame.cars[i],a=h*rad
   this.cam.position.set(x/1000-2*Math.cos(a),2,-y/1000+2*Math.sin(a));this.cam.lookAt(x/1000,0,-y/1000)
   this.cam.zoom=1.8;this.cam.updateProjectionMatrix()
  }
  if(mode=='eye'){this.aim(frame,i);this.bots[i].visible=false;this.eye.aspect=this.host.clientWidth/this.host.clientHeight;this.eye.updateProjectionMatrix()}
  this.r.render(this.scene,mode=='eye'?this.eye:this.cam)
  this.bots[i].visible=true;this.eye.aspect=4/3;this.eye.updateProjectionMatrix()
 }
 pick(e){
  let b=this.host.getBoundingClientRect(),ray=new T.Raycaster()
  ray.setFromCamera(new T.Vector2((e.clientX-b.left)*2/b.width-1,1-(e.clientY-b.top)*2/b.height),this.cam)
  let v=ray.ray.intersectPlane(new T.Plane(vec(0,1,0),-.01),vec())
  return v?[v.x*1000,-v.z*1000]:[1e6,1e6]
 }
}
