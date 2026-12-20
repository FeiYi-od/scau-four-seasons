// SPDX-License-Identifier: MIT
// Inventory of the *compiled* static campus and all anchor heights, without loading a renderer.
import {writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {groundProbe} from '../../../src/adapters/mapGroundSite'
import {WaterField} from '../../../src/content/water'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {modelOwner} from '../../../src/content/modelRegions'
import {modelRegions} from '../../campus/model-regions'
const [out,requests]=process.argv.slice(2)
assert(out,'usage: survey.ts OUT.json [extra-points.json]')
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,atlas=d.atlas!
const regions=modelRegions(d)??[],sources=s.layers?.regionSites??[]
const sites=sources.map(r=>{
  const owner=modelOwner(d,r.asset),stream=regions.find(m=>m.asset===r.asset)
  const limits='bounds' in r?r.bounds:stream?.bounds
  const cuts=s.layers?.cuts?.sites.find(v=>v.asset===r.asset&&v.site===r.site)
  const total=(rows:{drop:[number,number][]}[])=>rows.reduce((n,r)=>n+r.drop.reduce((m,q)=>m+q[1],0),0)
  return {id:r.site,asset:r.asset,owner:owner?.id,name:owner?.name,p:owner?.p,yaw:owner?.yaw??0,
    turn:owner?.body?.rotation,path:d.models[r.asset].path,digest:r.sha256,bytes:d.models[r.asset].bytes,
    mode:cuts&&(cuts.physical.length||cuts.render.length||cuts.grid.length)?'inset':'addition',region:!!stream,bounds:limits,
    terrain:cuts?.grid.length??0,roots:cuts?.trees?.length??0,retire:cuts?.retire,
    removedFaces:total(r.render),removedContacts:total(cuts?.physical??[])}
})
const water=WaterField.for(d,s)
function support(x:number,y:number,z:number){
  const {nearest:n,layers}=groundProbe(d,s,water,[x,z],y)
  return n?{id:n.id,y:n.p[1],delta:n.dy,material:n.material,shape:n.shape,layers:layers.length}:null
}
const list=[...d.entities.filter(e=>e.anchor).map(e=>({id:e.id,name:e.name,p:e.p,target:e.anchor?.target})),
  ...(requests?JSON.parse(readFileSync(requests,'utf8')):[])]
const points=list.map(e=>{
  const [x,y,z]=e.p
  return {...e,support:support(x,y,z)}
})
const files=Object.entries(d.models).filter(([asset])=>d.entities.some(e=>e.view?.asset===asset&&
    e.view.kind==='model'&&!e.ride&&(!e.body||e.body.mode==='fixed')))
    .map(([asset,v])=>{
      const owners=d.entities.filter(e=>e.view?.asset===asset)
      return {asset,...v,owners:owners.map(e=>e.id),origins:owners.map(e=>e.p)}
    })
writeFileSync(out,JSON.stringify({schema:1,source:atlas.source,geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,
  pages:atlas.pages.length,triangles:atlas.triangles,layers:atlas.layers?.map(r=>r.path),trees:atlas.trees,sites,files,points},null,2)+'\n')
console.log(sites.length,'site records,',regions.length,'regions,',points.length,'points,',files.length,'fixed assets')
