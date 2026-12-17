// Build an isolated web copy. Leave both original PC entry points untouched.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),z=require('zlib'),es=require('esbuild')
process.chdir(__dirname)
const rt=process.env.OPTO_WEB_ASSETS ? path.resolve(process.env.OPTO_WEB_ASSETS)+'/' : null
const dir=path.resolve('dist'),base=path.resolve('..'),project=path.resolve('../..')
const read=f=>fs.readFileSync(f,'utf8'),raw=f=>fs.readFileSync(f)
const out=(file,data)=>fs.writeFileSync(path.join(dir,file),data)
fs.mkdirSync(dir,{recursive:true})
const compress=b=>z.gzipSync(b,{level:9})
if(!rt){
 const release=JSON.parse(read('release.json'))
 for(const [name,hash] of Object.entries(release)){
  if(['guide7.json','OPTOMECH-guide.pdf','engine.js','index.html','vision.bin','vision2.bin','match.bin'].includes(name))continue
  if(crypto.createHash('sha256').update(raw(path.join(dir,name))).digest('hex')!==hash)throw Error('Restore dist asset: '+name)
 }
}else{
for(const f of ['pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip','pyodide-lock.json'])out(f,raw(rt+'package/'+f))
const pkg=JSON.parse(read(rt+'package/pyodide-lock.json')).packages.numpy
if(crypto.createHash('sha256').update(raw(rt+'numpy.whl')).digest('hex')!==pkg.sha256)throw Error('numpy checksum')
out(pkg.file_name,raw(rt+'numpy.whl'))
for(const f of ['ort.min.js','ort-wasm-simd-threaded.mjs'])out(f,raw(rt+f))
out('inference.bin',compress(raw(rt+'ort-wasm-simd-threaded.wasm')))
}
const vision=compress(raw('../../模型训练/yolov8训练/runs/detect/runs/v4_r2/weights/best.onnx'))
out('vision.bin',vision.subarray(0,6*1024*1024))
out('vision2.bin',vision.subarray(6*1024*1024))
out('match.bin',compress(raw('../验证记录/20261216/最终版-2615.json')))
if(rt)out('LICENSE.txt',[read('../第三方许可.txt'),...['pyodide','py','numpy','ort'].map(n=>n+'\n'+read(rt+n+'.license'))].join('\n\n'))
const sources={}
for(const folder of ['软件/K230端代码三芯版','软件/香橙派雷达节点','软件/无舵机版/ESP32-S3端代码']){
 for(const f of fs.readdirSync('../../'+folder).filter(f=>f.endsWith('.py'))){
  sources[folder+'/'+f]=read('../../'+folder+'/'+f)
 }
}
for(const file of ['bridge.py','policy.py'])sources['lab/'+file]=read('../'+file)
sources['lab/server.py']=read('../server.py').split('class Handler')[0]
sources['lab/project_policy.py']=read('project_policy.py')
sources['lab/server.py']=sources['lab/server.py'].replace('from policy import Policy','from project_policy import Policy')
const defs={SOURCES:JSON.stringify(sources),REVISION:JSON.stringify(read('../verified-source.txt').trim())}
const bundle=(entry,define={})=>es.buildSync({entryPoints:[entry],external:['vm'],bundle:true,minify:true,format:'iife',write:false,define,legalComments:'inline'}).outputFiles[0].text
out('engine.js',bundle('engine.js',defs))
const staging=path.resolve(base,'node_modules','.cache','opto-web')
fs.mkdirSync(staging,{recursive:true})
for(const n of ['occt-import-js.js','occt-import-js.wasm'])out(n,raw('cad/'+n))
out('CAD-LICENSE.txt',['occt-import-js 0.0.23 | https://github.com/kovacsv/occt-import-js | https://github.com/Open-Cascade-SAS/OCCT',read('cad/license.occt-import-js.txt'),read('cad/license.occt.txt')].join('\n'))
fs.writeFileSync(staging+'/calibration.js',read('calibration.js'))
fs.writeFileSync(staging+'/geometry.js',read('geometry.js'))
for(let name of ['world','pilot','scene','config','main']){
 let src=read('../src/'+name+'.js')
 if(name==='world'){
  const a=src.indexOf('   let half=spec.width'),b=src.indexOf('   return {b,spec',a)
  if(a<0||b<a)throw Error('检查碰撞体构建位置')
  src="import {hull} from './geometry'\n"+src.slice(0,a)+`   hull(spec).forEach(([x,y,z,l,h,d,r],k)=>w.createCollider(box(x,y,z,l,h,d).setRotation(rot(r)).setMass(k?.001:spec.mass).setFriction(k?.32:.35),b))
`+src.slice(b)
 }
 if(name==='scene'){
  src=src.replace("let obj=ext=='stl'?", "let obj=['step','stp'].includes(ext)?await stepObject(data):ext=='stl'?")
   .replace(' let bb=new T.Box3().setFromObject(obj)',` const wrapper=new T.Group();wrapper.add(obj);obj=wrapper
 const axis=spec.axis||0
 if(axis>=2)obj.rotateX(-Math.PI/2)
 obj.rotateOnWorldAxis(new T.Vector3(0,1,0),[0,Math.PI,0,Math.PI,-Math.PI/2,Math.PI/2][axis])
 let bb=new T.Box3().setFromObject(obj)`)
   .replace('p.add(obj);shadow',`p.userData.size=v.toArray();p.userData.unit=['step','stp'].includes(ext)?'mm':'模型单位'
 const tip=.122+hull(spec)[1][0]*2-.244
 obj.position.x+=tip-spec.length/2000;p.add(obj);shadow`)
   .replace('if(s.object)return s.object.clone()', 'if(s.object)return s.object.clone();if(s.slope!=null&&s.slope!==14)return shape(s)')
  src+='\n'+read('cad-scene.js')
 }
 if(name==='pilot'){
  src=src.replace('let worker=new Worker(URL.createObjectURL(new Blob([WORKER_CODE],{type:\'text/javascript\'})))', 'let binary=typeof src!=="string", first=true;const url=URL.createObjectURL(new Blob([binary?WASM_WORKER:WORKER_CODE],{type:"text/javascript"})),worker=new Worker(url);URL.revokeObjectURL(url)')
   .replace('worker.postMessage({src,obs})','worker.postMessage({src:binary&&!first?null:src,obs});first=false')
   .replace('JS 策略超时','策略超时，请复位')
 }
 if(name==='config'){
  src=src.replace("online=location.protocol=='http:'&&token.length==48","online=true")
  src=src.replace('  set(s)','  set(s);tools(i);bench(i,s)').replace(' let mesh',' if(files.length)orderFiles(entries);let mesh')
    .replace('for(let k in base(i))if(Object.hasOwn(d,k))out[k]=d[k]','hardware(d,out)')
    .replace("out.py=out.js=null;","if(!i)$('det').value='ideal';out.py=out.js=null;")
    .replace('Python 需完整版','请使用受限 Python 或 JS')
    .replace('自选 ONNX 限完整版甲队','自选 ONNX 限甲队')
    .replace('if(mesh)out.object=',"if(!mesh&&out.object&&out.length!==a.length)throw Error('更改车长时请一并重新选择整车模型');if(mesh)out.object=")
  src=src.replace(' check(out,i)'," out.wire=input.readLink();if(out.wire&&out.engine!=='custom')throw Error('虚拟链路需采用或导入一份轮速策略');check(out,i)")
  src=src.replace('out[ext]=str()', 'out[ext]=b.project||str()')
  src=src.replace('.py,.js,.onnx','.py,.js,.wasm,.onnx')
    .replace("else if(ext=='onnx')",`else if(ext=='wasm'){
      if(b.length>1e6||!WebAssembly.validate(b))throw Error('无效 WASM 或超过 1 MB')
      out.py=null;out.js=b.slice();out.engine='custom';if(!i)$('det').value='ideal'
    }else if(ext=='onnx')`)
  src=src.replace('bench(i,s)','bench(i,s);design(i,s)').replace('.zip,.json,.stl','.zip,.json,.step,.stp,.stl')
   .replace("['glb','gltf','stl','obj']","['step','stp','glb','gltf','stl','obj']")
   .replace('let mesh','Object.assign(out,input.design());let mesh')
   .replace('out.length!==a.length','(out.length!==a.length||out.axis!==(a.axis??0)||out.slope!==(a.slope??14))')
   .replace('更改车长时','更改车长、朝向或推板角时')
  src+='\n'+read('team-tools.js')+'\n'+read('cad-ui.js')

 }
 if(name==='main'){
  src=src.replace('const publicTeam=a=>Object.fromEntries(Object.keys(base(0)).map(k=>[k,a[k]]))','const publicTeam=a=>({...Object.fromEntries(Object.keys(base(0)).map(k=>[k,a[k]])),axis:a.axis,slope:a.slope})')
  src=src.replace('c.vm.run(o).then(pwm=>handle(i,{pwm,boxes:o.boxes}))','c.vm.run({...o,pulses:c.enc.map(x=>Math.round(x*(a.counts||1320)/(Math.PI*(a.diameter||65))))}).then(result=>handle(i,{...(Array.isArray(result)?{pwm:result}:result),boxes:o.boxes}))')
   .replace('axis:a.axis,slope:a.slope','axis:a.axis,slope:a.slope,diameter:a.diameter,counts:a.counts')
   .replace("let t=tele[i],state=v.state||'CUSTOM'", "let t=tele[i],state=v.state||v.io?.family||'CUSTOM';if(v.io&&Math.round(frame.t*1000)%500===0)log('SYS',v.io.family+' PWM '+v.io.raw.join('/')+' · ENC '+v.io.enc.join('/')+' · 输出 '+c.pwm.map(n=>n.toFixed(1)).join('/')+'%',i)")
  src=src.replace(' c.pwm=v.pwm.map',' transmit(c,i,v);c.pwm=v.pwm.map')
  src=src.slice(0,src.indexOf('async function api('))+read('web.js')+'\n'+src.slice(src.indexOf('function log('))
  src=src.slice(0,src.indexOf(' if(online)setInterval'))+'}\nmain().catch(fail)\n'
  src=src.replace(" await reset()\n $('loading')"," try{await reset()}catch(err){await reset(+$('seed').value,false,[{...base(0),engine:'mix'},base(1)]);message(Error('实算未加载，已切换轻量模式。'+err.message))}\n $('loading')")
   .replace('ONNX 需要完整版且甲队选择三端工程源码','ONNX 需要甲队选择三端工程源码')
   .replace("view=new View($('scene'));bind()","view=new View($('scene'));bind();bindWeb()")
   .replace("log('SYS',(online?", "log('SYS',(teams.some(a=>a.engine==='project')?")
   .replace('便携演示 · 本地近似控制','浏览器直驱')
   .replace("put('rev',online?'SRC  '+hash:'OFFLINE  /  近似控制')", "put('rev',runningPython?'SRC  '+hash:'WEB  /  近似控制');put('link',runningPython?'浏览器 · Python':'浏览器 · 轻量');put('webEngine',teams[0].engine==='project'?'轻量演示':'三端实算')")
   .replace('选择工程源码控制器查看真实链路。','点击上方「三端实算」或「工程回放」查看通信。')
   .replace("if(archive)return","if(archive)return")
   .replace("put('rev','REPLAY", "put('webEngine','三端实算');put('rev','REPLAY")
   .replace("const meta=await api('reset'", "const meta=await api('reset'")
   .replace("if(online){\n  const meta", "if(online){\n  const meta")
 }
 fs.writeFileSync(staging+'/'+name+'.js',require('./stage7.cjs')(name,src,read))
}
const b64=f=>JSON.stringify(raw('../../小车建模推板/'+f).toString('base64'))
const sdk=require('fflate').zipSync(Object.fromEntries(['robot.h','main.c','main.cpp','build.py','README.md','demo-c.wasm','demo-cpp.wasm','board.h','stm32.c','esp32.cpp','stm32.wasm','esp32.wasm'].map(n=>[n,raw('sdk/'+n)])))
fs.writeFileSync('OPTOMECH-SDK.zip',sdk)
const define={STM_PACK:JSON.stringify(raw('stm32-team.zip').toString('base64')),ESP_PACK:JSON.stringify(raw('esp32-team.zip').toString('base64')),SDK_DATA:JSON.stringify(Buffer.from(sdk).toString('base64')),WASM_WORKER:JSON.stringify(read('wasm-worker.js')),TEAM_SAMPLES:JSON.stringify(require("./samples.cjs")),WORKER_CODE:JSON.stringify(bundle('../src/worker.js')),STL288:b64('差速推板-288mm加宽版/浅V推板-288.STL'),STL144:b64('差速推板/浅V推板.STL')}
const js=es.buildSync({entryPoints:[staging+'/main.js'],nodePaths:[base+'/node_modules'],external:['vm'],bundle:true,minify:true,format:'iife',write:false,define,legalComments:'inline'}).outputFiles[0].text
let page=read('../src/index.html').replace('__LOCAL_TOKEN__','WEB')
 .replace('<title>','<meta name="description" content="W288 光电象棋车 3D 对抗，支持随机布阵、三端通信、回放与队伍实验。"><title>')
 .replace('<button id="setup"', '<button id="levels">接入指南</button><button id="webEngine">三端实算</button><button id="loadExample">工程回放</button><button id="manual">使用说明</button><button id="setup"')
 .replace('现阶段演示','比赛仿真').replace('现阶段组合通信演示','组合通信')
 .replace('<div id="toast"',read('extra.html')+'<div id="toast"')
 .replace('>实验配置</button>','>队伍导入 / 配置</button>').replace('>实验配置<span','>队伍与实验配置<span')
 .replace('<section id="teams">','<div class="kitintro">必填项已预填，默认车无需文件。<button type="button" class="open7">红框图解</button><button type="button" id="kitHelp">说明与模板 ↓</button></div><section id="teams">')
 .replace('STYLES',()=>read('../src/style.css')+'\n'+read('web.css'))
 .replace('APP_CODE',()=>js.replace(/<\/script/gi,'<\\/script'))
out('index.html',page)
console.log('Web bundle',fs.readdirSync(dir).map(f=>f+' '+Math.round(fs.statSync(dir+'/'+f).size/1024)+' KB'))
