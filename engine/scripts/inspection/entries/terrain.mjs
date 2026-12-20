// SPDX-License-Identifier: MIT
// Re-sample only the original exterior door corridors. The pinned decoder
// returns authored soil and stair tops separately. Never use visual triangles
// transformed by the new correction as evidence for their own foundation.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync,gzipSync} from 'node:zlib'
import vm from 'node:vm'

const [checkout,dest]=process.argv.slice(2)
if(!checkout||!dest)throw Error('terrain.mjs PINNED_CHECKOUT NEW_FILE.json.gz')
const {rev,sources}=JSON.parse(readFileSync('content/campus/upstream.json'))
const digest=b=>createHash('sha256').update(b).digest('hex')
const doorBytes=readFileSync('content/authoring/structures/entrances.json.gz')
const table=JSON.parse(gunzipSync(doorBytes))
assert.equal(table.source,rev)
const evidence={}
function read(name){
  const path='web/source/web/'+name
  const data=execFileSync('git',['-C',checkout,'show',rev+':'+path],{maxBuffer:32<<20})
  assert.equal(sources[path],digest(data),path)
  evidence[path]=sources[path]
  return data
}
const unpack=name=>Uint8Array.from(gunzipSync(read(name))).buffer
const parts=['decoder','nav','grade','steps','lamps','relief','detail744','pavement','profile']
const code=parts.map(id=>read('src/'+id+'.js').toString()).join('\n')+
  '\n({groundModel,readGrade,readDetails744,readPavement,rideTerrain})'
const ctx=vm.createContext({TextDecoder,TextEncoder,atob},{codeGeneration:{strings:false,wasm:false}})
const api=vm.runInContext(code,ctx,{timeout:30000})
const grade=api.readGrade(unpack('grade.gz')),land=api.groundModel(unpack('assets/campus.gz'))
grade.detail=api.readDetails744(unpack('detail744.gz'),grade)
grade.pavement=api.readPavement(unpack('pavement.gz'))
const {steps,relief}=grade.detail
const samples=new Map(),pitch=6401
function mm(y){return y==null?null:Math.round((y-6.13)*1000)}
function sample(i,j,row){
  if(i<1||j<1||i>=6400||j>=3968)return
  const id=i+j*pitch
  const old=samples.get(id)
  if(old){
    if(!old[5].includes(row))old[5].push(row)
    return
  }
  const x=-1600+i*.5,y=1152-j*.5
  if(grade.zijing(x,y)!=null)return
  const before=api.rideTerrain.surface(x,y,land)+grade.rise(x,y)
  const road=grade.pavement.surface(x,y,before)
  const soil=relief.contact(x,y,road)
  const tread=steps.height(x,y)
  assert.ok(Number.isFinite(soil))
  samples.set(id,[id,mm(tread),mm(soil),mm(road),mm(relief.height(x,y)),[row]])
}
const probes=[]
for(const e of table.items){
  if(e.status!=='exterior')continue
  const path=e.route.centers
  let idx=0
  for(const [x,h,z] of path){
    const original=steps.height(x,-z)
    probes.push([e.row,idx++,mm(original),Math.round(h*1000)])
    // Include a skirt of full survey cells around each flight. Keep the
    // full depth of a platform as well as the last half-metre of the toe.
    const r=Math.min(5,e.width*.5)+1.65
    for(let i=Math.ceil((1600+x-r)*2);i<=Math.floor((1600+x+r)*2);i++){
      for(let j=Math.ceil((1152+z-r)*2);j<=Math.floor((1152+z+r)*2);j++){
        if(Math.hypot(i*.5-1600-x,j*.5-1152-z)<=r)sample(i,j,e.row)
      }
    }
  }
}
const rows=Array.from(samples.values()).sort((a,b)=>a[0]-b[0])
const data={schema:1,course:digest(doorBytes),source:rev,evidence,origin:[-1600,-1152],pitch,step:.5,
  columns:['sample','stepMm','groundMm','roadMm','reliefMm','doors'],rows,probes}
writeFileSync(dest,gzipSync(Buffer.from(JSON.stringify(data)),{level:9}),{flag:'wx'})
console.log('Ground observations',rows.length,'tread cells',rows.filter(r=>r[1]!=null).length,
  'checks',probes.length,'matched',probes.filter(([,i,a,b])=>a!=null&&Math.abs(a-b)<=5).length)
