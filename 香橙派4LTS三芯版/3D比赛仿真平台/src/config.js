import {unzipSync} from 'fflate'
import {importModel} from './scene'
import {styles} from './pilot'
export const $=s=>document.getElementById(s), token=document.querySelector('[name=lab]').content, online=location.protocol=='http:'&&token.length==48
export const base=i=>({name:i?'乙队 · 白方':'甲队 · 红方',engine:i?'random':online?'project':'mix',width:288,track:148,mass:1.65,length:270.4,body:153,speed:950})
export const params=['det','cal','mu','noise','delay','loss','drift','light']
export const config=()=>Object.fromEntries(params.map(k=>[k,isNaN(+$(k).value)?$(k).value:+$(k).value]))
export function showTeams(teams){
 $('teams').innerHTML=teams.map((a,i)=>'<article><div class="row"><b class="'+(i?'blue':'red')+'">'+(i?'乙队　白棋':'甲队　红棋')+'</b><button type="button" id="default'+i+'">恢复默认</button></div><div class="grid">'+
 [['name','队名'],['engine','控制器',Object.entries({...(online?{project:'三端工程源码'}:{}),random:'随机抽选对手',...styles,custom:'导入策略'})],['width','推板 mm',[[288,'W288'],[144,'W144']]],['mass','质量 kg',.2,2.499],['track','轮距 mm',60,260],['speed','满速 mm/s',150,2200],['length','车长 mm',190,300],['body','底盘宽 mm',90,300]].map(([k,label,v,max])=>'<label>'+label+(Array.isArray(v)?'<select id="'+k+i+'">'+v.map(([id,s])=>'<option value="'+id+'">'+s+'</option>').join('')+'</select>':'<input required id="'+k+i+'" '+(v?'type="number" step="any" min="'+v+'" max="'+max+'"':'maxlength="16"')+'>')+'</label>').join('')+'</div><input type="file" id="team'+i+'" multiple accept=".zip,.json,.stl,.glb,.gltf,.obj,.py,.js,.onnx"><small id="info'+i+'"></small></article>').join('')
 teams.forEach((s,i)=>{
  let set=a=>{for(let k in base(i))$(k+i).value=a[k];$('info'+i).textContent=a.files||'内置车体 · 双轮差速'}
  set(s)
  $('default'+i).onclick=()=>{set(base(i));$('team'+i).value='';$('team'+i).dataset.clear=1}
  $('width'+i).onchange=()=>$('length'+i).value=$('width'+i).value==144?252.4:270.4
 })
}
function check(a,i){
 for(let k in base(i)){
  const el=$(k+i);el.value=a[k]
  if(!el.checkValidity()||!el.value)throw Error('检查队伍参数 '+k)
  a[k]=typeof base(i)[k]=='number'?+el.value:el.value
 }
}
export async function collect(a,i){
 let input=$('team'+i),files=Array.from(input.files),out=input.dataset.clear?base(i):{...a},entries=[],sum=0
 for(let k in base(i))out[k]=$(k+i).value
 for(let f of files){
  if(f.size>32e6)throw Error('单文件上限 32 MB')
  let bytes=new Uint8Array(await f.arrayBuffer())
  if(f.name.toLowerCase().endsWith('.zip')){
   entries.push(...Object.entries(unzipSync(bytes,{filter:f=>{sum+=f.originalSize;if(sum>40e6)throw Error('队伍包超限');return true}})))
  }else entries.push([f.name,bytes])
 }
 let mesh
 for(let [name,b] of entries){
  let ext=name.toLowerCase().split('.').pop(),str=()=>new TextDecoder().decode(b)
  if(ext=='json'){
   let d=JSON.parse(str())
   for(let k in base(i))if(Object.hasOwn(d,k))out[k]=d[k]
  }else if(['glb','gltf','stl','obj'].includes(ext))mesh=[ext,b.slice().buffer]
  else if(['py','js'].includes(ext)){
   if(b.length>32000||(!online&&ext=='py'))throw Error('策略限 32 KB，Python 需完整版')
   out.py=out.js=null;out[ext]=str();out.engine='custom'
  }else if(ext=='onnx'){
   if(!online||i)throw Error('自选 ONNX 限完整版甲队')
   out.model=await new Promise(ok=>{let reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(new Blob([b]))})
   out.engine='project';$('det').value='onnx'
  }
 }
 check(out,i)
 if(out.engine=='custom'&&out.py&&out.js)throw Error('单队请选一种脚本')
 if(files.length)out.files=files.map(x=>x.name).join(' · ')
 if(mesh)out.object=await importModel(...mesh,out)
 if(out.engine=='custom'&&!(out.py||out.js))throw Error('请选择策略文件')
 return out
}
export const icons={cube:'M12 2 2 7v10l10 5 10-5V7L12 2M2 7l10 5 10-5M12 12v10',top:'M3 4h18v16H3zM12 4v16M3 9h4v6H3M21 9h-4v6h4',focus:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',cam:'M3 6h12v12H3zM15 10l6-4v12l-6-4',sensor:'M3 20 12 5l9 15zM6 15q6-4 12 0M10 10q2-1 4 0',path:'M3 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 18h10a3 3 0 0 0 0-6H7a3 3 0 0 1 0-6h9m-3-3 4 3-4 3',config:'M3 6h6m4 0h8M3 17h10m4 0h4M9 3h4v6H9zM13 14h4v6h-4z',play:'M6 4v16l14-8z',pause:'M6 4h4v16H6zM14 4h4v16h-4z',step:'M5 4v16l11-8zM19 4v16',reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',dice:'M4 3h16v18H4zM8 7h1m3 5h1m3 5h1',save:'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',batch:'M3 20h18M6 16V9m6 7V4m6 12v-5'}
export const icon=k=>'<svg viewBox="0 0 24 24"><path d="'+icons[k]+'"/></svg>'
