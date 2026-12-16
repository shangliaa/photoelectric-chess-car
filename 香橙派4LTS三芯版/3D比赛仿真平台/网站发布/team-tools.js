const presets=[
 ['工程车 · W288',1.65,148,288,950,270.4,153],
 ['紧凑差速 · W144',1.1,120,144,750,235,140],
 ['宽体差速 · W288',2.1,185,288,1100,290,205]
]
const dims=['mass','track','width','speed','length','body']
function tools(i){
 const input=$('team'+i),item=input.parentElement
 const box=document.createElement('div')
 box.className='kit'
 box.innerHTML='<label>硬件预设<select><option value="">手动配置 / 文件导入</option>'+presets.map(([n],j)=>'<option value="'+j+'">'+n+'</option>').join('')+'</select></label><button type="button">导出硬件</button>'
 item.insertBefore(box,input)
 const select=box.querySelector('select')
 select.onchange=()=>{if(select.value!=='')dims.forEach((k,j)=>$(k+i).value=presets[+select.value][j+1])}
 for(let k of dims)$(k+i).addEventListener('input',()=>select.value='')
 box.querySelector('button').onclick=()=>{
   const d={name:$('name'+i).value}
   for(let k of dims){const el=$(k+i);if(!el.reportValidity())return;d[k]=+el.value}
   saveTemplate('team.json',JSON.stringify(d,null,2))
 }
 input.setAttribute('aria-label',(i?'乙队':'甲队')+'导入文件')
 input.insertAdjacentHTML('beforebegin','<div class="importNote">导入硬件、策略、整车模型　/　多选或 ZIP</div>')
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
 const kinds=new Set()
 let bytes=0
 for(const [name,b] of entries){
  if(name.endsWith('/')||name.startsWith('__MACOSX/')||/\.DS_Store$/i.test(name))continue
  const ext=name.toLowerCase().split('.').pop()
  const type=({json:'硬件',js:'策略',py:'策略',glb:'整车',gltf:'整车',obj:'整车',stl:'整车',onnx:'视觉'})[ext]
  if(typeof type!=='string')throw Error('不支持 '+name+'，请查看使用说明')
  if(kinds.has(type))throw Error('每队仅可选择一个'+type+'文件')
  kinds.add(type);bytes+=b.length
  if(bytes>40e6||b.length>32e6)throw Error('单文件限 32 MB，合计限 40 MB')
 }
 if(!kinds.size)throw Error('队伍包内未找到有效文件')
 if(kinds.has('策略')&&kinds.has('视觉'))throw Error('轮速策略与 ONNX 请分开测试')
 entries.sort(([a],[b])=>Number(/\.json$/i.test(b))-Number(/\.json$/i.test(a)))
}
