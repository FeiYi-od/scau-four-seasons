// SPDX-License-Identifier: MIT
// Verify one assembly's live actor, component lookup and browser evidence.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile,hash} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import {mapComponents} from '../../../../src/adapters/mapComponents'

const folder=resolve(process.argv[2])
process.chdir(folder)
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const d=compile(loadSources('campus'),'campus')
const walk=read('roof-walk.json'),proof=read('evidence.json'),source=read('source.json').roof
assert.equal(walk.version,d.version)
assert.equal(proof.version,d.version)
assert.equal(source.status,'game-addition')
const name='taishan-eastlab-roof'
const find=(params:object)=>{
  const result=mapComponents(d,{schema:1,...params})
  assert.ok(result.available)
  return result
}
const parts=find({site:name})
assert.equal(parts.total,7)
const sha=d.models.eastlab.sha256
let primitives=0
for(const item of parts.items){
  assert.equal(item.source.status,'game-addition')
  assert.ok(item.source.contacts?.every(id=>source.contact.added.includes(id)))
  assert.ok(source.objects.some((o:{id:string})=>o.id===item.id))
  for(const draw of item.source.draw??[]){
    const glb={sourceId:item.id,node:draw.node,primitive:draw.primitive,face:0,sha256:sha}
    const hit={point:item.p,glb}
    assert.equal(find({hit}).items[0].id,item.id)
    assert.throws(()=>find({hit:{...hit,glb:{...glb,face:draw.faces}}}),/unlinked-model-pick/)
    assert.throws(()=>find({hit:{...hit,glb:{...glb,primitive:99}}}),/unlinked-model-pick/)
    assert.throws(()=>find({hit:{...hit,glb:{...glb,sha256:'wrong'}}}),/unlinked-model-pick/)
    primitives++
  }
}
const wrong={...d,models:{...d.models,eastlab:{...d.models.eastlab,sha256:'other'}}}
const stale=mapComponents(wrong,{schema:1,site:name})
assert.ok(stale.available&&stale.total===0)
const cameras=read('checks/roof/picks.json')
assert.equal(cameras.length,5)
let mounted=0,base=0
const screenshots=[]
for(const c of cameras){
  assert.equal(c.version,d.version)
  const file='checks/roof/'+c.name+'.jpg'
  screenshots.push({file,sha256:hash(readFileSync(file))})
  for(const hit of c.hits){
    assert.equal(hit.glb.sha256,sha)
    const result=find({hit})
    assert.equal(result.total,1)
    assert.equal(result.items[0].id,hit.glb.sourceId)
    if(result.items[0].site===name)mounted++
    else base++
  }
}
assert.ok(mounted>0&&base>0)
const routes=walk.report.map((r:{route:string;airborne:number;metres:number;checkpoints:{support?:string}[]})=>{
  assert.equal(r.airborne,0)
  const floors=new Set(r.checkpoints.map(p=>p.support))
  assert.equal([...floors].filter(v=>v&&/^east\.access\.run[01]\.t\d+$/.test(v)).length,24)
  assert.ok(floors.has('east.access.turn')&&floors.has('east.access.sill'))
  return {route:r.route,metres:r.metres,checkpoints:r.checkpoints.length}
})
assert.deepEqual(routes.map((r:{route:string})=>r.route),['steps','ramp'])
const cores=[]
if(process.argv.includes('--cores')){
  assert.equal(source.cores?.length,6)
  for(const c of source.cores)for(const kind of ['up','room']){
    const id=c.id+'.'+kind
    const proof=read('checks/cores/'+id+'.json')
    assert.equal(proof.id,id)
    assert.equal(proof.version,d.version)
    assert.ok(proof.ok&&proof.stage==='return'&&proof.longestAir===0)
    assert.equal(proof.marks.length,c[kind].length*2+1)
    assert.equal(proof.steps,proof.samples)
    const end=proof.marks[c[kind].length]
    assert.equal(end.stage,'outbound')
    assert.deepEqual(end.target,c[kind].at(-1))
    assert.equal(end.support,kind==='up'?c.id.slice(0,6)+'.f6.gallery':'east.room.finish')
    cores.push({id,metres:proof.distance,checkpoints:proof.marks.length,ticks:proof.samples})
  }
  assert.equal(new Set(cores.map(r=>r.id)).size,12)
}
const result={version:d.version,sha256:sha,primitives,mounted,base,routes,...(cores.length?{cores}:{})}
writeFileSync('roof-report.json',JSON.stringify({...result,screenshots},null,2)+'\n')
console.log(JSON.stringify(result))
