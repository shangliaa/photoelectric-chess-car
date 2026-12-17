const fs=require('fs'),{chromium}=require('playwright-core')
;(async()=>{
 const pages=JSON.parse(fs.readFileSync('dist/guide7.json'))
 const b=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'})
 try{
 const p=await b.newPage()
 await p.setContent(`<!doctype html><meta charset="utf-8"><title>OPTOMECH 光电象棋车仿真 · 新手图解</title><style>
 @page{size:1100px 850px;margin:0}
 *{box-sizing:border-box}body{margin:0;background:#eff3f6;color:#142131;font:22px/1.55 "Microsoft YaHei"}
 section{position:relative;break-after:page;width:1100px;height:850px;padding:26px 54px}
 section:last-child{break-after:auto}
 header,footer{display:flex;align-items:center;justify-content:space-between;font-size:16px;color:#455669}
 header strong{font-size:19px;letter-spacing:2px;color:#126454}h1{font-size:34px;margin:12px 0}
 img{display:block;width:992px;height:494px;object-fit:contain;background:#101820;border-radius:12px}
 p{margin:13px 0;line-height:1.48;font-size:21px}p b{color:#126454;margin-right:14px}footer{position:absolute;bottom:20px;left:54px;right:54px;border-top:1px solid #becbd4;padding-top:8px}
 a{color:#126454}</style>`+
 pages.map(([title,how,check,pic],i)=>`<section><header><strong>OPTOMECH　/　光电象棋车</strong><span>仿真操作图解　·　${String(i+1).padStart(2,'0')} / ${pages.length}</span></header>
 <h1>${title}</h1><img src="data:image/jpeg;base64,${pic}"><p><b>操作</b>${how}</p><p><b>核对</b>${check}</p>
 <footer><a href="https://shangliyuqian-optomech-chess-car.ms.show/">打开在线仿真平台 ↗</a><span>参数示例仅供仿真对照　/　2026.12</span></footer></section>`).join(''))
 await p.evaluate(async()=>{await Promise.all([...document.images].map(e=>e.decode()));for(let e of document.querySelectorAll('section'))if(e.querySelector('footer').getBoundingClientRect().top<e.querySelector('p:last-of-type').getBoundingClientRect().bottom)throw Error(e.innerText)})
 await p.pdf({path:'dist/OPTOMECH-guide.pdf',printBackground:true,preferCSSPageSize:true})
 }finally{await b.close()}
})()