// Separate worker and Python filesystem per tab. No device or server sockets.
import {gunzipSync} from 'fflate'
const local = name=>new URL(name,self.location.href).href
let py,model,custom,boot
async function bytes(name){
  const r=await fetch(local(name))
  if(!r.ok)throw Error('无法加载 '+name)
  return new Uint8Array(await r.arrayBuffer())
}
function decode(x){return Uint8Array.from(atob(x),v=>v.charCodeAt(0))}
async function start(){
  importScripts(local('pyodide.js'))
  py=await self.loadPyodide({indexURL:local('./'),packages:['numpy']})
  for(const [name,src] of Object.entries(SOURCES)){
    const p='/opto/'+name
    py.FS.mkdirTree(p.slice(0,p.lastIndexOf('/')))
    py.FS.writeFile(p,src)
  }
  py.runPython('import sys,types,json\nsys.modules["serial"]=types.ModuleType("serial")\nsys.path.insert(0,"/opto/lab")\nimport bridge\nbridge.fingerprint=lambda: "'+REVISION+'"\nfrom server import route')
}
async function prepare(name){
  if(model&&custom===name)return
  if(!self.ort){
   importScripts(local('ort.min.js'))
   self.ort.env.wasm.numThreads=1
   const wasm=gunzipSync(await bytes('inference.bin'))
   self.ort.env.wasm.wasmPaths={mjs:local('ort-wasm-simd-threaded.mjs'),wasm:URL.createObjectURL(new Blob([wasm],{type:'application/wasm'}))}
  }
  const raw=name?decode(name):gunzipSync(new Uint8Array(await new Blob(await Promise.all([bytes('vision.bin'),bytes('vision2.bin')])).arrayBuffer()))
  const next=await self.ort.InferenceSession.create(raw,{executionProviders:['wasm']})
  if(model)await model.release()
  model=next;custom=name
}
async function infer(jpeg){
  const bitmap=await createImageBitmap(new Blob([decode(jpeg)],{type:'image/jpeg'}))
  const ctx=new OffscreenCanvas(320,320).getContext('2d')
  ctx.fillStyle='#727272';ctx.fillRect(0,0,320,320);ctx.drawImage(bitmap,0,40,320,240);bitmap.close()
  const pixels=ctx.getImageData(0,0,320,320).data,x=new Float32Array(3*102400)
  for(let k=0;k<3;k++)for(let j=0;j<102400;j++)x[k*102400+j]=pixels[4*j+k]/255
  const out=(await model.run({[model.inputNames[0]]:new self.ort.Tensor('float32',x,[1,3,320,320])}))[model.outputNames[0]]
  if(out.dims.join()!= '1,18,2100')throw Error('需要 YOLOv8 320 输入 14 类检测模型')
  const candidates=[],chosen=[],y=out.data
  for(let j=0;j<2100;j++){
    let cls=-1,score=.45
    for(let k=0;k<14;k++)if(y[(k+4)*2100+j]>score){score=y[(k+4)*2100+j];cls=k}
    if(cls<0)continue
    const a=y[j]*2,b=y[2100+j]*2-80,w=y[4200+j],h=y[6300+j]
    candidates.push([a-w,b-h,a+w,b+h,score,cls])
  }
  for(const p of candidates.sort((a,b)=>b[4]-a[4])){
    const area=q=>(q[2]-q[0])*(q[3]-q[1])
    if(chosen.some(q=>{
      const overlap=Math.max(0,Math.min(p[2],q[2])-Math.max(p[0],q[0]))*Math.max(0,Math.min(p[3],q[3])-Math.max(p[1],q[1]))
      return overlap/(area(p)+area(q)-overlap)>.45
    }))continue
    chosen.push(p)
    if(chosen.length===50)break
  }
  return chosen.map(([a,b,c,d,s,k])=>[Math.max(0,a),Math.max(0,b),Math.min(640,c),Math.min(480,d),s,k])
}
self.onmessage=async({data:{id,op,input,onnx}})=>{
 try{
  await (boot??=start())
  if(op==='reset'){
    if(onnx)await prepare(input.teams[0].model)
    for(const t of input.teams)delete t.model
  }
  if(input.data?.[0]?.img){
    input.data[0].boxes=await infer(input.data[0].img)
    delete input.data[0].img
  }
  py.globals.set('_data',JSON.stringify(input))
  py.globals.set('_op','/'+op)
  const result=py.runPython("json.dumps(route(_op,json.loads(_data)),allow_nan=False,default=float)")
  self.postMessage({id,result:JSON.parse(result)})
 }catch(e){self.postMessage({id,error:String(e)})}
}
