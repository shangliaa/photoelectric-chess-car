const {open,snap,cast,txt}=require('./common.cjs')
;(async()=>{
 const {p,home,close}=await open()
 try{
  await p.goto(home);await p.waitForSelector('#loading',{state:'hidden'});await p.waitForTimeout(1200)
  await snap(p,'home_fresh',['header','.tools','#dock','#monitor','aside','#board'])
  // 单步确认
  await p.click('#step');await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='00:00.1',null,{timeout:90000})
  await p.waitForTimeout(500)
  await snap(p,'step',['#elapsed','#step','#driver','#monitor','#coords'],'#monitor')
  // 4× 试跑录制
  await p.selectOption('#speed','4×')
  const c=await cast(p,'quickrun')
  await p.click('#play')
  await p.waitForTimeout(9000)
  await p.click('#play');await p.waitForTimeout(600) // 暂停
  await c.stop()
  console.log('paused at',await txt(p,'#elapsed'))
  await snap(p,'pause',['#seek','#elapsed','#monitor','#coords','#play'],'#monitor')
  // 组合通信视图
  await p.click('#bus');await p.waitForTimeout(900)
  await snap(p,'comm',['#bus','#monitor','#feed','#flow'],'#monitor')
  await p.click('#arena');await p.waitForTimeout(400)
  await p.click('#reset');await p.waitForTimeout(600)
 }finally{await close()}
})().catch(e=>{console.error(e);process.exit(1)})
