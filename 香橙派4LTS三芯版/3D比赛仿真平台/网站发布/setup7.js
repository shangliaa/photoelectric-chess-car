function configure7(i,s){
 const file=$('team'+i),host=file.closest('article'),mode=$('engine'+i)
 const help=document.createElement('div')
 help.className='requirements'
 help.innerHTML='<strong>文件检查</strong> <select aria-label="上传目标"><option>按控制器判断</option><option>完整队伍</option><option>仅换外观</option><option>自备视觉模型</option></select><div></div><button type="button">下载完整示例 ZIP</button>'
 file.before(help)
 const goal=help.querySelector('select'),hint=help.querySelector('div')
 if(i)goal.options[3].disabled=true
 help.querySelector('button').onclick=()=>saveTemplate(i?'esp32-team.zip':'stm32-team.zip',Uint8Array.from(atob(i?ESP_PACK:STM_PACK),c=>c.charCodeAt(0)))
 for(const f of host.querySelectorAll('.grid input,.grid select'))f.parentNode.classList.add('needed')
 function refresh(){
  const custom=mode.value==='custom'&&(!(s.js||s.py)||file.dataset.clear)
  hint.textContent=['默认车无需上传。换策略选 drive.js、main.py 工程或 .wasm；外观和硬件可选。','必选 · team.json + 一份策略 + 整车模型，可多选或直接选示例 ZIP。','必选 · STEP / STP / STL / OBJ / GLB / 内嵌 GLTF，沿用当前参数。','必选 · 甲队 14 类 .onnx，自动切到三端工程。'][goal.selectedIndex]
  if(!goal.selectedIndex&&mode.value==='custom')hint.textContent=(custom?'必选 · 请上传策略或采用编辑内容。':'已有策略，可不重新上传。')+' 例如 drive.js 或 main.py + aim.py。'
  if(file.files.length)hint.textContent+=' 已选 '+file.files.length+' 项，应用时检查内容。'
 }
 file.verify=entries=>{
  const names=entries.map(([n])=>n.toLowerCase()),has=r=>names.some(n=>r.test(n))
  const req=goal.selectedIndex,missing=[]
  if(req===1&&!has(/\.json$/))missing.push('硬件 team.json')
  if((req===1||req===2)&&!has(/\.(step|stp|stl|glb|gltf|obj)$/))missing.push('整车模型，例如 car.obj')
  if((req===1||(!req&&mode.value==='custom'&&(!(s.py||s.js)||file.dataset.clear)&&!has(/\.onnx$/)))&&!has(/\.(js|py|wasm)$/))missing.push('策略，例如 drive.js')
  if(req===3&&!has(/\.onnx$/))missing.push('视觉模型 best.onnx')
  if(missing.length)throw Error('缺少 '+missing.join('、'))
  for(const [,b] of entries)if(b.project)for(const [k,v] of Object.entries(b.project)){
   for(const m of v.matchAll(/^\s*from\s+([a-zA-Z]\w*)\s+import\s+/gm))if(!['robot','math'].includes(m[1])&&!Object.hasOwn(b.project,m[1]))throw Error(k+'.py 缺少模块 '+m[1]+'.py，请一起选择')
  }
 }
 host.addEventListener('change',refresh)
 const panel=document.createElement('details');panel.className='kitView reality'
 panel.innerHTML='<summary>实车标定 · 传感器与行驶误差</summary><canvas width="680" height="238"></canvas><output></output><div class="ioGrid"></div><button type="button">恢复标称值</button><p>以驱动轮轴中点为零点。雷达偏移作用于原始扫描，不自动修正定位。编码里程按滑移前轮程积分。JSON 同名参数在应用时优先。</p>'
 host.querySelector('.kitView').before(panel)
 const controls={},ctx=panel.querySelector('canvas').getContext('2d')
 for(const [k,[label,min,max,v]] of Object.entries(range7)){
  const l=document.createElement('label');l.textContent=label
  const e=controls[k]=document.createElement('input')
  Object.assign(e,{type:'number',min,max,step:'any',required:true,value:s.calibration?.[k]??v})
  e.dataset.param=k;l.append(e);panel.querySelector('.ioGrid').append(l)
 }
 file.calibrate=()=>settings(Object.fromEntries(Object.entries(controls).map(([k,f])=>[k,f.valueAsNumber])))
 function paint(){
  const out=panel.querySelector('output');ctx.clearRect(0,0,680,238)
  let q;try{q=file.calibrate()}catch(e){out.textContent=e.message;return}
  function line(points,color,w=3){
   ctx.strokeStyle=color;ctx.lineWidth=w;ctx.beginPath()
   points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke()
  }
  const r=Math.PI/180,x=62+q.front*.32,y=200-q.height*.38
  const reach=a=>a<=0?950:Math.max(20,(q.height-17)/Math.tan(a*r))
  const near=reach(q.pitch+q.fov/2),far=reach(q.pitch-q.fov/2)
  ctx.fillStyle='#345266';ctx.fillRect(20,167,98,33);ctx.fillRect(467,64,171,107)
  line([[8,200],[415,200]],'#7190a6')
  for(const b of [q.pitch-q.fov/2,q.pitch,q.pitch+q.fov/2]){
   const t=Math.min(320,(194-y)/Math.max(.01,Math.sin(b*r)))
   line([[x,y],[x+Math.cos(b*r)*t,y+Math.sin(b*r)*t]],b===q.pitch?'#cbfa65':'#68b9ee')
  }
  const u=552+q.lx*.62,v=118-q.ly*.62
  line([[u,v],[u+58*Math.cos(q.yaw*r),v-58*Math.sin(q.yaw*r)]],'#ffc567',5)
  for(const [a,b] of [[x,y],[u,v]]){ctx.beginPath();ctx.arc(a,b,8,0,Math.PI*2);ctx.fillStyle='#fff';ctx.fill()}
  ctx.font='21px sans-serif';ctx.fillText('相机侧视 · 车头向右',16,230);ctx.fillText('雷达俯视',492,230)
  const speed=+$('speed'+i).value*(q.dead>40?0:.4)
  out.textContent='棋面近界约 '+Math.round(near+q.front)+' mm · 40% 左 / 右稳态估算 '+[1,1+q.trim/100].map(k=>Math.round(speed*k*(1-q.slip/100))).join(' / ')+' mm/s'
 }
 function reset(){for(const k in controls)controls[k].value=nominal[k];paint()}
 panel.querySelector('button').onclick=reset;host.addEventListener('input',paint);host.addEventListener('change',paint);panel.ontoggle=paint
 $('default'+i).addEventListener('click',()=>{goal.selectedIndex=0;reset();refresh()})
 refresh()
}
