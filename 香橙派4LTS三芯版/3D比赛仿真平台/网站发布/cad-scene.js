import {hull} from './geometry'
async function stepObject(data){
 const url=URL.createObjectURL(new Blob([`onmessage=async({data:{base,bytes}})=>{
 try{
  importScripts(base+'occt-import-js.js')
  const api=await occtimportjs({locateFile:n=>base+n})
  const result=api.ReadStepFile(new Uint8Array(bytes),{linearUnit:'millimeter'})
  if(!result.success||!result.meshes.length)throw Error('未读到 STEP 实体')
  let total=0
  const parts=result.meshes.map(m=>{
    total+=m.index.array.length
    if(total>1800000)throw Error('超过 60 万三角面，请简化装配')
    return [new Float32Array(m.attributes.position.array),new Uint32Array(m.index.array)]
  })
  postMessage({parts},parts.flat().map(a=>a.buffer))
 }catch(e){postMessage({error:String(e)})}
}`],{type:'text/javascript'}))
 const worker=new Worker(url)
 let timer
 try{
  const parts=await new Promise((ok,bad)=>{
   worker.onmessage=e=>e.data.error?bad(Error(e.data.error)):ok(e.data.parts)
   worker.onerror=e=>bad(Error(e.message||'STEP 引擎加载失败'))
   timer=setTimeout(()=>bad(Error('STEP 转换超时，请简化模型')),60000)
   worker.postMessage({base:new URL('./',document.baseURI).href,bytes:data},[data])
  })
  const group=new T.Group(),material=new T.MeshStandardMaterial({color:0x94b4ce,side:T.DoubleSide})
  for(const [xyz,indices] of parts){
   const g=new T.BufferGeometry()
   g.setAttribute('position',new T.BufferAttribute(xyz,3));g.setIndex(new T.BufferAttribute(indices,1));g.computeVertexNormals()
   group.add(new T.Mesh(g,material))
  }
  return group
 }finally{clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url)}
}
function shape(s,wire=false){
 const group=new T.Group()
 hull(s).forEach(([x,y,z,a,b,c,r],i)=>{
  const geo=new T.BoxGeometry(a,b,c)
  const m=wire?new T.LineSegments(new T.EdgesGeometry(geo),new T.LineBasicMaterial({color:i?0xc6fa66:0x59d5ff,depthTest:false})):
   new T.Mesh(geo,new T.MeshStandardMaterial({color:i?0xc6fa66:0x527394}))
  m.position.set(x,y,z);m.rotation.y=r;m.renderOrder=wire?10:0;group.add(m)
 })
 return group
}
export function preview(host,s,obj){
 const renderer=new T.WebGLRenderer({antialias:true}), scene=new T.Scene()
 renderer.setSize(640,408,false);host.replaceChildren(renderer.domElement)
 renderer.domElement.style='width:100%;display:block;cursor:grab'
 renderer.setClearColor(0x101b28)
 const cam=new T.OrthographicCamera(-.34,.34,.217,-.217,.001,5)
 cam.position.set(.34,.38,.54)
 const ctl=new OrbitControls(cam,renderer.domElement)
 ctl.target.set(0,.06,0);ctl.update()
 scene.add(new T.HemisphereLight(0xffffff,0x90aaba,2))
 const light=new T.DirectionalLight(0xffffff,2);light.position.set(1,2,3);scene.add(light)
 scene.add(obj?obj.clone():shape(s),shape(s,true),new T.GridHelper(.6,12,0x365566,0x233747))
 const render=()=>renderer.render(scene,cam)
 ctl.addEventListener('change',render);render()
 return ()=>{ctl.dispose();renderer.dispose();renderer.forceContextLoss();host.replaceChildren()}
}
