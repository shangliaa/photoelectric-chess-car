function clear7(){
 for(const e of document.querySelectorAll('.invalid7')){e.classList.remove('invalid7');e.removeAttribute('aria-invalid')}
 document.querySelector('.why7')?.remove()
}
function locate7(e,target){
 clear7()
 const field=target||(/ONNX 需要/.test(e.message)?$('engine0'):$('team'+(e.team??0)))
 const label=document.createElement('div');label.className='why7';label.setAttribute('role','alert')
 label.textContent=(e.team===0?'甲队 · ':e.team===1?'乙队 · ':'')+e.message
 field.classList.add('invalid7');field.setAttribute('aria-invalid','true')
 const details=field.closest('details');if(details)details.open=true
 field.after(label);field.focus({preventScroll:true});field.scrollIntoView({block:'center',behavior:'instant'})
}
function feedback7(f,t,i,index){
 const info=$('actual7'),a=(archive?.teams||teams)[i],q=a.calibration||nominal
 const earlier=history[Math.max(0,index-5)],p=f.cars[i],prev=earlier?.cars[i],dt=f.t-earlier?.t
 const speed=dt>0?Math.round(Math.hypot(p[0]-prev[0],p[1]-prev[1])/dt):0
 const n=t.scan?.[0]
 info.textContent='位移速率 '+speed+' mm/s　前束 '+(n??'—')+' mm　滑移设定 '+q.slip+'%'
}
let pages7=[],page7=0
function show7(n){
 page7=Math.max(0,Math.min(n,pages7.length-1))
 const [title,how,check,pic]=pages7[page7]
 put('guideChapter',title);put('guideAction',how);put('guideCheck',check)
 $('guidePic').src='data:image/jpeg;base64,'+pic
 $('guidePic').alt=title;$('guideList').selectedIndex=page7
 $('prev7').disabled=!page7;put('next7',page7===pages7.length-1?'完成':'下一步 →')
}
async function tour7(){
 await pause()
 const dlg=$('tour7')
 dlg.showModal()
 try{
  if(!pages7.length){
   const response=await fetch('./guide7.json')
   if(!response.ok)throw Error()
   pages7=await response.json()
   pages7.forEach(([title],i)=>$('guideList').add(new Option(String(i+1).padStart(2,'0')+'  '+title,i)))
  }
  show7(0)
 }catch{put('guideAction','图解暂未加载。可以下载 PDF 或关闭后直接操作。')}
}
function welcome7(){
 try{if(localStorage.getItem('opto-tour-7'))return}catch{}
 if(!$('config').open)tour7()
}
function bindGuide(){
 const dlg=$('tour7')
 $('coords').insertAdjacentHTML('afterend','<div id="actual7" title="最近半秒位置变化量除以时间，前束为雷达零度原始测距"></div>')
 $('guideList').onchange=e=>show7(e.target.selectedIndex)
 $('prev7').onclick=()=>show7(page7-1)
 $('next7').onclick=()=>page7+1>=pages7.length?dlg.close():show7(page7+1)
 dlg.onclose=()=>{try{localStorage.setItem('opto-tour-7','1')}catch{}}
 for(const e of document.querySelectorAll('.open7'))e.onclick=tour7
 $('try7').onclick=()=>{dlg.close();$('pathsGuide').close();$('readme').close();if(!$('config').open)$('setup').click()}
 const form=$('form')
 form.addEventListener('invalid',e=>{
  e.preventDefault()
  if(!form.querySelector('.invalid7'))locate7(Error(e.target.validationMessage),e.target)
 },true)
 form.addEventListener('submit',clear7,true)
 for(const event of ['input','change'])form.addEventListener(event,()=>{clear7();$('config').querySelector('.err')?.remove()})
 $('config').addEventListener('close',clear7)
}
