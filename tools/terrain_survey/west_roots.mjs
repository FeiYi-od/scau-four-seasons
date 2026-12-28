// SPDX-License-Identifier: MIT
// Run in engine/ via west_roots.py. Read the actual two resident wood loops.
// Derive from the uncalibrated bank even if last season's table is installed.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {Matrix4,Vector3} from 'three'
import {compile} from './src/content/compiler.ts'
import {loadSources} from './src/content/load.ts'
import {surfaceFor} from './src/content/surface.ts'
import {tree,families,family} from './src/view/botany/forms.ts'
import {bankRoots} from './src/view/botany/bankRoots.ts'

const {dir,trees}=JSON.parse(readFileSync(0,'utf8'))
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)
assert(s.west?.court,'requires the fitted WestGrade')
const prior=s.west.survey,L=s.layers,catalog=JSON.parse(readFileSync(trees,'utf8'))
assert.equal(def.version,catalog.world)
const raw=Object.create(s,{west:{value:undefined}})
const forms=[false,true].map(compact=>{
  const wood=[0,1].flatMap(b=>families.map(f=>tree(f,b,compact).wood))
  const rings=wood.map(g=>{
    const p=g.getAttribute('position'),points=[]
    for(let k=0;k<p.count;k++)if(p.getY(k)<-.2)points.push([p.getX(k),p.getY(k),p.getZ(k)])
    return points
  })
  return {rings,base:bankRoots(raw,wood),live:bankRoots(s,wood)}
})
const {x:x0,z:z0,step}=s.shape
const dry=(x,z)=>s.inBounds(x,z)&&!s.isWet(x,z)&&
  !s.omitted(Math.floor((z-z0)/step)*(s.cols-1)+Math.floor((x-x0)/step))
const rows=[]
for(let i=0;i<s.trees.length;i+=6){
  const now=Array.from(s.trees.subarray(i,i+6)),before=Array.from(prior.trees.subarray(i,i+6))
  if(now.every((a,j)=>a===before[j]))continue
  const row=i/6,meta=catalog.rows[row],[x,y,z,w,h,c]=now,bed=s.height(x,z)
  assert(meta.row===row&&meta.basis==='forest'&&meta.p.every((p,j)=>Math.abs(p-now[j])<.00011))
  const cuts=L.cuts.sites.filter(q=>q.trees?.some(v=>v[0]===row))
  assert(cuts.length<=1)
  const site=cuts[0],host=site?.asset??'campus',owner=site?.sha256??''
  const protectedRoot=row>=s.shape.trees||meta.planter||meta.host!==host||owner!==(meta.source??'')||
    !meta.support?.startsWith('surface.ground.')||L.relief.spec.reservedRows?.includes(row)||
    L.fit.frontages.some(q=>q.spec.transplants?.some(v=>v[0]===row))||Math.abs(y-bed)>.12501
  // Same matrix and stable row seed as Forest.populate. No wind at the heel.
  const seed=((Math.imul((x*10)|0,34712189)^Math.imul((z*10)|0,8489509))>>>0)/4294967296
  const matrix=new Matrix4().makeRotationY(i*.243+seed*2.31)
    .scale(new Vector3(w*.25,h*.1,w*(.219+.061*seed))).setPosition(x,y,z)
  let reach=0,closed=dry(x,z)
  const profiles=forms.map(({rings,base,live})=>{
    let stamp=0
    const loops=[0,1].map(b=>rings[family(c)+b*families.length].map(p=>{
      for(const a of p)stamp=Math.imul(stamp,16777619)^Math.round(a*1e6)
      const v=new Vector3(...p).applyMatrix4(matrix)
      reach=Math.max(reach,Math.hypot(v.x-x,v.z-z))
      for(const u of [0,.25,.5,.75,1])closed&&=dry(x+(v.x-x)*u,z+(v.z-z)*u)
      return [v.x-x,v.y-y,v.z-z]
    }))
    return {stamp,loops,base:base(i,matrix),live:live(i,matrix)}
  })
  const d=reach+.003
  rows.push({row,before,now,host,owner,bed,oldBed:prior.height(x,z),profiles,
    protected:!!protectedRoot||!closed,bounds:[x-d,y-3.6,z-d,x+d,y+.4,z+d]})
}
assert(rows.length>0)
const frame={version:1,source:L.relief.spec.source,fit:L.fit.file.sha256,relief:L.relief.file.sha256}
writeFileSync(dir+'/loops.json',JSON.stringify({frame,rows}),{flag:'wx'})
