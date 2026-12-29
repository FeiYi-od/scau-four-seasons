// Compile the optional session only. The engine and GLTFLoader live in the host.
const {createRequire} = require('node:module')
const fs = require('node:fs')
const path = require('node:path')
const engine = createRequire(path.resolve(__dirname, '../../engine/package.json'))
const {buildSync} = engine('esbuild')
const assets = path.join(__dirname, 'assets')
const out = path.join(__dirname, '试玩候选', 'lab')
const files = ['tiga.glb','target-m1.glb','field-sfx.wav','giant-sfx.wav','three-LICENSE.txt']
const missing = files.filter(name => !fs.statSync(path.join(assets, name), {throwIfNoEntry:false})?.isFile())
if (missing.length) throw Error('请先补齐 assets/ 中的文件 ' + missing.join('、'))

const report = buildSync({
  absWorkingDir: __dirname,
  entryPoints: ['play/src/main.mjs'],
  platform: 'browser',
  format: 'esm',
  target: 'es2022',
  charset: 'utf8',
  bundle: true,
  write: false,
  metafile: true
})
const output = report.outputFiles[0]
if (Object.values(report.metafile.outputs).some(o => o.imports.length))
  throw Error('玩法模块仍引用包外代码')

fs.mkdirSync(out, {recursive:true})
for (const name of files) fs.copyFileSync(path.join(assets, name), path.join(out, name))
fs.writeFileSync(path.join(out, 'main.mjs'), output.contents)
console.log('已生成 试玩候选/lab，共', Object.keys(report.metafile.inputs).length, '个源码模块')
