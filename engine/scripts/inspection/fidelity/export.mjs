// SPDX-License-Identifier: MIT
import {build} from 'esbuild'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const folder=process.argv[2]
const here=fileURLToPath(new URL('.',import.meta.url))
const txt=p=>readFileSync(p,'utf8')
const report=JSON.parse(txt(join(folder,'metrics.json')))
const models=report.templates.map(v=>JSON.parse(txt(join(folder,v.master+'.json'))))
for(const t of report.templates){
  const {current,mid,near}=t.variants
  assert.equal(current.triangles*t.instances,t.web)
  assert(mid.triangles<=current.triangles)
  assert(mid.metrics.mean>.92&&mid.metrics.topOverlap>.9&&near.metrics.topOverlap>.985)
}
const credits=['content/campus/CREDITS.md','content/campus/LICENSE-MIT','content/campus/LICENSE','content/campus/Apache-2.0.txt',
  'node_modules/three/LICENSE','node_modules/fflate/LICENSE','node_modules/meshoptimizer/LICENSE.md'].map(txt).join('\n\n')
const result=await build({entryPoints:[join(here,'lab.mjs')],bundle:true,charset:'utf8',write:false,minify:true,format:'iife',
  target:['chrome118','safari17'],platform:'browser',legalComments:'inline'})
const content=JSON.stringify({report,models,credits}).replaceAll('<','\\u003c')
const html=txt(join(here,'lab.html')).replace('/*EVIDENCE*/',()=>content).replace('/*APP*/',()=>result.outputFiles[0].text)
writeFileSync(join(folder,'comparison.html'),html,{flag:'wx'})
console.log('comparison.html',Buffer.byteLength(html))
