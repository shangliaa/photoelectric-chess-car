const {open,snap,txt,ROOT}=require('./common.cjs')
const DEMO=ROOT+'/3D比赛仿真平台/仿真平台教学演示'
;(async()=>{
 const {p,home,close}=await open()
 try{
  await p.goto(home);await p.waitForSelector('#loading',{state:'hidden'});await p.waitForTimeout(600)
  await p.click('#setup');await p.waitForTimeout(500)
  // 多文件 Python 工程
  await p.setInputFiles('#team0',[DEMO+'/02-控制算法/main.py',DEMO+'/02-控制算法/aim.py']);await p.waitForTimeout(500)
  console.log('py files=',await txt(p,'#info0'),'|',await p.locator('#teams article').first().locator('.requirements div').innerText(),'| engine=',await p.inputValue('#engine0'))
  await snap(p,'python',['.requirements','#team0','#info0'],'#team0')
  // C 示例 wasm
  await p.click('#default0');await p.waitForTimeout(300)
  await p.setInputFiles('#team0',DEMO+'/08-联调示例/demo-c.wasm');await p.waitForTimeout(500)
  console.log('wasm files=',await txt(p,'#info0'),'| engine=',await p.inputValue('#engine0'))
  await snap(p,'wasm',['.requirements','#team0','#info0'],'#team0')
 }finally{await close()}
})().catch(e=>{console.error(e);process.exit(1)})
