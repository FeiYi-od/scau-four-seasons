// SPDX-License-Identifier: MIT
// Build an isolated development copy. No edits to tracked files in engine/.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {cpSync,copyFileSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync,
        symlinkSync,realpathSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const [engine = resolve(here,'../../../engine'), assets = resolve(here,'../湖上试航/build'),
       model = resolve(here,'../雪风号.glb')] = process.argv.slice(2)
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
for (const path of ['scripts','src','content','art','public','docs','optional','next',
                    'package.json','tsconfig.json','LICENSE-MIT','LICENSING.md']) {
  cpSync(join(engine,path),join(stage,path),{recursive:true})
}
symlinkSync(realpathSync(join(engine,'node_modules')),join(stage,'node_modules'),
            process.platform==='win32'?'junction':'dir')
const target = join(stage,'src/app/lake-demo')
mkdirSync(target)
copyFileSync(layout,join(target,'lake.json'))
copyFileSync(join(here,'../前端/shore.mjs'),join(target,'shore.mjs'))
copyFileSync(join(here,'campus.mjs'),join(target,'campus.mjs'))
writeFileSync(join(stage,'src/app/index.ts'),
  "import {installLakeVisit} from './lake-demo/campus.mjs'\n"+patched)
execFileSync(process.execPath,['scripts/build.mjs','--map=campus','--dev'],{
  cwd:stage,stdio:'inherit',env:{...process.env,WUSHAN_OUTPUT:'dist'}})
writeFileSync(join(stage,'dist/yukikaze.glb'),ship)
writeFileSync(join(stage,'dist/lake.html'),offline)
console.log('cd "'+stage+'"')
console.log('node scripts/serve.mjs')
console.log('http://127.0.0.1:4187/?yukikaze=1#here_-7090_-2650_15_0_830')
