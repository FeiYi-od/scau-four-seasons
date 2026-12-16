// SPDX-License-Identifier: GPL-3.0-only
// Build against an external copy of stick-sports. Adapters never write into it.
import {createRequire} from 'node:module'
import {fileURLToPath, pathToFileURL} from 'node:url'
import {dirname, resolve} from 'node:path'
import {writeFile} from 'node:fs/promises'

const here = dirname(fileURLToPath(import.meta.url))
const sports = process.argv[2]==='-' ? null : resolve(process.argv[2])
if(!sports){
  const {build} = await import('esbuild')
  await build({
    entryPoints:[resolve(here,'client/app.js')],outfile:process.argv[3],
    bundle:true,minify:true,format:'iife',target:'es2022',legalComments:'inline',
    alias:{'@runtime':resolve(here,'client/practice.js'),
      '@engine':resolve(here,'client/practice.js'),'@player':resolve(here,'client/athlete.js')}
  })
  process.exit(0)
}
const req = createRequire(resolve(sports, 'package.json'))
const {build} = await import(pathToFileURL(req.resolve('vite')).href)
const base = resolve(sports,'src').replaceAll('\\','/')
const adapted = new Set()

function replaceBetween(src, begin, end, insert) {
  const i = src.indexOf(begin), j = src.indexOf(end, i+begin.length)
  if (i < 0 || j < 0) throw Error('运动游戏版本不匹配，找不到 '+begin+' 或 '+end)
  return src.slice(0, i)+insert+src.slice(j)
}

function interiors(source, id) {
  const file = id.replaceAll('\\','/').split('?')[0]
  if (!file.startsWith(base+'/sports/')) return
  const name = file.slice(base.length+8)
  let src = source.replaceAll('\r','')
  const replace = (a,b,s='') => {src = replaceBetween(src,a,b,s)}
  const bg = '    this.ctx.crowd = this.crowd = this.engine.indoor(this.scene, this.arena || this.scene);\n'
  switch (name) {
    case 'basketball-view.js':
      src=src.replace("'1v1 STREET'","'S C A U'").replace("'#1b76d1'","'#cb995f'")
        .replace("'#2589e6'","'#dfae78'").replace("'#ff7b33'","'#443583'")
        .replace("'#ff984f'","'#504490'").replace("'#29405c'","'#4e347d'")
      replace("    s.add(makeSky(", "    const courtW", bg)
      replace("    // 铁丝网围栏", "  buildHoop() {", "  }\n\n")
      break
    case 'badminton-view.js':
      replace("    this.scene.background", "    const court = new THREE.Mesh", bg)
      replace("    this.crowd = buildBadmintonHall", "  buildBall() {", "  }\n\n")
      // Keep the camera inside the actual room. Physics and player coordinates stay intact.
      src = src.replace('back: 3.87, height: 3.83, lookZ: 2.55, lookY: 1.22, fov: 53',
                        'back: 1.24, height: 4.14, lookZ: -1.91, lookY: .61, fov: 72')
      break
    case 'tennis-view.js':
      src = src.replace('back: 7.65, height: 5.5', 'back: 5.38, height: 5.9')
        .replace('lookZ: -3.5, lookY: 0.58, fov: 52','lookZ: -5.7, lookY: 0.12, fov: 65')
      replace("    this.scene.background", "    this.courtMat =", bg)
      replace("    // 广告牌（底线后", "    // 裁判椅")
      replace("    for (const sz of [-1.6, 1.6])", "    // 看台 + 观众")
      replace("    // 看台 + 观众", "    this.sbCanvas =", "    this.flags = [];\n")
      replace("    const frameMat = new THREE.MeshStandardMaterial({ color: '#222831'", "  buildBall() {", "  }\n\n")
      break
    case 'table-tennis-view.js':
      replace("    this.scene.background", "    const mat = new THREE.Mesh(new THREE.PlaneGeometry(7.0", bg)
      replace("    // 赛场周边挡板", "    this.sbCanvas =")
      replace("    const sbMat = new THREE.MeshBasicMaterial({ map: this.sbTex", "  buildBall() {", "  }\n\n")
      break
    case 'volleyball-view.js':
      replace("function buildVenue(scene) {", "  const material = color", "function buildVenue(scene, engine) {\n")
      replace("  const wood = material", "  box(scene, 12, 0.08")
      replace("  pavilion(scene,'volleyball');", "  return crowd;", "  const crowd = engine.indoor(scene, scene);\n")
      src = src.replace("buildVenue(this.scene)", "buildVenue(this.scene, engine)")
      break
    case 'racket-view.js':
      src=src.replace('view.camera.position.copy(cs.pos);',
        'view.camera.position.copy(cs.pos);const span=this.cfg.racketKind==="badminton"?8.15:this.cfg.racketKind==="tennis"?18.65:12;view.camera.position.z=THREE.MathUtils.clamp(cs.pos.z,-span,span);')
      return {code:src,map:null}
    default:
      return
  }
  adapted.add(name)
  return {code:src,map:null}
}

const bundle = await build({
  root:here,base:'./',configFile:false,publicDir:false,logLevel:'error',
  resolve:{alias:{'@sports':base,
    '@runtime':resolve(here,'client/stick.js').replaceAll('\\','/'),
    '@engine':base+'/core/engine.js','@player':base+'/core/stickman.js',
    'three/addons':resolve(sports,'node_modules/three/examples/jsm').replaceAll('\\','/'),
    'three':resolve(sports,'node_modules/three').replaceAll('\\','/')}},
  plugins:[{name:'wushan-indoor-scenes',enforce:'pre',transform:interiors}],
  build:{target:'esnext',write:false,minify:false,cssCodeSplit:false,
    lib:{entry:resolve(here,'client/app.js'),formats:['iife'],name:'Wushan'},
    rollupOptions:{output:{inlineDynamicImports:true}}},
})
const chunk = [bundle].flat().flatMap(b=>b.output).find(o=>o.type==='chunk' && o.isEntry)
if(adapted.size!==5 || !chunk || chunk.dynamicImports.length || chunk.imports.length)
  throw Error('运动场未完整内嵌 '+[...adapted])
// Streaming on stdin avoids a second copy of the 2+ MB bundle in Windows TEMP.
const {execFileSync}=await import('node:child_process')
const exe=process.platform==='win32'?req.resolve('@esbuild/win32-x64/esbuild.exe'):req.resolve('esbuild/bin/esbuild')
const packed=execFileSync(exe,['--minify','--target=es2022','--legal-comments=inline'],{
  input:chunk.code,maxBuffer:24*1024*1024,windowsHide:true})
await writeFile(process.argv[3],packed)
console.log('Indoor adapters', [...adapted].sort().join(' / '))
