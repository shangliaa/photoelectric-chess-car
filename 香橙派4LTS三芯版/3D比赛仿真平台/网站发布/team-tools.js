const presets=[
 ['工程车 · W288',1.65,148,288,950,270.4,153],
 ['紧凑差速 · W144',1.1,120,144,750,235,140],
 ['宽体差速 · W288',2.1,185,288,1100,290,205]
]
const dims=['mass','track','width','speed','length','body']
function tools(i){
 mountVehicle(i)
 const input=$('team'+i),item=input.parentElement
 const box=document.createElement('div')
 box.className='kit'
 box.innerHTML='<label>硬件预设<select><option value="">手动配置 / 文件导入</option>'+presets.map(([n],j)=>'<option value="'+j+'">'+n+'</option>').join('')+'</select></label><button type="button">导出硬件</button>'
 item.insertBefore(box,input)
 const select=box.querySelector('select')
 select.onchange=()=>{if(select.value!=='')dims.forEach((k,j)=>$(k+i).value=presets[+select.value][j+1])}
 for(let k of dims)$(k+i).addEventListener('input',()=>select.value='')
 box.querySelector('button').onclick=()=>{
   const d={name:$('name'+i).value,...input.design()}
   for(let k of dims){const el=$(k+i);if(!el.reportValidity())return;d[k]=+el.value}
   saveTemplate('team.json',JSON.stringify(d,null,2))
 }
 input.setAttribute('aria-label',(i?'乙队':'甲队')+'导入文件')
 input.insertAdjacentHTML('beforebegin','<div class="importNote">硬件、Python / JS / WASM、整车　/　多选或 ZIP</div>')
 input.onchange=()=>{$('info'+i).textContent=Array.from(input.files,f=>f.name).join(' · ')||'未选择新文件'}
 $('default'+i).addEventListener('click',()=>{select.value='';if(!i)$('det').value='ideal'})
}
function saveTemplate(name,data){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([data],{type:'text/plain;charset=utf-8'}))
 a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000)
}
function hardware(d,out){
 if(!d||typeof d!=='object'||Array.isArray(d))throw Error('请选择硬件 JSON 对象')
 for(const k of Object.keys(d)){
  if(k==='diameter'||k==='counts'){
   if(!Number.isFinite(d[k])||(k==='diameter'?(d[k]<10||d[k]>300):(!Number.isInteger(d[k])||d[k]<1||d[k]>100000)))throw Error('检查 '+k)
   out[k]=d[k];continue
  }
  if(['slope','axis'].includes(k)){
   if(!Number.isInteger(d[k])||d[k]<0||d[k]>(k==='axis'?5:20))throw Error('检查 '+k)
   out[k]=d[k];continue
  }
  if(![...dims,'name','engine','wheelDiameter','wheelRPM'].includes(k))throw Error('无法模拟字段 '+k+'，请参照硬件模板')
  if(['name','engine'].includes(k)){
   if(typeof d[k]!=='string'||!d[k].trim()||d[k].length>16)throw Error('检查 '+k+'，最多 16 字')
  }else if(!Number.isFinite(d[k])||d[k]<=0)throw Error(k+' 必须为正数')
 }
 if('wheelDiameter' in d||'wheelRPM' in d){
  if('speed' in d||!d.wheelDiameter||!d.wheelRPM)throw Error('轮径和轮端转速需成对填写，并删除 speed')
  d.speed=Math.round(Math.PI*d.wheelDiameter*d.wheelRPM/60)
 }
 for(const k of [...dims,'name','engine'])if(Object.hasOwn(d,k))out[k]=d[k]
}
function orderFiles(entries){
 const modules=entries.filter(([n])=>/\.py$/i.test(n)&&!n.startsWith('__MACOSX/'))
 if(modules.length>1||modules.some(([n])=>n.split('/').pop()==='main.py')){
  const project=Object.create(null)
  if(modules.length>16)throw Error('最多 16 个 Python 模块')
  for(const entry of modules){
   const [path,bytes]=entry,k=path.split('/').pop().slice(0,-3)
   if(!/^[A-Za-z][A-Za-z0-9_]*$/.test(k)||['robot','math'].includes(k)||Object.hasOwn(project,k))throw Error('重复或保留模块名 '+k)
   if(bytes.length>32000)throw Error(k+'.py 超过 32 KB')
   project[k]=new TextDecoder().decode(bytes)
   entries.splice(entries.indexOf(entry),1)
  }
  if(!project.main)throw Error('多文件请包含 main.py')
  entries.push(['main.py',Object.assign(new Uint8Array(),{project})])
 }
 const kinds=new Set()
 let bytes=0
 for(const [name,b] of entries){
  if(name.endsWith('/')||name.startsWith('__MACOSX/')||/\.DS_Store$/i.test(name))continue
  const ext=name.toLowerCase().split('.').pop()
  const type=({json:'硬件',js:'策略',py:'策略',wasm:'策略',glb:'整车',gltf:'整车',obj:'整车',step:'整车',stp:'整车',stl:'整车',onnx:'视觉'})[ext]
  if(['c','cc','cpp','h','hpp'].includes(ext))throw Error('请先用使用说明中的 SDK 将 C/C++ 编译为 drive.wasm')
  if(typeof type!=='string')throw Error('不支持 '+name+'，请查看使用说明')
  if(kinds.has(type))throw Error('每队仅可选择一个'+type+'文件')
  kinds.add(type);bytes+=b.length
  if(bytes>40e6||b.length>32e6)throw Error('单文件限 32 MB，合计限 40 MB')
 }
 if(!kinds.size)throw Error('队伍包内未找到有效文件')
 if(kinds.has('策略')&&kinds.has('视觉'))throw Error('轮速策略与 ONNX 请分开测试')
 entries.sort(([a],[b])=>Number(/\.json$/i.test(b))-Number(/\.json$/i.test(a)))
}

function mountVehicle(i){
 const host=$('team'+i).closest('article'),el=document.createElement('details')
 el.className='kitView'
 el.innerHTML='<summary>车辆预览 · 轮径换算</summary><canvas width="620" height="260"></canvas><output></output><div class="kit"><label>轮径 mm<input type="number" min="1" value="65"></label><label>负载轮端 rpm<input type="number" min="1" value="240"></label></div><button type="button">换算并填入满速</button><div>车头向右 · 按表单绘制，轮位纵向仅示意。导入 JSON 后请应用再打开核对。</div>'
 host.append(el)
 const c=el.querySelector('canvas').getContext('2d'),msg=el.querySelector('output')
 function draw(){
  const [m,t,s,l,b,h]=dims.map(k=>+$ (k+i).value)
  c.clearRect(0,0,620,260)
  if(dims.some(k=>!$(k+i).checkValidity())||!Math.min(m,t,s,l,b,h)){msg.textContent='请检查参数范围';return}
  c.fillStyle='#345266';c.fillRect(250-l*.4,130-b*.4,l*.8,b*.8)
  c.fillStyle='#bdfa65';c.fillRect(250+l*.4,130-h*.4,10,h*.8)
  for(let j of [-1,1]){c.fillStyle='#99dafa';c.fillRect(182,120+j*t*.4,70,20)}
  c.fillStyle='white';c.font='22px sans-serif';c.fillText(l+' mm →',258,138);c.fillText('板 '+h,425,138)
  msg.textContent='40% 直行理论 '+(s*.4).toFixed(0)+' mm/s · ±20% 原地转 90° 约 '+(Math.PI*t/(.8*s)).toFixed(2)+' s（无滑移）'
 }
 el.querySelector('button').onclick=()=>{
  let [a,b]=Array.from(el.querySelectorAll('input'),e=>+e.value),v=Math.round(Math.PI*a*b/60)
  if(a<=0||b<=0||!(v>=150&&v<=2200)){msg.textContent='检查轮径与转速，满速应为 150–2200 mm/s';return}
  $('speed'+i).value=v;$('speed'+i).dispatchEvent(new Event('input',{bubbles:true}))
 }
 el.ontoggle=draw;host.addEventListener('input',draw);host.addEventListener('change',draw);$('default'+i).addEventListener('click',()=>queueMicrotask(draw))
}

function bench(i,a){
 const ui=document.createElement('details')
 ui.className='kitView bench'
 ui.innerHTML='<summary>工程联调 · 在线策略与通信</summary><p>仅用于导入策略。上位机每 100 ms 输出轮速，下位机按设定接收并限幅。板名标识链路；实际 PWM 接口由 WASM 选择。使用说明可下载 STM32 / ESP32 示例。</p><select aria-label="语言"><option value="py">Python · 受限</option><option value="js">JavaScript · ES5 子集</option></select><button type="button">载入示例</button><textarea spellcheck="false" aria-label="策略代码" placeholder="粘贴 decide(obs)，或载入示例"></textarea><button type="button">采用编辑内容</button> <button type="button">下载代码</button><output></output><label><input type="checkbox"> 开启虚拟指令链路</label><div class="ioGrid"></div><p>填写实测值。延时与超时按 100 ms 采样，丢包由种子决定。反馈见事件记录 SYS。实验区串口设置只用于原三端。</p>'
 $('team'+i).closest('article').append(ui)
 const lang=ui.querySelector('select'),ed=ui.querySelector('textarea'),[load,use,save]=ui.querySelectorAll('button'),note=ui.querySelector('output'),on=ui.querySelector('input'),file=$('team'+i)
 lang.value=a.js?'js':'py';ed.value=typeof a.js==='string'?a.js:a.py?.main||a.py||'';if(a.js instanceof Uint8Array)note.textContent='当前运行 WASM，采用脚本会替换它'
 load.onclick=()=>{ed.value=TEAM_SAMPLES['drive.'+lang.value];note.textContent='请点击采用编辑内容，再应用布阵'}
 save.onclick=()=>saveTemplate('drive.'+lang.value,ed.value)
 ed.oninput=lang.onchange=()=>note.textContent='草稿尚未采用'
 use.onclick=()=>{
  if(!ed.value.trim()||new Blob([ed.value]).size>32000){note.textContent='策略不能为空或超过 32 KB';return}
  if(typeof a.py==='object'&&a.py&&lang.value==='py'&&!file.files.length&&!file.dataset.clear){
   const dt=new DataTransfer()
   for(const [k,v] of Object.entries(a.py))dt.items.add(new File([k==='main'?ed.value:v],k+'.py'))
   file.files=dt.files;file.dispatchEvent(new Event('change'));note.textContent='入口已更新，保留其余模块';return
  }
  const dt=new DataTransfer()
  for(const f of file.files){
   if(/\.(zip|onnx|wasm)$/i.test(f.name)){note.textContent='请先清除 ZIP、WASM 或 ONNX';return}
   if(!/\.(js|py)$/i.test(f.name))dt.items.add(f)
  }
  dt.items.add(new File([ed.value],'drive.'+lang.value));file.files=dt.files;file.dispatchEvent(new Event('change'));$('engine'+i).value='custom'
  if(!i)$('det').value='ideal'
  note.textContent='已加入待应用文件，应用后请单步验证'
 }
 const fields={}
 for(const [k,label,vals] of [['host','上位机',['香橙派','树莓派','其他 Linux','单板控制']],['mcu','下位机',['STM32','ESP32','其他 MCU']],['lag','延时 ms',[0,2000,100,100]],['loss','丢包 %',[0,100,1,0]],['stop','超时 ms',[100,3000,100,300]],['cap','轮速上限 %',[1,60,1,60]]]){
  const l=document.createElement('label');l.textContent=label
  const sel=typeof vals[0]=='string',f=fields[k]=document.createElement(sel?'select':'input')
  if(sel)for(let s of vals)f.add(new Option(s,s))
  else Object.assign(f,{type:'number',min:vals[0],max:vals[1],step:vals[2],required:true})
  f.value=a.wire?.[k]??(sel?vals[0]:vals[3]);l.append(f);ui.querySelector('.ioGrid').append(l)
 }
 on.checked=!!a.wire
 on.onchange=()=>{for(let f of Object.values(fields))f.disabled=!on.checked};on.onchange()
 $('default'+i).addEventListener('click',()=>{on.checked=false;on.onchange();ed.value='';note.textContent=''})
 file.readLink=()=>on.checked?Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.tagName=='SELECT'?f.value:+f.value])):null
}
