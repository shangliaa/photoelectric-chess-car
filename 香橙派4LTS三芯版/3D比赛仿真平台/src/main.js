import {init,Match,H,score,observe,wrap,clamp,rad} from './world'
import {View} from './scene'
import {Pilot,script,styles} from './pilot'
import {$,token,online,base,config,collect,showTeams,icon} from './config'
let teams=[base(0),base(1)],cfg=config(),view,match,frame,session,seed,limit,hash,extra,batch,manual
let archive=null,history=[],logs=[],paths,tele,stats,events,obs,selected=0,playing=false,busy=false,done=false,comm=false,dirty=true,refresh=true,imported=false,cursor=-1,ms=0,stamp=0,after,round=0
const camera=document.createElement('canvas'),can=$('vision'),graph=$('graph'),imageCan=document.createElement('canvas')
for(let c of [camera,imageCan]){c.width=640;c.height=480}
const put=(id,v)=>{if($(id).textContent!=v)$(id).textContent=v}
const pad=n=>String(n).padStart(2,'0'),clock=(t,frac=false)=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60))+(frac?'.'+Math.floor(t*10+.0001)%10:'')
const round2=n=>Math.round(n*100)/100
const publicTeam=a=>Object.fromEntries(Object.keys(base(0)).map(k=>[k,a[k]]))
function message(e){
 let msg=e.message||String(e)
 let dlg=document.querySelector('dialog[open]')
 if(dlg){let p=dlg.querySelector('.err')||document.createElement('p');p.className='err red';p.textContent=msg;dlg.append(p)}
 else{put('toast',msg);$('toast').hidden=false;clearTimeout(after);after=setTimeout(()=>$('toast').hidden=true,6500)}
}
function fail(e){console.error(e);play(false);busy=false;message(e);if(!match||!$('loading').hidden)put('loading','启动失败 · '+e.message)}
async function api(path,data={}){
 let res=await fetch('/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Lab':token},body:JSON.stringify(data)})
 const body=await res.json()
 if(!res.ok)throw Error(body.error)
 return body
}
function log(channel,str,i=-1,drop=false){
 logs.push([round2(frame.t),channel,String(str),i,drop])
 if(logs.length>18000)logs.splice(0,1000)
 events=true
}
function play(flag){
 playing=flag;stamp=performance.now();ms=0
 $('play').innerHTML=icon(flag?'pause':'play')+(flag?'暂停':done&&cursor<0?'查看回放':cursor>=0?'播放回放':'开始比赛')
 dirty=true
}
function setupMatch(newTeams,initial,simSeed,overtime){
 if(match){for(let c of match.cars)c.vm?.stop();match.w.free()}
 teams=newTeams;seed=simSeed;extra=overtime;limit=extra?60:120;done=false;imported=false;archive=null;cursor=-1;manual=false
 match=new Match(seed,teams,cfg.mu,initial)
 frame=match.snap();stats={reason:'',goals:[0,0],contacts:0};tele=[];obs=[];paths=[[],[]];logs=[];history=[]
 match.cars.forEach((c,i)=>{
  c.pilot=new Pilot(c.spec,i,seed)
  if(c.spec.engine=='custom'&&c.spec.js)c.vm=script(c.spec.js)
  tele.push({state:'READY',pwm:[0,0],engine:styles[c.pilot.mode]||c.spec.engine,boxes:[]})
  obs.push(observe(frame,i,c,cfg.noise,''));tele[i].scan=obs[i].scan
  put('teamName'+i,c.spec.name)
 })
 view.set(teams,frame.ps)
 log('SYS',(extra?'金球加赛':'常规赛')+' · 种子 '+seed+'  /  32 枚棋子已布置  /  乙队 '+tele[1].engine)
 log('SYS',(online?'工程桥接已连接':'便携演示 · 本地近似控制')+'  /  '+visionText()+'  /  '+(cfg.cal=='virtual'?'虚拟标定':'工程标定'))
 $('seek').max=limit*10;put('end',clock(limit))
 $('fault').disabled=false
}
function visionText(){return (archive?.cfg||cfg).det=='onnx'?'ONNX 推理':'几何投影'}
async function reset(n=+$('seed').value,ot=false,spec=teams){
 play(false);busy=true
 cfg=config()
 if(!ot)round=0
 $('log').scrollTop=0;$('seed').value=clamp(Math.floor(n)||1,1,2147483647)
 setupMatch(spec,null,+$('seed').value,ot)
 if(online){
  const meta=await api('reset',{teams:teams.map(a=>({...publicTeam(a),H:cfg.cal=='virtual'?H:null,seed,extra,py:a.engine=='custom'?a.py:null,model:cfg.det=='onnx'?a.model:null}))})
  session=meta.id;hash=meta.hash
 }
 put('rev',online?'SRC  '+hash:'OFFLINE  /  近似控制')
 if(!batch)record()
 busy=false;refresh=dirty=true
}
function capture(f,i){
 view.capture(f,i,camera)
 let ctx=imageCan.getContext('2d')
 ctx.filter='brightness('+cfg.light+'%)';ctx.drawImage(camera,0,0);ctx.filter='none'
 return imageCan
}
function record(){
 let data={...frame,ps:frame.ps.map(p=>p.map(round2)),cars:frame.cars.map(p=>p.map(round2)),
  tele:tele.map((t,i)=>({...t,pwm:[...match.cars[i].pwm],scan:obs[i].scan,enc:match.cars[i].enc.map(round2),logs:undefined}))}
 history.push(data)
 frame.cars.forEach((p,i)=>paths[i].push(p.slice(0,2)))
}
function handle(i,v){
 let c=match.cars[i],a=c.spec
 if(v.logs){
  for(let [channel,str,drop] of v.logs)log(channel,str,i,drop)
  delete v.logs
 }
 if(!Array.isArray(v.pwm)||v.pwm.length!=2||!v.pwm.every(Number.isFinite))throw Error('策略需返回两个有限轮速')
 c.pwm=v.pwm.map(p=>clamp(p,-60,60))
 let t=tele[i],state=v.state||'CUSTOM'
 if(t.state!=state||(t.reason||'')!=(v.reason||''))log('SYS',t.state+' → '+state+' '+(v.reason||''),i)
 tele[i]={...v,pwm:c.pwm,state,engine:t.engine,enc:c.enc,scan:obs[i].scan}
}
async function advance(){
 let tick=match.tick,sample=tick%12==0,fault=$('fault').value
 if(sample)obs=match.cars.map((c,i)=>observe(frame,i,c,cfg.noise,i?'':fault))
 let data=[null,null],tasks=[]
 for(let [i,c] of match.cars.entries()){
  const a=c.spec,o=obs[i]
  if(a.engine=='project'){
   let d=data[i]={ms:Math.round(frame.t*1000),enc:c.enc,imu:wrap(180*i-frame.cars[i][2]+cfg.drift*frame.t),fault:i?'':fault,loss:cfg.loss,delay:cfg.delay}
   if(sample){
    d.scan=o.scan
    if(!i&&cfg.det=='onnx'&&fault!='blind')d.img=capture(frame,i).toDataURL('image/jpeg',.94).split(',')[1]
    else d.boxes=o.boxes
   }
  }else if(sample){
   if(a.engine=='custom'){
    if(c.vm)tasks.push(c.vm.run(o).then(pwm=>handle(i,{pwm,boxes:o.boxes})))
    else data[i]=o
   }else{
    let p=c.pilot
    handle(i,{pwm:p.drive(o),state:p.state,pose:o.pose,target:p.target,pre:p.target?p.pre:null,boxes:o.boxes})
   }
  }
 }
 if(data.some(Boolean)){
  let out=await api('tick',{id:session,data})
  out.forEach((v,i)=>{if(v)handle(i,v)})
 }
 await Promise.all(tasks)
 for(let j=0;j<4;j++)match.step(fault)
 frame=match.snap()
 if(match.tick%12==0){
  let goals=score(frame.ps)
  if(String(goals)!=String(stats.goals)){log('SYS','场上分数变化　'+goals.join(' : '));stats.goals=goals}
  if(!batch)record()
  if(frame.t>=limit||(extra&&goals[0]!=goals[1])){
   for(let c of match.cars)c.pwm=[0,0]
   for(let j=0;j<360;j++){
    match.step('',true)
    if(j>35&&match.disks.every(({b})=>b.linvel().norm?.()<.003||Math.hypot(b.linvel().x,b.linvel().z)<.002))break
   }
   frame={...match.snap(),t:frame.t};goals=stats.goals=score(frame.ps)
   if(extra&&goals[0]==goals[1]&&frame.t<limit){match.tick=Math.round(frame.t*120);return}
   let delta=goals[0]-goals[1],weight=extra&&!delta?teams[1].mass-teams[0].mass:0
   stats.reason=delta||weight?((delta||weight)>0?'甲队':'乙队')+(weight?' 质量胜':' 获胜'):'平局'
   log('SYS','静止计分 '+goals.join(' : ')+'　'+stats.reason)
   if(!batch){history.pop();paths.forEach(p=>p.pop());record()}
   done=true;play(false)
  }
  refresh=true
 }
 dirty=true
}
function showLogs(f){
 if(!events&&cursor<0)return
 if(cursor<0&&$('log').scrollTop>10)return
 events=false
 let filter=$('filter').value,root=$('log'),rows=[]
 for(let k=logs.length-1;k>=0&&rows.length<140;k--){
  let [t,ch,text,i,drop]=logs[k]
  if(t>f.t+.001||(filter!='全部通道'?ch!=filter:!comm&&ch!='SYS'&&/^(SCAN|PING|ODOM|HB)/.test(text)))continue
  let row=document.createElement('div')
  for(let [tag,v] of [['time',clock(t,true)],['b',(i>=0?(i?'B / ':'A / '):'')+ch],['code',(drop?'[丢弃] ':'')+text.replaceAll('\n','　')]]){
   let el=document.createElement(tag);el.textContent=v;row.append(el)
  }
  if(drop)row.style.color='#f78'
  rows.push(row)
 }
 root.replaceChildren(...rows);put('total',logs.length+' 条')
}
function graphData(data){
 let g=graph.getContext('2d');g.clearRect(0,0,600,144)
 g.strokeStyle='#2b363d';g.lineWidth=1
 for(let y=12;y<144;y+=30)g.strokeRect(0,y,600,0)
 for(let x=0;x<600;x+=60)g.strokeRect(x,0,0,144)
 for(let j=0;j<2;j++){
  g.strokeStyle=j?'#6ac5fb':'#c1f16d';g.lineWidth=3;g.beginPath()
  data.forEach((d,i)=>g.lineTo(600-(data.length-i)*6,72-d.tele[selected].pwm[j]))
  g.stroke()
 }
}
function drawFeed(f,t,i){
 const g=can.getContext('2d')
 if(comm){
  g.fillStyle='#10191f';g.fillRect(0,0,640,480)
  g.strokeStyle='#36505e';g.lineWidth=1
  for(let r=40;r<=320;r+=40){g.beginPath();g.arc(320,240,r,0,Math.PI*2);g.stroke()}
  g.fillStyle='#91e0c4'
  ;(t.scan||[]).forEach((d,j)=>g.fillRect(318+Math.sin(j*rad)*d*.082,238-Math.cos(j*rad)*d*.082,4,4))
  g.fillStyle='#c1f16d';g.fillRect(316,232,8,12)
  put('feedlabel','LiDAR　 /　360°');put('count',t.seq?'#'+t.seq:'360 RAYS')
 }else{
  g.drawImage(capture(f,i),0,0)
  g.lineWidth=2;g.strokeStyle='#eaf3fa89';g.beginPath();g.moveTo(304,240);g.lineTo(336,240);g.moveTo(320,224);g.lineTo(320,256);g.stroke()
  for(let [x,y,u,v] of t.boxes||[]){g.strokeStyle='#c6ff76';g.strokeRect(x,y,u-x,v-y)}
  put('feedlabel','CAM 0'+(i+1)+'  /  640 × 480');put('count',(t.boxes?.length||0)+' 目标')
 }
}
function fields(id,items){
 let root=$(id)
 root.replaceChildren(...items.map(([name,val])=>{
  let e=document.createElement('div'),b=document.createElement('b');e.textContent=name;b.textContent=val;e.append(b);return e
 }))
}
function draw(){
 if(!match||batch)return
 const index=cursor<0?history.length-1:cursor,f=cursor<0?frame:history[index],all=cursor<0?tele:f.tele,i=selected,t=all[i],p=f.cars[i],scores=score(f.ps)
 if(refresh){
  drawFeed(f,t,i)
  graphData(history.slice(Math.max(0,index-99),index+1))
  refresh=false
 }
 view.draw(f,all,cursor<0?paths:paths.map(a=>a.slice(0,index+1)),{i,comm,trails:$('trails').classList.contains('on'),sensors:$('sensors').classList.contains('on')})
 put('score0',pad(scores[0]));put('score1',pad(scores[1]))
 put('time',clock(Math.ceil(Math.max(0,limit-f.t))))
 put('status',cursor>=0?'记录回放':done?stats.reason:playing?(extra?'金球加赛':'常规赛 · 暂计'):f.t?'已暂停':'准备就绪')
 put('elapsed',clock(f.t,true));$('seek').value=Math.round(f.t*10)
 put('vehicle','W'+(archive?.teams||teams)[i].width+'  /  '+(i?'白方':'红方'))
 put('engine',t.engine=='project'?'K230 · ESP32-S3':t.engine)
 put('driver',t.state+'  '+(t.state=='VERIFY_GOAL'?(t.active?.[1]===-65?'短退复核':(t.votes||0)+'/3'):(t.reason||''))+(t.active?'  /  '+t.active.slice(0,2).join(' '):''))
 const loc=t.pose,enc=t.enc||[0,0],project=t.engine=='project'
 fields('coords',[['X mm',Math.round(p[0])],['Y mm',Math.round(p[1])],['航向',Math.round(p[2])+'°'],['定位差',loc?Math.round(Math.hypot(loc[0]-p[0],loc[1]-p[1]))+' mm':'—'],['左轮 mm',Math.round(enc[0])],['右轮 mm',Math.round(enc[1])]])
 put('l','L　'+t.pwm[0].toFixed(1)+' %');put('r','R　'+t.pwm[1].toFixed(1)+' %')
 put('source',i?'几何投影':visionText())
 fields('health',[['雷达帧',project?(t.pose?'#'+t.seq:'无定位'):'虚拟'],['串口',project?(t.online?'在线':'等待'):'直驱'],['候选计次',t.attempts||0],['标定',project?(cfg.cal=='virtual'?'虚拟 H':'原配置'):'模拟']])
 if(comm)put('flow',project?'Orange Pi　→　UART3　'+(t.hb?'HB ✓':'HB —')+'　/　'+(t.pose?'SCAN #'+t.seq:'等待定位')+'　　 →　　 K230　'+t.state+'　　 ⇄　　 UART1　'+(t.online?'在线':'离线')+'　　 ⇄　　 ESP32-S3　'+(t.active?.[0]||'IDLE'):'本队为直接轮速控制，无三端串口报文。选择工程源码控制器查看真实链路。')
 showLogs(f);dirty=false
 if(done&&cursor<0&&stats.reason=='平局')$('play').innerHTML=icon('play')+'金球加赛'
}

let prev=0,fps=0,lastDraw=0
async function tick(now){
 requestAnimationFrame(tick)
 if(!match||busy||batch)return
 try{
  if(playing){
   ms=clamp(ms+(now-stamp)*parseFloat($('speed').value),0,800)
   stamp=now
   if(cursor>=0){
    if(ms>=100){cursor=Math.min(history.length-1,cursor+Math.floor(ms/100));ms%=100;dirty=refresh=true}
    if(cursor==history.length-1)play(false)
   }else{
    busy=true
    let n=0,begin=performance.now()
    while(ms>=1000/30&&playing&&!done&&n++<12&&performance.now()-begin<65){ms-=1000/30;await advance()}
    busy=false
   }
  }
  if(dirty||playing&&now-lastDraw>100){draw();fps++;lastDraw=now}
  if(now-prev>1200){put('fps',playing?Math.round(fps*1000/(now-prev))+' FPS':'待机');prev=now;fps=0}
 }catch(e){fail(e)}
}
const wait=()=>new Promise(r=>setTimeout(r,5))
async function pause(){play(false);while(busy)await wait()}
function click(id,fn){$(id).onclick=async()=>{try{await fn()}catch(e){fail(e)}}}
function download(name,data,type='application/json'){
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000)
}
function csv(name,rows){
 download(name,'\uFEFF'+rows.map(r=>r.map(x=>'"'+String(x).replace(/^([=+@])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n'),'text/csv')
}
let results=[],cancel=false
async function runBatch(){
 if(batch){cancel=true;return}
 const count=clamp(Math.floor(+$('runs').value)||1,1,100),orig=teams,start=seed,compare=$('compare').checked
 batch=true;cancel=false;results=[['seed','blade','opponent','red','white','result','hash','vision','fault']]
 put('startBatch','停止实验')
 try{
  for(let j=0;j<count&&!cancel;j++)for(let w of compare?[288,144]:[orig[0].width]){
   if(cancel)break
   await reset(start+j,false,[{...orig[0],width:w,length:compare?(w==288?270.4:252.4):orig[0].length},orig[1]])
   while(!done&&!cancel){
    for(let k=0;k<30&&!done&&!cancel;k++)await advance()
    put('results','第 '+(results.length)+' / '+count*(compare?2:1)+' 场　 W'+w+'　'+clock(frame.t)+'　'+stats.goals.join(' : '))
    await wait()
   }
   if(done)results.push([seed,w,tele[1].engine,...stats.goals,stats.reason,hash||'portable',visionText(),$('fault').value])
  }
  put('results',(cancel?'已停止':'完成')+' · '+(results.length-1)+' 场　'+[288,144].map(w=>{
   let rows=results.filter(r=>r[1]==w)
   return rows.length?'W'+w+' 平均净胜 '+round2(rows.reduce((n,r)=>n+r[3]-r[4],0)/rows.length):''
  }).join('　'))
 }finally{batch=false;put('startBatch','运行实验');await reset(start,false,orig)}
}
function bind(){
 document.querySelectorAll('[data-i]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.i)))
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close())
 for(let [id,flag] of [['arena',false],['bus',true]])click(id,()=>{
  comm=flag;document.body.classList.toggle('comms',flag)
  $('arena').classList.toggle('on',!flag);$('bus').classList.toggle('on',flag)
  $('log').scrollTop=0;put('monitorTitle',flag?'组合通信 · 报文监视':'事件记录')
  $('filter').selectedIndex=0;refresh=dirty=events=true
 })
 for(let [id,label] of Object.entries({orbit:'自由视角',top:'俯视',follow:'跟车',eye:'车载'}))click(id,()=>{
  for(let mode of ['orbit','top','follow','eye'])$(mode).classList.toggle('on',id==mode)
  view.home(id);put('vlabel','3D　/　'+label);dirty=true
 })
 for(let id of ['trails','sensors'])click(id,()=>{$(id).classList.toggle('on');dirty=true})
 for(let [i,id] of ['a','b'].entries())click(id,()=>{selected=i;$('a').classList.toggle('on',!i);$('b').classList.toggle('on',!!i);dirty=refresh=true})
 click('play',async()=>{
  if(playing)return play(false)
  if(busy)return
  if(cursor>=history.length-1&&cursor>=0)cursor=0
  else if(done&&cursor<0){
   if(stats.reason=='平局'){round++;await reset((seed+7919)%2147483647,true)}
   else cursor=0
  }
  play(true)
 })
 click('step',async()=>{
  await pause()
  if(cursor>=0){cursor=Math.min(history.length-1,cursor+1);dirty=refresh=true;return}
  busy=true;for(let j=0;j<3&&!done;j++)await advance();busy=false
 })
 click('reset',async()=>{await pause();await reset()})
 click('shuffle',async()=>{await pause();await reset(Math.floor(Math.random()*2147483646)+1)})
 $('seed').onchange=()=>$('reset').click()
 $('seek').oninput=()=>{play(false);cursor=clamp(+$('seek').value,0,history.length-1);if(!imported&&cursor==history.length-1)cursor=-1;dirty=refresh=events=true}
 $('filter').onchange=()=>{$('log').scrollTop=0;dirty=events=true}
 $('fault').onchange=()=>{log('SYS','故障设置 · '+$('fault').selectedOptions[0].text);dirty=true}
 for(let [id,d] of [['setup','config'],['replays','file'],['batch','experiments']])click(id,async()=>{
  await pause();if(id=='setup')showTeams(teams);$(d).querySelector('.err')?.remove();$(d).showModal()
 })
 $('form').onsubmit=async e=>{
  e.preventDefault()
  try{
   let next=await Promise.all(teams.map(collect))
   if($('det').value=='onnx'&&(!online||next[0].engine!='project'))throw Error('ONNX 需要完整版且甲队选择三端工程源码')
   await reset(+$('seed').value,false,next);$('config').close()
  }catch(e){busy=false;message(e)}
 }
 click('startBatch',runBatch)
 $('experiments').onclose=()=>{cancel=true}
 click('report',()=>csv('experiments.csv',results))
 click('save',()=>download('match-'+seed+'.json',JSON.stringify(archive||{schema:1,seed,teams:teams.map(publicTeam),cfg,hash,logs,history,limit,stats})))
 click('csv',()=>csv('telemetry-'+seed+'.csv',[['seconds','team','x_mm','y_mm','yaw','state','left_pct','right_pct','red','white'],...history.flatMap(f=>f.cars.map((p,i)=>[f.t,i,...p,f.tele[i].state,...f.tele[i].pwm,...score(f.ps)]))]))
 click('live',()=>{if(imported)throw Error('外部回放无现场，关闭窗口后复位即可新开局');cursor=-1;events=dirty=refresh=true;$('file').close()})
 $('load').onchange=async e=>{
  try{
   let file=e.target.files[0];if(!file||file.size>64e6)throw Error('请选择 64 MB 以内的仿真 JSON')
   let d=JSON.parse(await file.text())
   if(d.schema!==1||d.history?.length>1202||!d.history?.length||d.teams.length!=2||!d.history.every(f=>f.ps.length==32&&f.tele.length==2&&f.cars.length==2&&f.ps.every(p=>Number.isInteger(p[3])&&p[3]>=0&&p[3]<14)))throw Error('回放格式不匹配')
   archive=d;history=d.history;logs=d.logs;limit=d.limit;cursor=0;imported=true;$('fault').disabled=true;put('rev','REPLAY  /  '+(d.hash||'OFFLINE'))
   paths=[0,1].map(i=>history.map(f=>f.cars[i]));view.set(d.teams,history[0].ps)
   $('seek').max=limit*10;put('end',clock(limit));d.teams.forEach((a,i)=>put('teamName'+i,a.name))
   $('file').close();refresh=dirty=events=true
  }catch(err){message(err)}
  e.target.value=''
 }
 view.controls.addEventListener('change',()=>dirty=true)
 new ResizeObserver(()=>dirty=refresh=true).observe($('scene'))
 const el=view.r.domElement
 let drag=-1
 el.addEventListener('pointerdown',e=>{
  if(frame.t||playing||busy||cursor>=0||e.button||!view.controls.enabled)return
  let [x,y]=view.pick(e)
  drag=frame.ps.findIndex(p=>Math.hypot(x-p[0],y-p[1])<36)
  if(drag>=0){e.stopImmediatePropagation();el.setPointerCapture(e.pointerId)}
 },true)
 el.addEventListener('pointermove',e=>{
  if(drag<0||playing||frame.t)return
  match.move(drag,...view.pick(e));frame=match.snap();history[0].ps=frame.ps;dirty=refresh=true;manual=true
 })
 el.onpointerup=el.onpointercancel=()=>drag=-1
 document.onkeydown=e=>{
  if(e.code=='Space'&&!document.querySelector('dialog[open]')&&!['INPUT','SELECT','BUTTON'].includes(e.target.tagName)){e.preventDefault();$('play').click()}
 }
}
async function main(){
 await init()
 view=new View($('scene'));bind()
 $('det').disabled=$('cal').disabled=!online
 put('link',online?'本机工程 · 已连接':'便携演示 · 离线')
 await reset()
 $('loading').hidden=true;play(false);draw()
 requestAnimationFrame(tick)
 if(online)setInterval(async()=>{
  if(archive)return
  try{let d=await api('status');put('link',d.hash==hash?'本机工程 · 已连接':'源码已更新 · 请复位')}
  catch{put('link','本机服务断开')}
 },10000)
}
main().catch(fail)
