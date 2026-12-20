// SPDX-License-Identifier: MIT
// Verify that the navigation, contact, source and image checks describe the
// very same assembly. Missing evidence never silently counts as a pass.
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {loadSources} from '../../../src/content/load'
import {compile,hash} from '../../../src/content/compiler'
import {mapComponents} from '../../../src/adapters/mapComponents'

const [root,columns,panes]=process.argv.slice(2).map(v=>resolve(v))
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'))
const audit=read(columns),windows=read(panes)
process.chdir(root)
const def=compile(loadSources('campus'),'campus'),atlas=def.atlas!
const layers=atlas.layers!.map(f=>f.sha256)
const walk=read('campus-walk.json'),proof=read('evidence.json')
assert.equal(def.version,proof.version)
assert.equal(walk.version,def.version)
assert.deepEqual(atlas.layers,proof.layers)
for(const data of [audit,windows]){
  assert.equal(data.source,atlas.source)
  assert.equal(data.geometry,atlas.geometry.sha256)
}
assert.equal(audit.contact,atlas.contact.sha256)
assert.deepEqual(audit.layers,layers)
assert.deepEqual(windows.active.layers,layers)
assert.equal(windows.active.openedSeams,0)
assert.equal(windows.active.introducedOver5cm,0)
assert.equal(windows.active.placement.splitPairs,0)
const {openedSeams,maximumSeam,placement,restoredTo5mm,remainingOver5cm,issues}=windows.active
if(issues){
  const keys=new Set<string>()
  for(const issue of issues){
    const {query,edge,current}=issue
    assert.ok(query.schema===1&&query.face&&edge.length===2&&Math.abs(current)>.05)
    keys.add(JSON.stringify([query.face,edge]))
  }
  assert.equal(keys.size,issues.length)
  assert.equal(issues.length,remainingOver5cm)
  writeFileSync('窗边复查.json',JSON.stringify({schema:1,version:def.version,source:atlas.source,
    geometry:atlas.geometry.sha256,layers,issues},null,2)+'\n')
}
const expected:Record<string,number>={shop:8,steps:116,'steps-return':116,ramp:118,'ramp-return':118}
const paths=walk.results.map((row:{kind:string;checkpoints:unknown[];distance?:number;end?:number[]})=>{
  assert.equal(row.checkpoints.length,expected[row.kind])
  delete expected[row.kind]
  return {kind:row.kind,points:row.checkpoints.length,distance:row.distance,end:row.end}
})
assert.deepEqual(expected,{})
for(const item of audit.placements){
  assert.equal(def.models[item.asset]?.sha256,item.sha256)
  for(const row of item.retiredComponents??[])assert.ok(!row.orphan)
}
const frames=[]
for(const device of ['desktop','mobile']){
  const path='checks/campus/',set=read(path+device+'.json')
  assert.deepEqual(set.errors,[])
  assert.equal(set.samples.length,device==='desktop'?9:5)
  const anchors=device==='desktop'?['east.south','east.landing','east.corridor','east.door','east.room','east.roof']:['east.south','east.room']
  assert.deepEqual(set.samples.map((s:{id:string})=>s.id),[...anchors,'campus.ts13','ts13.entry','ts13.aisle'])
  for(const s of set.samples){
    assert.equal(s.version,def.version)
    const file=join(path,device+'-'+s.id+'.png')
    assert.ok(s.contrast>6&&s.draws&&s.triangles&&s.grounded&&!s.errors.length)
    let source
    if(s.hit?.glb&&['eastlab','ts13'].includes(s.hit.glb.asset)){
      assert.equal(s.hit.glb.sha256,def.models[s.hit.glb.asset].sha256)
      const m=mapComponents(def,{schema:1,hit:s.hit})
      assert.ok(m.available&&m.total===1,'unresolved '+s.id)
      source={id:m.items[0].id,name:m.items[0].name}
    }
    frames.push({device,id:s.id,file,sha256:hash(readFileSync(file)),draws:s.draws,triangles:s.triangles,source})
  }
}
const entrances=['east.south','east.room','ts13.entry'].map(id=>{
  const launch=read('checks/open/'+id+'.json')
  assert.equal(launch.version,def.version)
  assert.ok(launch.id===id&&launch.reached&&launch.end.grounded&&!launch.errors.length)
  assert.ok(launch.origin.hash==='#'+id)
  return launch
})
const gaps=audit.rows.flatMap((row:{name:string;id:string;columns:{reason:string;xz:number[];y?:number}[]})=>
  row.columns.filter(c=>c.reason==='contact-gap').map(c=>({id:row.id,name:row.name,xz:c.xz,y:c.y})))
const report={version:def.version,source:atlas.source,layers:atlas.layers,paths,
  labSeats:{passed:walk.seats.reachable.length,blocked:walk.seats.blocked.length},buildings:audit.summary,gaps,
  glazing:{livePairs:placement.liveSeams,openedSeams,maximumSeam,restoredTo5mm,remainingOver5cm},
  placements:audit.placements,frames,entrances}
writeFileSync('review.json',JSON.stringify(report,null,2)+'\n')
console.log({version:def.version,frames:frames.length,verifiedPicks:frames.filter(s=>s.source).length,
  steps:paths.reduce((n:number,p:{points:number})=>n+p.points,0),remainingGaps:gaps.length,remainingOver5cm})
