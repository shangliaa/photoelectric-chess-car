import {preview} from './scene'
function design(i,s){
 const file=$('team'+i),box=document.createElement('details')
 box.className='kitView design'
 box.innerHTML='<summary>三维装配 · STEP / 碰撞体</summary><div class="ioGrid"><label>模型朝向<select><option>+X 前 / Y 上</option><option>−X 前 / Y 上</option><option>+X 前 / Z 上</option><option>−X 前 / Z 上</option><option>+Y 前 / Z 上</option><option>−Y 前 / Z 上</option></select></label><label>推板斜角 °<input type="number" min="0" max="20" step="1" required></label></div><button type="button">生成三维预览</button> <button type="button" disabled>采用原长</button><div class="viewport"></div><output></output>拖动旋转，滚轮缩放。蓝框为底盘，绿框为推板。0° 平板，14° 工程浅 V。按表单车长等比缩放。直接选单个模型可预览，ZIP 应用后再看。</details>'
 file.closest('article').append(box)
 const [show,fit]=box.querySelectorAll('button'),angle=box.querySelector('input'),axis=box.querySelector('select'),note=box.querySelector('output')
 const enc=document.createElement('div')
 enc.className='ioGrid'
 enc.innerHTML='<label>编码轮径 mm<input type="number" min="10" max="300" step="any" required></label><label>轮端计数 / 圈<input type="number" min="1" max="100000" required></label>'
 const bench=file.closest('article').querySelector('.bench')
 bench.append('STM32 / ESP32 编码反馈 · 按轮程换算，含减速比和倍频',enc)
 const [diameter,counts]=enc.querySelectorAll('input')
 const reset=a=>{diameter.value=a.diameter??65;counts.value=a.counts??1320;angle.value=a.slope??14;axis.selectedIndex=a.axis??0}
 reset(s)
 file.design=()=>({slope:+angle.value,axis:axis.selectedIndex,diameter:+diameter.value,counts:+counts.value})
 let dispose,rev=0
 const clear=()=>{rev++;dispose?.();dispose=null;fit.disabled=true;note.textContent='参数变化后请重新预览'}
 file.closest('article').addEventListener('change',clear)
 file.closest('article').addEventListener('input',clear)
 $('default'+i).addEventListener('click',()=>{reset({});clear()})
 $('config').addEventListener('close',clear,{once:true})
 show.onclick=async()=>{
  clear();const id=rev
  try{
   const a=file.design()
   for(const k of dims){if(!$(k+i).reportValidity())return;a[k]=+$(k+i).value}
   if(!angle.reportValidity())return
   const f=Array.from(file.files).find(x=>/\.(step|stp|stl|obj|glb|gltf)$/i.test(x.name))
   if(f?.size>32e6)throw Error('模型超过 32 MB')
   note.textContent='读取几何中…'
   let obj=file.dataset.clear?null:s.object
   if(f)obj=await importModel(f.name.split('.').pop().toLowerCase(),await f.arrayBuffer(),a)
   else if(obj&&(a.length!==s.length||a.axis!==(s.axis??0)||a.slope!==(s.slope??14)))throw Error('修改对齐参数时请重选模型')
   if(id!==rev)return
   dispose=preview(box.querySelector('.viewport'),a,obj)
   const size=obj?.userData.size
   note.textContent=size?'原始长 × 高 × 宽 '+size.map(x=>x.toFixed(1)).join(' × ')+' '+obj.userData.unit+' · 缩放后宽 '+(a.length*size[2]/size[0]).toFixed(1)+' mm':'参数碰撞体 · 未载入自定义网格'
   if(size&&obj.userData.unit==='mm'&&size[0]>=190&&size[0]<=300){
    fit.disabled=false;fit.onclick=()=>{$('length'+i).value=+size[0].toFixed(2);$('length'+i).dispatchEvent(new Event('input',{bubbles:true}));show.click()}
   }
  }catch(e){if(id===rev)note.textContent=e.message}
 }
}
