const {chromium}=require('playwright-core'),fs=require('fs'),assert=require('assert/strict'),http=require('http')
const server=http.createServer((req,res)=>{
 const f=decodeURIComponent(req.url.split('?')[0].split('/').pop())||'index.html'
 if(!fs.existsSync('dist/'+f)||f.includes('..'))return res.writeHead(404).end()
 const type={html:'text/html; charset=utf-8',js:'application/javascript',mjs:'application/javascript',wasm:'application/wasm',json:'application/json'}[f.split('.').pop()]
 res.setHeader('Content-Type',type||'application/octet-stream')
 fs.createReadStream('dist/'+f).pipe(res)
})
;(async()=>{
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok))
 const home='http://127.0.0.1:'+server.address().port+'/'
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',args:['--enable-unsafe-swiftshader']})
 try{
 let p=await b.newPage({viewport:{width:1440,height:900}})
 p.setDefaultTimeout(90000);p.on('dialog',d=>d.accept())
 p.on('pageerror',e=>console.error('PAGE',e.message.slice(0,400)))
 p.on('request',r=>{if(!r.url().startsWith(home)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:')) console.error('external',r.url().slice(0,110))})
 p.on('console',m=>{if(m.type()!=='warning')console.log(m.type(),m.text().slice(-550))})
 const click=s=>p.click('#'+s),txt=s=>p.textContent('#'+s),wait=async()=>{await p.waitForFunction(()=>document.querySelector('#waitEngine').open===false);if(await p.isVisible('#toast'))throw Error(await txt('toast'))}
 await p.addInitScript(()=>localStorage.setItem('opto-tour-7','1'))
 await p.goto(home)
 await p.waitForSelector('#loading',{state:'hidden'})
 assert((await txt('rev')).includes(fs.readFileSync('../verified-source.txt','utf8').trim()))
 await click('manual')
 const dl=p.waitForEvent('download')
 await click('getSDK')
 assert.deepEqual(fs.readFileSync(await (await dl).path()),fs.readFileSync('OPTOMECH-SDK.zip'))
 await click('toTeams')
 await p.setInputFiles('#team0','stm32-team.zip')
 await p.setInputFiles('#team1','esp32-team.zip')
 await p.click('#form .primary')
 await p.waitForSelector('#config',{state:'hidden',timeout:8000})
 await click('step');await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='00:00.1',null,{timeout:6000})
 const text=await p.innerText('body')
 console.log(text.split('\n').filter(x=>x.includes('PWM')))
 assert(text.includes('STM32 PWM')&&text.includes('ESP32 PWM'))
 await p.selectOption('#speed','8×');await click('play')
 await p.waitForFunction(()=>/ENC -?[1-9]/.test(document.body.innerText),null,{timeout:15000})
 console.log('encoders moving')

 await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='02:00.0',null,{timeout:200000})
 console.log('SDK + STM32 / ESP32', (await p.innerText('body')).slice(0,145))
 await click('reset');await click('step')
 await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='00:00.1')
 console.log('RESET OK')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
