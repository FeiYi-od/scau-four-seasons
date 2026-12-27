// SPDX-License-Identifier: MIT
// Reproduce the R78 soil/road fork without rebuilding the campus meshes.
// Compare with a current --authoring capture. Explicit storeys, site contacts,
// bridges, water and later road patches are deliberately outside this trace.
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import vm from 'node:vm'
import {gunzipSync} from 'node:zlib'

const [out,...bounds]=process.argv.slice(2)
const [left,north,right,south]=bounds.map(Number)
if(!out||bounds.length!==4||![left,north,right,south].every(x=>Number.isSafeInteger(x)&&x%2===0)||
   left>right||north>south||left< -1600||right>1600||north< -1152||south>832||
   (2+right-left)*(2+south-north)>400000)
  throw Error('bank-source.mjs <new.json> <x0 z0 x1 z1>  (even campus coordinates, up to 100000 nodes)')

const cwd=fileURLToPath(new URL('../../../',import.meta.url))
const rev='d6991615be2ba2b407329827e34f15ae2f6de513'
const pinned=JSON.parse(readFileSync(cwd+'content/campus/upstream.json','utf8'))
if(pinned.rev!==rev)throw Error('Review the campus decoder revision')
const sources={}
function read(name){
  const path='web/source/web/'+name
  const buf=execFileSync('git',['show',rev+':'+path],{cwd,maxBuffer:32*1024*1024})
  const hash=createHash('sha256').update(buf).digest('hex')
  if(pinned.sources[path]!==hash)throw Error('Mismatched decoder input '+path)
  sources[path]=hash
  return buf
}
const unpack=name=>Uint8Array.from(gunzipSync(read(name+'.gz'))).buffer
const parts=['decoder','nav','grade','steps','lamps','relief','detail744','pavement','profile']
const code=parts.map(id=>read('src/'+id+'.js').toString()).join('\n')+
  '\n({readGrade,readDetails744,readPavement,groundModel,rideTerrain})'
const context=vm.createContext({TextDecoder,TextEncoder,atob},{codeGeneration:{strings:false,wasm:false}})
const api=vm.runInContext(code,context,{timeout:30000})
const grade=api.readGrade(unpack('grade')),land=api.groundModel(unpack('assets/campus'))
grade.detail=api.readDetails744(unpack('detail744'),grade)
grade.pavement=api.readPavement(unpack('pavement'))
const labels=['x','z','terrain','elevated','road','detail','steps','support','soil']
const chain=[]
for(let z=north;z<=south;z+=2)for(let x=left;x<=right;x+=2){
  const y=-z,terrain=api.rideTerrain.surface(x,y,land),h=terrain+grade.rise(x,y)
  // See grade.js:elevate (ground kind 4) vs detail744.js:support. The
  // former samples source vertices, here evaluated at the same grid nodes
  // as support for diagnosis. Measure actual visual heights on the WSP.
  const values=[terrain,h,grade.pavement.surface(x,y,h),grade.detail.relief.height(x,y),
    grade.detail.steps.height(x,y),grade.detail.support(x,y,h),grade.pavement.surface(x,y,h,-.028,true)]
  chain.push([x,z,...values.map(v=>v==null?null:Math.round(v*1000)-6130)])
}
writeFileSync(out,JSON.stringify({rev,sources,units:'XZ metres, Y millimetres',labels,chain})+'\n',{flag:'wx'})
console.log('R78 support samples',chain.length)
