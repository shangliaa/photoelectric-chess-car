const fs=require('fs'),es=require('esbuild')
const read=f=>fs.readFileSync(f,'utf8'),b64=f=>JSON.stringify(fs.readFileSync('../小车建模推板/'+f).toString('base64'))
const bundle=(name,define={})=>es.buildSync({entryPoints:['src/'+name+'.js'],external:["vm"],bundle:true,minify:true,format:'iife',write:false,define,legalComments:'inline'}).outputFiles[0].text
const js=bundle('main',{WORKER_CODE:JSON.stringify(bundle('worker')),STL288:b64('差速推板-288mm加宽版/浅V推板-288.STL'),STL144:b64('差速推板/浅V推板.STL')})
fs.writeFileSync('index.html',read('src/index.html').replace('STYLES',()=>read('src/style.css')).replace('APP_CODE',()=>js.replace(/<\/script/gi,'<\\/script')))
console.log('Built offline index.html',fs.statSync('index.html').size)
