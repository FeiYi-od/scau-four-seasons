// SPDX-License-Identifier: MIT
// Compile the actual campus in a new local directory without editing tracked engine files.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync,
        symlinkSync, realpathSync} from 'node:fs'
import {resolve, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const here = fileURLToPath(new URL('.', import.meta.url))
const [engine = resolve(here,'../../../engine'), layout = resolve(here,'../湖上列阵/build/fleet.json'),
  model = resolve(here,'../雪风号.glb')] = process.argv.slice(2)
const read = path => JSON.parse(readFileSync(path,'utf8'))
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const report = read(layout), atlas = read(join(engine,'content/campus/atlas.json'))
if (report.waterSHA256 !== sha(join(engine,'content/campus/hydrology.json')) ||
    report.geometrySHA256 !== atlas.geometry.sha256 || report.surfaceSHA256 !== atlas.contact.sha256 ||
    report.shipSHA256 !== sha(model)) throw Error('地图或模型版本不同，请重建列阵文件')
const source = readFileSync(join(engine,'src/view/campus.ts'),'utf8')
function insert(src, marker, extra) {
  if (src.split(marker).length !== 2) throw Error('请核对五山地图接口 '+marker)
  return src.replace(marker,marker+'\n'+extra)
}
let patched = insert(source,'export class Landscape{','  private lakeDisplay?: (eye:T.Vector3)=>void')
patched = insert(patched,'scene.add(this.stage)','    this.lakeDisplay=installLakeDisplay(scene,params)')
patched = insert(patched,'update(eye:T.PerspectiveCamera,velocity:Vec,time:number,indoors:boolean){',
  '    this.lakeDisplay?.(eye.position)')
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
const target = join(stage,'src/view/lake-demo')
mkdirSync(target)
copyFileSync(layout,join(target,'fleet.json'))
copyFileSync(join(here,'../湖上列阵/fleet.mjs'),join(target,'fleet.mjs'))
copyFileSync(join(here,'campus.mjs'),join(target,'campus.mjs'))
writeFileSync(join(stage,'src/view/campus.ts'),
  "import {installLakeDisplay} from './lake-demo/campus.mjs'\n"+patched)
execFileSync(process.execPath,['scripts/build.mjs','--map=campus','--dev'],{
  cwd:stage,stdio:'inherit',env:{...process.env,WUSHAN_OUTPUT:'dist'}})
copyFileSync(model,join(stage,'dist/yukikaze.glb'))
console.log('cd "' + stage + '"')
console.log('node scripts/serve.mjs')
console.log('http://127.0.0.1:4187/?yukikaze=all')
