export const range7={
 height:['镜头离地 mm',60,450,200],pitch:['俯角 °',5,75,32],front:['镜头前移 mm',-100,150,50],fov:['垂直视场 °',30,110,70],
 lx:['雷达前移 mm',-100,100,0],ly:['雷达左移 mm',-100,100,0],yaw:['雷达偏左 °',-180,180,0],bias:['测距偏差 mm',-60,60,0],
 lag:['电机时间常数 ms',5,500,35.35],dead:['启动死区 %',0,40,0],slip:['纵向滑移 %',0,60,0],trim:['右轮增益偏差 %',-30,30,0]
}
export function settings(src={}){
 if(!src||typeof src!=='object'||Array.isArray(src))throw Error('calibration 应为参数对象')
 for(const k of Object.keys(src))if(!Object.hasOwn(range7,k))throw Error('未知标定字段 '+k)
 return Object.fromEntries(Object.entries(range7).map(([k,[name,min,max,v]])=>{
  const x=Object.hasOwn(src,k)?src[k]:v
  if(!Number.isFinite(x)||x<min||x>max)throw Error(name+' 应为 '+min+' 至 '+max)
  return [k,x]
 }))
}
export const nominal=settings()
const rad=Math.PI/180
export function lens(q=nominal){
 const base=q.front,d=q.height-17,s=Math.sin(q.pitch*rad),c=Math.cos(q.pitch*rad),f=240/Math.tan(q.fov*rad/2)
 return {base,d,s,c,f,H:[0,base*c-d*s,base*(f*s-240*c)+d*(f*c+240*s),-d,0,d*320,0,c,f*s-240*c]}
}
export function lidarAt([x,y,h],q=nominal){
 const a=h*rad
 return [x+q.lx*Math.cos(a)-q.ly*Math.sin(a),y+q.lx*Math.sin(a)+q.ly*Math.cos(a),h+q.yaw]
}
export function wheel(cmd,j,last,q=nominal){
 if(!cmd)return last*.53
 const k=q.lag===35.35 ? .21:1-Math.exp(-1000/(120*q.lag))
 return last+(cmd*(j?1+q.trim/100:1)-last)*k
}
