// SPDX-License-Identifier: MIT
// Replay only the repository-pinned upstream programs, in memory. The .raw
// snapshots are input data. Neither map packs nor user paths supply code.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import vm from 'node:vm'

const [source,survey]=process.argv.slice(2)
const pin=JSON.parse(readFileSync(new URL('../../../content/campus/upstream.json',import.meta.url)))
if(pin.rev!=='d6991615be2ba2b407329827e34f15ae2f6de513')throw Error('Review the RL44 layout before changing the pinned edition')
const hash=b=>createHash('sha256').update(b).digest('hex')
function upstream(name){
  const key='web/source/web/'+name
  const data=execFileSync('git',['-C',source,'show',pin.rev+':'+key],{maxBuffer:32*1024*1024})
  if(hash(data)!==pin.sources[key])throw Error('Upstream digest mismatch '+key)
  return data
}
const code=['grade','pavement','steps','lamps','relief','detail744']
  .map(k=>upstream('src/'+k+'.js').toString()).join('\n')+'\n({readGrade,readPavement,readDetails744})'
const context=vm.createContext({TextDecoder,TextEncoder,atob},{codeGeneration:{strings:false,wasm:false}})
const api=vm.runInContext(code,context,{timeout:30000})
const data=name=>Uint8Array.from(gunzipSync(upstream(name+'.gz'))).buffer
const detail=data('detail744'),gradeInput=data('grade'),pave=api.readPavement(data('pavement'))
const grade=api.readGrade(gradeInput)
grade.detail=api.readDetails744(detail,grade)
const view=Buffer.from(detail)
if(view.toString('ascii',0,4)!=='W744'||view.toString('ascii',20,24)!=='RL44')throw Error('Unknown relief stream')
const [total,count,blocks,tiles,fineFaces,rimFaces]=Array.from({length:6},(_,i)=>view.readUInt32LE(24+4*i))
const frameTable=stage=>JSON.parse(readFileSync(join(survey,stage,'groups.json'))).ground
const fields=stage=>join(survey,stage,'ground.raw')
// JSON arrays omit grade.split()'s .absolute flag on generated bridge
// geometry. Rebuild from the unassembled stream to preserve that flag.
const input=frameTable('unassembled')
const split=grade.split(input,readFileSync(fields('unassembled')))
const raw=Buffer.from(split.buffer,split.byteOffset,split.byteLength)
verify('split',input,raw)
const prior=structuredClone(input),current=structuredClone(input)
const baked=Buffer.from(raw),ground=Buffer.from(raw)
if(total*42!==raw.length)throw Error('Split and relief editions differ')

// pack_relief.py old_surface() invokes elevate without grade.pavement.
// The live assembler attaches it before the exact same function is called.
grade.elevate('ground',prior,baked)
grade.pavement=pave
grade.elevate('ground',current,ground)
function verify(stage,groups,mesh){
  const bytes=Buffer.from(mesh.buffer,mesh.byteOffset,mesh.byteLength)
  const old=readFileSync(fields(stage)),table=frameTable(stage)
  if(!bytes.equals(old)||JSON.stringify(groups)!==JSON.stringify(table)){
    const mismatch=groups.findIndex((g,i)=>JSON.stringify(g)!==JSON.stringify(table[i]))
    throw Error('Replay differs from '+stage+' at frame '+mismatch+', byte '+bytes.findIndex((n,i)=>n!==old[i]))
  }
  return hash(bytes)
}
const elevated=verify('elevated',current,ground)
const cuts=[],layout=[]
let pos=0,frame=0,start=0,offset=48+blocks*8
const datum=6.13
for(let i=0;i<count;i++){
  pos+=view.readUInt32LE(offset+4*i)
  while(start+input[frame][0]/3<=pos)start+=input[frame++][0]/3
  const g=input[frame],a=prior[frame],b=current[frame],at=42*pos
  const vertices=[]
  for(let p=at;p<at+42;p+=14){
    const east=g[2]+g[5]*raw.readInt16LE(p),north=g[3]+g[6]*raw.readInt16LE(p+2)
    const base=g[4]+g[7]*raw.readInt16LE(p+4),before=base+grade.rise(east,north)
    const high=a[4]+a[7]*baked.readInt16LE(p+4),actual=b[4]+b[7]*ground.readInt16LE(p+4)
    const soil=pave.surface(east,north,before,-.028,true)
    const tile=grade.detail.relief.height(east,north)
    vertices.push({east,south:-north,base:base-datum,rise:before-base,baked:high-datum,soil:soil-datum,
      elevated:actual-datum,tile:tile==null?null:tile-datum})
  }
  cuts.push({frame,face:pos-start,index:pos,ink:raw.readUIntBE(at+6,3),kind:raw[at+9],vertices})
}
const groupCount=input.length,absolute=input.flatMap((group,i)=>group.absolute?[i]:[])
const changed=grade.detail.apply('ground',current,ground)
const detailed=verify('detailed',current,changed)
let rimCount=0
for(let block=0;block<blocks;block++){
  const id=groupCount+block,rim=view.readUInt16LE(48+8*block+6)
  if(!current[id].absolute||current[id][0]/3<rim)throw Error('Missing absolute insert '+id)
  layout.push({frame:id,firstRim:current[id][0]/3-rim,rim})
  rimCount+=rim
}
if(rimCount!==rimFaces)throw Error('Incomplete RL44 rim table')
process.stdout.write(JSON.stringify({proof:{rev:pin.rev,total,count,blocks,tiles,fineFaces,rimFaces,groupCount,absolute,
  split:hash(raw),withoutPavement:hash(baked),elevated,detailed},layout,cuts}))
