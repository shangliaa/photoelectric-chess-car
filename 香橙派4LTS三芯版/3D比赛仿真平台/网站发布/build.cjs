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
  if(['engine.js','index.html','vision.bin','vision2.bin','match.bin'].includes(name))continue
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
const defs={SOURCES:JSON.stringify(sources),REVISION:JSON.stringify(read('../verified-source.txt').trim())}
const bundle=(entry,define={})=>es.buildSync({entryPoints:[entry],external:['vm'],bundle:true,minify:true,format:'iife',write:false,define,legalComments:'inline'}).outputFiles[0].text
out('engine.js',bundle('engine.js',defs))
const staging=path.resolve(base,'node_modules','.cache','opto-web')
fs.mkdirSync(staging,{recursive:true})
for(let name of ['world','pilot','scene','config','main']){
 let src=read('../src/'+name+'.js')
 if(name==='config'){
  src=src.replace("online=location.protocol=='http:'&&token.length==48","online=true")
  src=src.replace('  set(s)','  set(s);tools(i)').replace(' let mesh',' if(files.length)orderFiles(entries);let mesh')
    .replace('for(let k in base(i))if(Object.hasOwn(d,k))out[k]=d[k]','hardware(d,out)')
    .replace("out.py=out.js=null;","if(!i)$('det').value='ideal';out.py=out.js=null;")
    .replace('Python 需完整版','请使用受限 Python 或 JS')
    .replace('自选 ONNX 限完整版甲队','自选 ONNX 限甲队')
    .replace('if(mesh)out.object=',"if(!mesh&&out.object&&out.length!==a.length)throw Error('更改车长时请一并重新选择整车模型');if(mesh)out.object=")
  src+='\n'+read('team-tools.js')

 }
 if(name==='main'){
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
 fs.writeFileSync(staging+'/'+name+'.js',src)
}
const b64=f=>JSON.stringify(raw('../../小车建模推板/'+f).toString('base64'))
const define={TEAM_SAMPLES:JSON.stringify(require("./samples.cjs")),WORKER_CODE:JSON.stringify(bundle('../src/worker.js')),STL288:b64('差速推板-288mm加宽版/浅V推板-288.STL'),STL144:b64('差速推板/浅V推板.STL')}
const js=es.buildSync({entryPoints:[staging+'/main.js'],nodePaths:[base+'/node_modules'],external:['vm'],bundle:true,minify:true,format:'iife',write:false,define,legalComments:'inline'}).outputFiles[0].text
let page=read('../src/index.html').replace('__LOCAL_TOKEN__','WEB')
 .replace('<title>','<meta name="description" content="W288 光电象棋车 3D 对抗，支持随机布阵、三端通信、回放与队伍实验。"><title>')
 .replace('<button id="setup"', '<button id="webEngine">三端实算</button><button id="loadExample">工程回放</button><button id="manual">使用说明</button><button id="setup"')
 .replace('现阶段演示','比赛仿真').replace('现阶段组合通信演示','组合通信')
 .replace('<div id="toast"',read('extra.html')+'<div id="toast"')
 .replace('>实验配置</button>','>队伍导入 / 配置</button>').replace('>实验配置<span','>队伍与实验配置<span')
 .replace('<section id="teams">','<div class="kitintro">不导入时使用工程车和随机对手。<button type="button" id="kitHelp">说明与模板 ↓</button></div><section id="teams">')
 .replace('STYLES',()=>read('../src/style.css')+'\n'+read('web.css'))
 .replace('APP_CODE',()=>js.replace(/<\/script/gi,'<\\/script'))
out('index.html',page)
console.log('Web bundle',fs.readdirSync(dir).map(f=>f+' '+Math.round(fs.statSync(dir+'/'+f).size/1024)+' KB'))
