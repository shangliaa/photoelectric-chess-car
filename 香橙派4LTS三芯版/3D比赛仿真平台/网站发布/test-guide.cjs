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
 await p.goto(home)
 await p.waitForSelector('#tour7[open] #guidePic[src]')
 assert.equal(await p.locator('#guideList option').count(),19)
 await click('next7');assert((await txt('guideChapter')).includes('单步'))
 const dl=p.waitForEvent('download')
 await p.click('#tour7 a')
 assert.deepEqual(fs.readFileSync(await (await dl).path()),fs.readFileSync('dist/OPTOMECH-guide.pdf'))
 await p.setViewportSize({width:390,height:844})
 assert(await p.locator('#tour7').evaluate(e=>e.scrollWidth<=e.clientWidth+1))
 await click('try7')
 await p.selectOption('#engine1','custom')
 await p.click('#form .primary')
 await p.waitForSelector('#team1.invalid7',{timeout:6000})
 assert(await p.locator('#team1').evaluate(e=>e.getBoundingClientRect().top<innerHeight))
 await p.setInputFiles('#team1',{name:'main.py',mimeType:'text/plain',buffer:Buffer.from(require('./samples.cjs')['main.py'])})
 await p.click('#form .primary')
 await p.waitForFunction(()=>document.querySelector('.why7')?.innerText.includes('aim.py'),null,{timeout:4000})
 await p.keyboard.press('Escape')
 await p.reload();await p.waitForSelector('#loading',{state:'hidden'})
 assert(!await p.isVisible('#tour7'))
 await click('manual');await p.click('#readme .open7');await p.waitForSelector('#tour7[open]')
 console.log('OK first visit / download / mobile / missing B / missing module / reopen')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
