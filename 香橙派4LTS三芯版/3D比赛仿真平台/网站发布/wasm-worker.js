let instance,obs,pwm,io
const robot=Object.assign(Object.create(null),{
 encoder:i=>{if(i!==0&&i!==1)throw Error('编码器索引应为 0 或 1');return obs.pulses[i]},
 drive_io:(family,l,r,ml,mr)=>{
  if(ml<=0||mr<=0)throw Error('PWM 周期无效')
  pwm=[100*l/ml,100*r/mr]
  io={family:family===1?'STM32':'ESP32',raw:[l,r],max:[ml,mr],enc:obs.pulses}
 },
 millis:()=>Math.round(obs.time*1000),
 lidar:i=>obs.scan[((i%360)+360)%360],
 pose:i=>obs.pose[i]??0,goal:i=>obs.goal[i]??0,
 count:()=>obs.pieces.length,
 piece:(i,k)=>Number(obs.pieces[i]?.[['x','y','own','value','id'][k]]??0),
 bearing:(y,x)=>Math.atan2(y,x)*180/Math.PI,
 motor:(l,r)=>{pwm=[l,r]}
})
self.onmessage=({data})=>{
 try{
  obs=data.obs
  if(!instance){
   const mod=new WebAssembly.Module(data.src)
   for(const a of WebAssembly.Module.imports(mod)){
    if(a.module!=='robot'||a.kind!=='function'||!Object.hasOwn(robot,a.name))throw Error('未知接口 '+a.module+'.'+a.name)
   }
   instance=new WebAssembly.Instance(mod,{robot})
  }
  pwm=null;io=null
  if(typeof instance.exports.decide!=='function')throw Error('缺少 decide 导出，请使用 robot.h')
  instance.exports.decide()
  if(!pwm||!pwm.every(Number.isFinite))throw Error('请调用 motor(左,右) 输出有限数值')
  postMessage(io?{pwm,io}:pwm)
 }catch(e){postMessage({error:'WASM · '+e.message})}
}
