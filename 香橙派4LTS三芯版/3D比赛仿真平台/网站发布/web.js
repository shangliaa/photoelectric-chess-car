import {gunzipSync} from 'fflate'
let engine=null, serial=0, runningPython=false
const pending=new Map()
function rejectWorker(err){
 engine?.terminate()
 engine=null
 for(const p of pending.values()){clearTimeout(p.timer);p.reject(err)}
 pending.clear()
}
async function api(op,input={}){
 if(op==='reset'){
  runningPython=input.teams.some(t=>t.engine==='project'||t.py)
  if(!runningPython){rejectWorker(Error('模拟已重置'));return {id:'local',hash:'WEB'}}
 }
 if(!engine){
  engine=new Worker(new URL('engine.js',document.baseURI))
  engine.onerror=e=>rejectWorker(Error(e.message||'引擎加载失败，请检查网络'))
  engine.onmessage=({data:d})=>{
   let entry=pending.get(d.id)
   if(!entry)return
   clearTimeout(entry.timer);pending.delete(d.id)
   if(d.error){console.error(d.error);entry.reject(Error(d.error.trim().split('\n').at(-1)))}
   else entry.resolve(d.result)
  }
 }
 if(op==='reset'){
  $('waitEngine').textContent=cfg.det==='onnx'?'正在加载三端引擎与视觉模型…':'正在加载三端 Python 引擎…'
  $('waitEngine').showModal()
 }
 try{
  return await new Promise((resolve,reject)=>{
   const id=++serial
   const timer=setTimeout(()=>rejectWorker(Error('引擎响应超时，可复位后重试')),op==='reset'?150000:30000)
   pending.set(id,{resolve,reject,timer});engine.postMessage({id,op,input,onnx:cfg.det==='onnx'})
  })
 }finally{if(op==='reset')$('waitEngine').close()}
}
function bindWeb(){
 const samples=TEAM_SAMPLES
 for(const b of document.querySelectorAll('[data-sample]'))b.onclick=()=>download(b.dataset.sample,samples[b.dataset.sample],'text/plain;charset=utf-8')
 $('kitHelp').onclick=()=>{$('toTeams').hidden=true;$('readme').showModal()}
 $('toTeams').onclick=()=>{$('readme').close();$('setup').click()}

 $('waitEngine').oncancel=e=>e.preventDefault()
 click('manual',async()=>{await pause();$('toTeams').hidden=false;$('readme').showModal()})
 click('loadExample',async()=>{
  await pause()
  $('readme').close()
  $('waitEngine').textContent='正在读取 120 秒工程回放…'
  $('waitEngine').showModal()
  try{
   const r=await fetch('./match.bin')
   if(!r.ok)throw Error('回放文件加载失败')
   const raw=gunzipSync(new Uint8Array(await r.arrayBuffer()))
   await $('load').onchange({target:{files:[new File([raw],'2615.json')]}})
   if(!imported)throw Error('回放数据不可用')
   $('a').click();$('bus').click();$('seek').value=200;$('seek').dispatchEvent(new Event('input'))
   put('link','工程记录 · 回放')
   play(true)
  }finally{$('waitEngine').close()}
 })
 click('webEngine',async()=>{
  await pause()
  if((frame.t&&!imported&&!done||teams.some(t=>t.files))&&!confirm('此快捷切换会恢复双方默认车辆和策略，清空导入并重开。继续吗？'))return
  let real=teams[0].engine!=='project'||imported
  $('det').value='ideal';$('cal').value='virtual';$('fault').value=''
  const next=[{...base(0),engine:real?'project':'mix'},base(1)]
  try{await reset(+$('seed').value,false,next);if(real)$('bus').click();else $('arena').click()}
  catch(e){await reset(+$('seed').value,false,[{...base(0),engine:'mix'},base(1)]);throw e}
 })
 $('webEngine').title='切换三端工程和轻量演示，按当前种子重新开始'
}
