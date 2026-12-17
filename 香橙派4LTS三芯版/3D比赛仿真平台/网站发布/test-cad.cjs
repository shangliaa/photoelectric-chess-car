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
 await click('levels');await click('ownCar')
 await p.locator('.kitView:not(.reality) summary').first().click()
 await p.locator('.kitView:not(.reality) button').first().click()
 assert.equal(await p.inputValue('#speed0'),'817')
 const cad=p.locator('.design').first()
 await cad.locator('summary').click()
 await p.setInputFiles('#team0','cad/test.step')
 await cad.locator('input').fill('0')
 await cad.locator('button').first().click()
 await cad.locator('canvas').waitFor({timeout:20000}).catch(async e=>{console.log(await cad.innerText());throw e})
 console.log('STEP',await cad.locator('output').innerText())
 await p.selectOption('#engine0','mix')
 await p.click('#form .primary')
 await p.waitForSelector('#config',{state:'hidden',timeout:12000})
 await click('step');await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='00:00.1')
 await click('setup')
 assert.equal(await p.locator('.design input').first().inputValue(),'0')
 console.log('flat retained')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
