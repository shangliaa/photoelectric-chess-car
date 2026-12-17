// 录屏脚本公共工具：本地静态服务器 + Playwright + 截图/区域记录 + 连续帧录制
// 目录约定：本文件位于 仿真平台教学演示/复现录屏/录屏脚本/，截图输出到 ../shots/
const {createRequire} = require('module'), fs = require('fs'), path = require('path'), http = require('http')
const ROOT = path.resolve(__dirname, '../../../..').replace(/\\/g, '/')          // 项目根目录
const WEB = ROOT + '/3D比赛仿真平台/网站发布'
const DIST = WEB + '/dist'
const OUT = path.resolve(__dirname, '..', 'shots').replace(/\\/g, '/') + '/'
fs.mkdirSync(OUT, {recursive: true})
const {chromium} = createRequire(WEB + '/test.cjs')('playwright-core')
const rectFile = OUT + 'rect.json'
let rects = fs.existsSync(rectFile) ? JSON.parse(fs.readFileSync(rectFile, 'utf8')) : {}
function saveRects() { fs.writeFileSync(rectFile, JSON.stringify(rects, null, 1)) }
function serve() {
  const server = http.createServer((req, res) => {
    const f = decodeURIComponent(req.url.split('?')[0].split('/').pop()) || 'index.html'
    if (!fs.existsSync(DIST + '/' + f) || f.includes('..')) return res.writeHead(404).end()
    const type = {html: 'text/html; charset=utf-8', js: 'application/javascript', mjs: 'application/javascript', wasm: 'application/wasm', json: 'application/json'}[f.split('.').pop()]
    res.setHeader('Content-Type', type || 'application/octet-stream')
    fs.createReadStream(DIST + '/' + f).pipe(res)
  })
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)))
}
async function open({skipTour = true} = {}) {
  const server = await serve()
  const home = 'http://127.0.0.1:' + server.address().port + '/'
  const b = await chromium.launch({executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', args: ['--enable-unsafe-swiftshader']})
  const p = await b.newPage({viewport: {width: 1600, height: 900}})
  p.setDefaultTimeout(120000); p.on('dialog', d => d.accept())
  p.on('pageerror', e => console.error('PAGE', e.message.slice(0, 300)))
  if (skipTour) await p.addInitScript(() => localStorage.setItem('opto-tour-7', '1'))
  return {server, b, p, home,
    async close() { await b.close(); server.close() }}
}
const txt = (p, s) => p.textContent(s)
async function snap(p, name, sels = [], scrollSel = null) {
  if (scrollSel) await p.locator(scrollSel).first().evaluate(e => e.scrollIntoView({block: 'center', behavior: 'instant'}))
  await p.waitForTimeout(320)
  rects[name] = {}
  for (const s of sels) { const bb = await p.locator(s).first().boundingBox().catch(() => null); if (bb) rects[name][s] = bb }
  saveRects()
  await p.screenshot({path: OUT + name + '.jpg', type: 'jpeg', quality: 93})
  console.log('snap', name, await txt(p, '#elapsed').catch(() => ''))
}
async function cast(p, prefix) {
  const cd = await p.context().newCDPSession(p); let i = 0
  const dir = OUT + prefix + '_frames/'; fs.mkdirSync(dir, {recursive: true})
  const h = async e => { cd.send('Page.screencastFrameAck', {sessionId: e.sessionId}).catch(() => {}); fs.writeFileSync(dir + (i++) + '.jpg', Buffer.from(e.data, 'base64')) }
  cd.on('Page.screencastFrame', h)
  await cd.send('Page.startScreencast', {format: 'jpeg', quality: 90, everyNthFrame: 1})
  return {async stop() { await cd.send('Page.stopScreencast').catch(() => {}); cd.off('Page.screencastFrame', h); console.log('cast', prefix, 'frames', i); return i }}
}
module.exports = {ROOT, WEB, DIST, OUT, open, snap, cast, txt, fs}
