const {chromium}=require('playwright-core'),{pathToFileURL}=require('url')
;(async()=>{
 const b=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader','--no-sandbox']})
 try{
 const p=await b.newPage({viewport:{width:1440,height:900}})
 p.on('console',m=>console.log(m.type(),m.text().slice(0,290)))
 p.on('pageerror',e=>console.log(e.stack.slice(0,600)))
 let full='http://127.0.0.1:18762/'
 const click=id=>p.click('#'+id,{timeout:30000}),snap=name=>p.screenshot({path:'tests/'+name+'.png'}),txt=id=>p.textContent('#'+id)
 for(let [name,url] of [['port',pathToFileURL(process.cwd()+'/index.html').href],['full',full]]){
  await p.goto(url)
  await p.waitForSelector('#loading',{state:'hidden',timeout:60000})
  console.log(name,await txt('loading'),await txt('driver'))
  await snap(name)
  await p.selectOption('#speed',{label:'8×'})
  await click('play')
  await p.waitForFunction(()=>document.querySelector('#time').textContent!='02:00',null,{timeout:60000})
  console.log(await txt('time'),await txt('driver'),await txt('coords'),(await txt('log')).slice(0,500))
  await click('bus');await p.waitForTimeout(1100);await snap(name+'comm')
  await click('play')
  if(name==='full'){
    await click('setup');await snap('setup')
    await p.selectOption('#det','onnx')
    await p.click('#form .primary')
    await click('step');await p.waitForFunction(()=>document.querySelector('#elapsed').textContent!='00:00.0',null,{timeout:60000})
    console.log('onnx',await txt('toast'),await txt('elapsed'),await txt('source'))
  }
 }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
