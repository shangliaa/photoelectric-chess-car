module.exports=(name,src,read)=>{
 function sub(a,b){
  if(!src.includes(a))throw Error(name+': '+a)
  src=src.replace(a,()=>b)
 }
 if(name==='world'){
  src="import {nominal,lens,lidarAt,wheel} from './calibration'\n"+src
  sub('const jam=',"const cal=c.spec.calibration||nominal;const jam=")
  sub('c.rpm[j]+=(cmd-c.rpm[j])*(stop||!cmd?.47:.21)',"if(Math.abs(c.pwm[j])<cal.dead)cmd=0;c.rpm[j]=wheel(cmd,j,c.rpm[j],cal)")
  sub('let [l,r]=c.rpm,','let [l,r]=c.rpm.map(x=>x*(1-cal.slip/100)),')
  sub('const scan=[],','const q7=car.spec?.calibration||nominal,{base,d,s,c,f}=lens(q7),[sx,sy,angle]=lidarAt([x,y,h],q7);const scan=[],')
  sub('ox=(x-u)*C+(y-v)*S,oy=(y-v)*C-(x-u)*S','ox=(sx-u)*C+(sy-v)*S,oy=(sy-v)*C-(sx-u)*S')
  sub('Math.cos(a-j*rad)','Math.cos(angle*rad-j*rad)')
  sub('Math.sin(a-j*rad)','Math.sin(angle*rad-j*rad)')
  sub('1500-x)/X','1500-sx)/X');sub('1000-y)/Y','1000-sy)/Y')
  sub('Math.round(range+(rng()-.5)*noise*2)','Math.max(0,Math.round(range+q7.bias+(rng()-.5)*noise*2))')
  sub('if(X<20','if(depth<=0||X<20')
 }
 if(name==='scene'){
  src="import {nominal,lidarAt} from './calibration'\n"+src
  sub('set(teams,ps){','set(teams,ps){this.mounts=teams.map(t=>t.calibration||nominal);')
  sub('const eye=this.eye;eye.position.set(x/1000+c*.05,.20,-y/1000-s*.05)','const eye=this.eye,q=this.mounts[i];eye.fov=q.fov;eye.updateProjectionMatrix();eye.position.set((x+c*q.front)/1000,q.height/1000,-(y+s*q.front)/1000)')
  sub('Math.tan(32*rad)','Math.tan(q.pitch*rad)')
  sub('let p=[x,y],edges=[-42,42].map(b=>[x+740*Math.cos((a+b)*rad),y+740*Math.sin((a+b)*rad)])',`const q=this.mounts[i],p=[x+q.front*Math.cos(a*rad),y+q.front*Math.sin(a*rad)],half=Math.atan(4/3*Math.tan(q.fov*rad/2))/rad
    let edges=[-half,half].map(b=>[p[0]+740*Math.cos((a+b)*rad),p[1]+740*Math.sin((a+b)*rad)])`)
  sub('[x,y,h]=t.pose||frame.cars[i]','[x,y,h]=lidarAt(t.pose||frame.cars[i],this.mounts[i])')
 }
 if(name==='config'){
  src="import {range7,settings,nominal} from './calibration'\n"+src
  sub('design(i,s)','design(i,s);configure7(i,s)')
  sub('...input.design()','...input.design(),calibration:input.calibrate()')
  sub("if(k==='diameter'", "if(k==='calibration'){out.calibration=settings(d[k]);continue}if(k==='diameter'")
  sub('Object.assign(out,input.design())','input.verify(entries);Object.assign(out,input.design(),{calibration:input.calibrate()})')
  sub('export async function collect(a,i){','export async function collect(a,i){try{return await collect7(a,i)}catch(e){e.team=i;throw e}}\nasync function collect7(a,i){')
  src+='\n'+read('setup7.js')
 }
 if(name==='main'){
  src="import {lens,nominal} from './calibration'\n"+src
  sub('counts:a.counts','counts:a.counts,calibration:a.calibration')
  sub("H:cfg.cal=='virtual'?H:null","H:cfg.cal=='virtual'?lens(a.calibration).H:null")
  sub('busy=false;message(e)}\n }\n click(\'startBatch\'', "busy=false;message(e);locate7(e)}\n }\n click('startBatch'")
  sub("bind();bindWeb()","bind();bindWeb();bindGuide()")
  sub("$('loading').hidden=true;play(false);draw()","$('loading').hidden=true;play(false);draw();welcome7()")
  sub('drawFeed(f,t,i)','drawFeed(f,t,i)')
  sub('  drawFeed(f,t,i)\n','  drawFeed(f,t,i);feedback7(f,t,i,index)\n')
  src+='\n'+read('guide7.js')
 }
 return src
}