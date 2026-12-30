// SPDX-License-Identifier: MIT
// Compile against the checkout's campus resources. Only the preview entry changes, in memory.
import {createHash} from 'node:crypto'
import {registerHooks} from 'node:module'
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,realpathSync} from 'node:fs'
import {resolve,join,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const [enginePath = resolve(here,'../../../engine'), assets = resolve(here,'../湖上试航/build'),
       model = resolve(here,'../雪风号.glb')] = process.argv.slice(2)
const engine = realpathSync(enginePath)
const layout = join(assets,'lake.json'), page = join(assets,'雪风号湖上试航.html')
const read = path => JSON.parse(readFileSync(path,'utf8'))
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const lake = read(layout), atlas = read(join(engine,'content/campus/atlas.json'))
const ship = readFileSync(model)
const gltf = JSON.parse(ship.subarray(20,20+ship.readUInt32LE(12)).toString('utf8'))
if (lake.id !== 'campus.water.m736.p206' || gltf.nodes.find(n=>n.name==='Ensign')?.extras?.edition !== 'mosaic' ||
    lake.waterSHA256 !== sha(readFileSync(join(engine,'content/campus/hydrology.json'))) ||
    lake.geometrySHA256 !== atlas.geometry.sha256 || lake.surfaceSHA256 !== atlas.contact.sha256 ||
    lake.shipSHA256 !== sha(ship)) throw Error('请使用洪泽湖、对应版本的五山地图和打码版船模')
const offline = readFileSync(page)
const source = readFileSync(join(engine,'src/app/index.ts'),'utf8')
function insert(src, marker, extra) {
  if (src.split(marker).length !== 2) throw Error('请核对五山地图接口 '+marker)
  return src.replace(marker,marker+'\n'+extra)
}
let patched = insert(source,'control?.attach(hud,input)',
  "  const lakeVisit=params.get('yukikaze')==='1'?installLakeVisit({view,hud,input,world:w,capture}):undefined")
patched = insert(patched,'function advance(displayTime?:number){','    if(lakeVisit?.active)return')
patched = insert(patched,'input.pollPad(dt)',
  '    lakeVisit?.update()')
patched = insert(patched,'function frame(t:number){',
  '    if(lakeVisit?.active){sim=then=t;acc=0;requestAnimationFrame(frame);return}')
patched = insert(patched,'view.frame(dt,fraction);hud.projectGuides()','    lakeVisit?.update()')
const local = resolve(engine,'local')
mkdirSync(local,{recursive:true})
const stage = mkdtempSync(join(local,'yukikaze-'))
console.log('Local build',stage)
// A partial copy of engine/ cannot find the southwest map outside engine/
// or future app resources. Keep all module resolution on the real build.
const target = join(stage,'lake-demo')
mkdirSync(target)
copyFileSync(layout,join(target,'lake.json'))
copyFileSync(join(here,'../前端/shore.mjs'),join(target,'shore.mjs'))
copyFileSync(join(here,'campus.mjs'),join(target,'campus.mjs'))
const app = join(engine,'src/app')
const entry = relative(app,join(target,'campus.mjs')).replaceAll('\\','/')
const stdin = {sourcefile:'index.ts',loader:'ts',resolveDir:app,
  contents:'import {installLakeVisit} from '+JSON.stringify(entry)+'\n'+patched}
const compiler = join(engine,'scripts/build.mjs')
const buildURL = pathToFileURL(compiler).href
const hook = registerHooks({
  load(url,context,next) {
    if (url !== buildURL) return next(url,context)
    const build = readFileSync(compiler,'utf8')
    const marker = "entryPoints:['src/app/index.ts']"
    if (build.split(marker).length !== 2) throw Error('无法定位五山编译器的浏览器入口，需核对引擎版本')
    return {format:'module',shortCircuit:true,
      source:build.replace(marker,()=> 'stdin:'+JSON.stringify(stdin))}
  }
})
process.chdir(engine)
process.argv = [process.execPath,compiler,'--map=campus','--dev']
process.env.WUSHAN_OUTPUT = join(stage,'dist')
try {
  await import(buildURL)
} finally {
  hook.deregister()
}
mkdirSync(join(stage,'scripts'))
copyFileSync(join(engine,'scripts/serve.mjs'),join(stage,'scripts/serve.mjs'))
writeFileSync(join(stage,'dist/yukikaze.glb'),ship)
writeFileSync(join(stage,'dist/lake.html'),offline)
console.log('cd "'+stage+'"')
console.log('node scripts/serve.mjs')
console.log('http://127.0.0.1:4187/?yukikaze=1#here_-7090_-2650_15_0_830')
