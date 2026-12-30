// SPDX-License-Identifier: MIT
// Run from engine/. Read the active contact grid, not a Blender DSM or
// an uncorrected height raster. No writes to the campus or WSP archive.
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {compile} from '../../../../src/content/compiler.ts'
import {loadSources} from '../../../../src/content/load.ts'
import {surfaceFor} from '../../../../src/content/surface.ts'
import {SpatialPages} from '../../../../src/adapters/mapGeometryPages.ts'
import {visibleBed} from './ground.mjs'

const out=process.argv[2]
assert(out,'survey.mjs output.json')
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)
const id='campus.plot.693376767',el=s.layers.elevation
const ref=JSON.parse(readFileSync('../models/heishan_lane/assembly.json')).reference
const [X,N,H]=ref.origin,angle=ref.yawDeg*Math.PI/180,C=Math.cos(angle),S=Math.sin(angle)
const xyz=(u,v)=>[X+C*u-S*v,-N-S*u-C*v]
const uv=(x,y,z)=>[C*(x-X)-S*(z+N),-S*(x-X)-C*(z+N),y]
assert(def.entities.some(e=>e.id===id))
const p=[X,+(H-6.13).toFixed(5),-N]
const cm=v=>Math.round(v*100)
const grid={x:-296,z:464,step:.5,rows:[]}
for(let z=grid.z;z<=518;z+=grid.step){
  const row=[]
  for(let x=grid.x;x<=-192;x+=grid.step)row.push(+s.height(x,z).toFixed(6))
  grid.rows.push(row)
}
// Two matching crowns in the active forest. The 12 undergrowth points
// in the .blend do not have separate tree IDs in the contact table.
const trees=[]
for(const [i,x,z,u,v] of [[9600,-23070,48450,-5.7,12],[13379,-25740,48670,-6.7,27]]){
  const old=Array.from(s.trees.slice(i*6,i*6+3),cm)
  const [a,b]=xyz(u,v).map(cm),h=cm(s.height(a/100,b/100))
  assert(old[0]===x&&old[2]===z||old[0]===a&&old[2]===b)
  trees.push([i,x,i===9600?-473:-466,z,a,h,b])
}
const entry=[]
for(const u of [1.72,2,2.5,3]){
  const t=s.levels(...xyz(u,28.3)).find(q=>q.id.startsWith('surface.architecture-entry-1-693376767.'))
  assert(t)
  entry.push(cm(t.y))
}
assert.deepEqual(entry,[-457,-440,-423,-406])
const blocks=new SpatialPages(def.atlas,'.'),render=[],removed={}
const visible=blocks.near(-252,482,33)
function retire(role,tri){
  // The signed WSP contains a continuous 51 m slab and independent
  // openings. Preserve it across the stairwell, also the plinth,
  // cornice, structural piers, entrance, canopy and adjacent returns.
  if(!['balcony','window','detail'].includes(role))return false
  if(!tri.every(([u,v,h])=>u>=2.69&&u<=4.04&&v>2.76&&v<53.86&&h>=-3.55&&h<11.08))return false
  return tri.every(([,v])=>v<26.69)||tri.every(([,v])=>v>29.92)
}
for(const r of visible){
  for(const {chunk,fragment,part,position:t} of blocks.blocks(r)){
    const [faces,x,y,z,d]=part,drop=[]
    el.adjust(r.page,fragment,t)
    for(let i=0;i<faces;i++){
      const owner=el.component(r.page,fragment+i)
      if(owner?.host!==id)continue
      const tri=[0,3,6].map(k=>{
        const n=i*9+k
        return uv(x+d*t[n],y+d*t[n+1],z+d*t[n+2])
      })
      if(!retire(owner.role,tri))continue
      removed[owner.role]=(removed[owner.role]??0)+1
      const prev=drop.at(-1)
      if(prev&&prev[0]+prev[1]===i)prev[1]++
      else drop.push([i,1])
    }
    if(drop.length)render.push({page:r.page,chunk,fragment,faces,drop,lower:[]})
  }
}
assert.deepEqual(removed,{balcony:472,window:160,detail:792})
const service=s.roads.meta.roads.find(([key])=>key==='854849171.0')
assert(service&&service[2]===5)
const [[ax,az],[bx,bz]]=service[4].slice(1,3)
const z=486,x=ax+(bx-ax)*(z-az)/(bz-az)
const start=[+x.toFixed(5),+s.height(x,z).toFixed(5),z]
const vehicles=def.entities.filter(e=>e.ride&&e.p[0]>-288&&e.p[0]<-198&&e.p[2]>475&&e.p[2]<515)
console.log('NQ-007',p,removed,'west curb',x-2.5,'trees',trees,'vehicles',vehicles.length)
const ground=visibleBed(def.atlas,s)
writeFileSync(out,JSON.stringify({p,grid,ground,trees,render,entry,start,vehicles:vehicles.map(e=>e.p)}))
