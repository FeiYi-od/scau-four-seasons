// SPDX-License-Identifier: MIT
// Check the *photographer's* pose without warping the actor or taking a step.
// An unobstructed capsule over a gap is not standable; neither is a clear
// surface several floors below the eye. Never snap the requested view there.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {dirname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {ready} from '../../../src/kernel/physics'
import {HEIGHT,RADIUS} from '../../../src/kernel/protocol'
import {World} from '../../../src/kernel/world'

// sight.py::standing uses 1.60 m, independently of dynamic player camera bob.
const eyeHeight=1.60,tolerance=.03,down=80
export type Viewpoint={name:string;pose:{eye:Vec}}
export function probe(w:World,view:Viewpoint){
  const {name,pose:{eye}}=view
  assert(Array.isArray(eye)&&eye.length===3&&eye.every(Number.isFinite),'Invalid eye: '+name)
  const foot:Vec=[eye[0],eye[1]-eyeHeight,eye[2]]
  const h=w.physics
  h.refresh(foot)
  h.ensure(foot)
  const hit=(p:Vec,above:number,below:number)=>{
    // support() also queries pages loaded since the last Rapier step, and
    // uses the same sub-centimetre two-edge seam check as the game.
    const r=h.support(p,above,below,['player'])
    return r?{id:r.id,y:r.y,delta:r.y-foot[1]}:null
  }
  const support=hit(foot,tolerance,tolerance)
  const belowFoot=hit(foot,tolerance,down),belowEye=hit(eye,0,down)
  const clear=h.canStand(foot)
  const blocker=clear?null:h.outside(foot)??h.standBlocker(foot,['player'])
  const status=support?(clear?'standing':'blocked'):(clear?'unsupported':'both')
  return {name,eye,foot,support,clear,blocker,belowFoot,belowEye,status} as const
}

export function survey(def:WorldDef,views:Viewpoint[]){
  assert(Array.isArray(views)&&views.length>0,'No camera poses')
  const seen=new Set<string>()
  const w=new World(def)
  try{
    const counts={standing:0,blocked:0,unsupported:0,both:0}
    const rows=views.map(view=>{
      assert(typeof view?.name==='string'&&view.name&&!seen.has(view.name),'Missing or duplicate view: '+view?.name)
      seen.add(view.name)
      const row=probe(w,view)
      counts[row.status]++
      return row
    })
    const a=def.atlas
    // The immutable page signatures let a browser join object chunks to
    // wushan.pick hits without bundling a second scene or guessing by eye.
    const atlas=a&&{revision:a.source,geometry:a.geometry.sha256,contact:a.contact.sha256,
      pages:Object.fromEntries(a.pages.map(page=>[page.slice(0,3).join('/'),page[11]]))}
    return {schema:1,map:def.id,version:def.version,atlas,
      method:{units:'m',eyeHeight,actor:{radius:RADIUS,height:HEIGHT},tolerance,down,
        delta:'surfaceY - footY',tick:0,route:'untested'},counts,rows}
  }finally{w.dispose()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [poses,out,map='campus']=process.argv.slice(2)
  assert(poses&&out,'footing.ts rank/poses.json output.json [map]')
  const views=JSON.parse(readFileSync(poses,'utf8'))
  await ready()
  const report=survey(compile(loadSources(map),map),views)
  mkdirSync(dirname(out),{recursive:true})
  writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.log(report.map,report.version,report.rows.length,report.counts)
}
