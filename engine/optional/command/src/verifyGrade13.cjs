// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict')
const {def,P,report,image}=require('./testSimulation.cjs')
const {checkTerrain,slotId,terrain}=require('./terrainRevision.js')
const {linePoints,gates}=require('./breakthrough.js')
const {layout}=require('./campusLayout.js')

module.exports=(async()=>{
 const {surfaceFor}=await import('../../../src/content/surface.ts')
 const {RoadPlanner}=await import('../../../src/systems/roadPlanner.ts')
 const {closeWallCells,confirmWidth}=await import('../tools/surface.mjs')
 const surface=surfaceFor(def),planner=new RoadPlanner(surface,def.entities)
 const anchors=[...linePoints,...layout.points,...gates.flat(),...layout.spawns.flat()]
 const [a,b]=linePoints[0]
 // The Huashan objective must stay on the surveyed Huashan Road approach.
 // A connected cell alone could be in a narrow yard behind the junction.
 const approach=surface.roads.meta.roads.find(r=>r[0]==='1062376768.0')
 assert.ok(approach,'missing Huashan approach')
 const centre=approach[4]
 assert.ok(centre.slice(1).some(([x,z],i)=>{
  const [u,v]=centre[i],dx=x-u,dz=z-v,len=dx*dx+dz*dz
  if(!len)return false
  const t=Math.min(1,Math.max(0,((a-u)*dx+(b-v)*dz)/len))
  return Math.hypot(a-u-t*dx,b-v-t*dz)<=approach[2]/2
 }),'Huashan objective left its named carriageway')
 for(const [x,z] of [...anchors,[-1445,-368]]){
  assert.ok(Math.abs(P.height(x,z)-planner.surfaceAt(x,z))<=.005001,'grade '+x+','+z)
 }
 for(const [x,z] of anchors)for(const r of [.4,1.15,1.4,1.65]){
  assert.ok(P.connected(a,b,x,z,r),'unreachable '+x+','+z+' at '+r)
  assert.ok(P.connected(x,z,a,b,r),'no return '+x+','+z+' at '+r)
 }
 for(const [x,z] of report.verified)assert.ok(confirmWidth(P,(x,z)=>surface.isWet(x,z),x,z))
 assert.equal(report.trees,surface.trees.length/6)
 assert.equal(terrain.revision,checkTerrain(def))
 assert.equal(report.aerial,false)
 assert.equal(image.toString('ascii',1,4),'PNG')
 // A contact layer may change independently of the base ground or WSP.
 const a2={...def.atlas,layers:def.atlas.layers.map((file,i)=>i?file:{...file,sha256:'a'.repeat(64)})}
 assert.throws(()=>checkTerrain({...def,atlas:a2}),/不一致/)
 assert.throws(()=>checkTerrain({...def,version:'another'}),/不一致/)
 assert.throws(()=>checkTerrain({}),/缺少/)
 assert.notEqual(slotId('auto'),slotId('auto',{gameplay:'other'}))
 assert.equal(slotId('manual'),slotId('manual',{...terrain,revision:'visual-only'}))
 const sample=()=>({w:5,h:5,x0:-2,z0:-2,H:new Int16Array(25),foot:new Uint8Array(25).fill(255)})
 const open=sample(),closed=sample()
 assert.equal(closeWallCells({hit:()=>null},open),0)
 assert.equal(closeWallCells({hit:(x,y,z,u,v,w)=>x+u===0&&z+w===0?{solid:true}:null},closed),1)
 assert.equal(open.foot[12],255)
 assert.equal(closed.foot[12],0)
 assert.equal(closed.foot[13],50)
 console.log('Command terrain',report.revision.slice(0,12),anchors.length,'anchors',report.nodes,'walk nodes')
})()
