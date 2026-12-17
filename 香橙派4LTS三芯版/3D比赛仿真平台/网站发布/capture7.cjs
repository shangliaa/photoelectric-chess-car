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
 p.setDefaultTimeout(9500)
 const pages=[],first=s=>p.locator(s).first(),hit=s=>first(s).click()
 async function shot(title,how,success,targets,w=920,h=525){
  const panel=first(targets[0])
  await panel.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}))
  await p.waitForTimeout(180)
  const boxes=[]
  for(const sel of targets){
   const b=await first(sel).boundingBox()
   if(!b||b.y<0||b.y+b.height>903)throw Error(title+' '+sel+' '+JSON.stringify(b))
   boxes.push(b)
  }
  const x0=Math.min(...boxes.map(b=>b.x)),x1=Math.max(...boxes.map(b=>b.x+b.width)),y0=Math.min(...boxes.map(b=>b.y)),y1=Math.max(...boxes.map(b=>b.y+b.height))
  w=Math.min(1440,Math.max(w,x1-x0+40));h=Math.min(900,Math.max(h,y1-y0+40))
  const clip={x:Math.max(0,Math.min(1440-w,(x1+x0-w)/2)),y:Math.max(0,Math.min(900-h,(y0+y1-h)/2)),width:w,height:h}
  await p.evaluate(rects=>{
   const overlay=document.createElement('div')
   overlay.id='highlight7'
   document.body.append(overlay)
   overlay.setAttribute('popover','manual');overlay.style='position:fixed;inset:0;background:transparent;pointer-events:none;border:0;margin:0;padding:0;width:100vw;height:100vh'
   for(const b of rects){
    const r=document.createElement('div')
    r.style='position:absolute;border:4px solid #ff394b;box-shadow:0 0 0 1px #fff9;border-radius:7px;left:'+(b.x-5)+'px;top:'+(b.y-5)+'px;width:'+(b.width+10)+'px;height:'+(b.height+10)+'px'
    overlay.append(r)
   }
   overlay.showPopover()
  },boxes)
  const pic=await p.screenshot({type:'jpeg',quality:91,clip})
  await p.evaluate(()=>document.getElementById('highlight7').remove())
  pages.push([title,how,success,pic.toString('base64')]);console.log(title)
  fs.writeFileSync('dist/guide7.json',JSON.stringify(pages))
 }
 await shot('先试一局，不用上传文件','关闭指引后，点左下角「开始比赛」。同一按钮可暂停。初次加载工程需要一点时间。','先看顶部倒计时，再看右侧车载画面。只想试车，保留默认阵容即可。',['#play','#step'],850,480)
 await click('step');await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='00:00.1')
 await shot('用单步确认程序在运行','点开始旁的单步一次，推进 100 ms。保留种子 2615，重新布阵时可以比较不同设置。','左侧已用时间变成 00:00.1。想换布局再点种子旁的骰子。',['#elapsed','#seed'],780,434)
 await shot('打开车辆配置或查模板','点击右上角「队伍导入 / 配置」。想先下载源码、开发包或再次看本指引，点击「使用说明」。','进入配置后，电脑上左边为甲队、右边为乙队，手机上按上下排列。',['#setup','#manual'],810,435)
 await click('setup')
 await shot('先确认必填项','队名、控制器和车身参数已预填。质量单位为 kg，长度为 mm，满速为 mm/s。只改甲队时，乙队可以保持默认。','推板宽度和底盘宽度是两个尺寸。修改推板后，请重新核对含板车长。',['#teams article:first-child .grid'],760,455)
 await shot('保存自己的硬件参数','点「导出硬件」生成 team.json。修改标定参数后也可在此导出。想验证文件，就重新选择它并应用，再打开配置核对。','已选 JSON 中的同名字段会覆盖表单。要在原值上微调，先应用再重新打开，避免反复选入旧文件。',['#teams article:first-child .kit button'],760,430)
 const goal=first('.requirements select')
 await goal.selectOption({index:1})
 await shot('下载整队示例，原样导入','在文件检查中选「完整队伍」，点下载完整示例 ZIP。甲队是 STM32，乙队是 ESP32。点「选择文件」选刚下载的 ZIP，无需解压。','整队需硬件 JSON、策略和整车模型。只换一项请选择「按控制器判断」或「仅换外观」。',['.requirements','#team0'],750,430)
 const dl=p.waitForEvent('download');await hit('.requirements button')
 const path=await (await dl).path()
 await hit('#form .primary')
 await first('#team0.invalid7').waitFor()
 await shot('看到红框，先补对应文件','复现方式：选「完整队伍」但留空，直接点应用。页面会跳到缺项。现在选择上一步的队伍 ZIP，或按 Ctrl 同时选三个文件。','红框消失后再次应用。选错策略时，检查是否同时选了两种语言。',['#team0','.why7'],735,425)
 await p.setInputFiles('#team0',{name:'stm32-team.zip',mimeType:'application/zip',buffer:fs.readFileSync(path)})
 await shot('把队伍装入赛场','确认文件名是 stm32-team.zip，再点底部「应用并重新布阵」。这会重开比赛，先保存需要的旧回放。','记分牌应出现 STM32 DEMO。再次打开队伍配置，查看导入的实际参数。',['#form .primary'],820,455)
 await hit('#form .primary');await p.waitForSelector('#config',{state:'hidden'})
 await click('setup');await hit('.design summary');await hit('.design button')
 await first('.viewport canvas').waitFor()
 await shot('旋转模型，检查碰撞体','展开「三维装配」，点生成三维预览。用鼠标拖动旋转，滚轮缩放。换自己的 STEP 时先单选模型，再选择朝向。','蓝线是底盘，绿线是推板。平板填 0°，工程浅 V 填 14°。模型外形不会自动生成精细碰撞。',['.design .ioGrid','.viewport'],760,510)
 await hit('.design summary');await hit('.reality summary')
 await shot('标定相机和雷达','展开「实车标定」。从驱动轮轴中点量安装位置，前移和左移为正。相机高度从地面量到镜头中心，俯角从水平向下量。','左图为相机侧视，右图为雷达俯视。改变俯角或雷达偏角，观察射线和棋面近界。',['.reality canvas','.reality output'],750,435)
 await first('[data-param=pitch]').fill('38')
 await first('[data-param=slip]').fill('10')
 await shot('用实测轮程估计滑移','试填俯角 38°、滑移 10%。直线测试中若两轮平均轮程 1000 mm，车身实际前进 900 mm，可先用 10% 做对照。','电机时间常数可取速度达到稳态约 63% 的耗时。参数仅作示例，改完后点应用。',['.reality .ioGrid'],760,540)
 await hit('#form .primary');await p.waitForSelector('#config',{state:'hidden'})
 await click('sensors');await click('step');await p.waitForFunction(()=>document.querySelector('#elapsed').textContent==='00:00.1')
 await shot('对比传感器和车身反馈','单步后选择甲队。位移速率由最近约半秒的车身位置变化得到，前束是雷达零度测距，左右轮显示编码里程。','运行数秒后暂停。碰撞、转弯和滑移都会让车身位移小于轮程，标定时选无碰撞直线段。',['#coords','#actual7'],720,440)
 await shot('切换视角和视野','左侧工具从上到下是总览、顶视、跟车、车载、轨迹和视野。点视野按钮，再点顶视。手机上工具栏在场地下方。','彩色射线表示相机水平方向示意。需要检查识别效果时，请以右侧车载画面和检测框为准。',['.tools'],770,452)
 await p.selectOption('#filter','SYS')
 await shot('检查下位机指令','使用示例队伍单步后，在下方事件记录查看 SYS。PWM 是带方向的占空计数，ENC 是累计编码计数。','继续运行后每半秒更新一条。STM32 默认周期 1000，300 表示 30%，负号代表反转。',['#log'],1220,455)
 await click('manual')
 await shot('下载源码与开发工具','在「使用说明」下载 SDK，解压后单选 stm32.wasm 或 esp32.wasm 即可运行。自己编译时按包内 README 操作，上传 drive.wasm。','SDK 压缩包包含多份源码，不能当成整队包上传。Python 工程则一起选 main.py 和 aim.py。',['#getSDK'],810,470)
 await p.keyboard.press('Escape');await click('setup');await hit('.bench summary')
 await hit('.bench button')
 await first('.bench textarea').fill('function decide(obs) {\n  return [40,40];\n}')
 await shot('编写自己的控制策略','展开「工程联调」，选择 JS，载入示例，改成图中的直行函数后点「采用编辑内容」。再点应用，单步验证。','只在输入框里编辑不会替换当前策略。自定义轮速脚本和视觉 ONNX 需要分开测试。',['.bench textarea','.bench button:nth-of-type(2)'],740,435)
 await hit('.bench button:nth-of-type(2)')
 await hit('.bench input[type=checkbox]')
 await first('.bench .ioGrid').locator('input').last().fill('22')
 await shot('测试延迟和编码反馈','勾选虚拟指令链路。试用延时 100 ms、丢包 0%、超时 300 ms、上限 22%。轮径和每圈计数按轮端实测值填写。','应用后连续单步两次。第一步等待首包，第二步输出不超过 22%。板型名称只标识链路。',['.bench .ioGrid'],725,430)
 await hit('#form .primary');await p.waitForSelector('#config',{state:'hidden'})
 for(let n=1;n<=2;n++){await click('step');await p.waitForFunction(n=>document.querySelector('#elapsed').textContent==='00:00.'+n,n)}
 assert((await p.innerText('body')).includes('执行 22.0/22.0'))
 await click('setup');await click('default0');await p.selectOption('#det','onnx')
 await shot('单独验证视觉模型','甲队恢复默认并保留三端工程。先用甲队视觉里的真实 ONNX 选项测试内置模型。自备模型时在文件检查中选「自备视觉模型」并上传 .onnx。','使用虚拟相机 H。应用后点单步，检查 SYS 推理模式。自备模型需匹配说明中的输入输出及类别。',['#det','#cal'],825,460)
 await p.keyboard.press('Escape');await click('replays')
 await shot('保存实验，准备下一次对照','暂停后打开「回放 / 导出」。导出 JSON 用于重新载入，导出 CSV 用于比较数据。回看本场时拖动时间轴，再点返回现场。','将队伍包和硬件 JSON 单独保存。回放不包含策略源码、外观与视觉权重。',['#save','#csv','#live'],790,435)
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close())
