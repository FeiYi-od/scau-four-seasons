// SPDX-License-Identifier: MIT
import {geometryReader} from '../../../src/adapters/mapGeometry'
import {groundProbe,round} from '../../../src/adapters/mapGroundSite'
import {surfaceFor} from '../../../src/content/surface'
import type {XZ} from '../../../src/content/roads'
import type {Vec} from '../../../src/content/schema'
import type {World} from '../../../src/kernel/world'
import {HEIGHT,RADIUS} from '../../../src/kernel/protocol'
import type {Route,Station} from './accessPlan'

type Level=ReturnType<typeof groundProbe>['layers'][number]
const family=(id:string)=>id.replace(/^(surface\.[\w-]+)\.-?\d+\.-?\d+$/,'$1')
const same=(a:string,b:string)=>family(a)===family(b)
const ignore=['player']

// A family can have several storeys even within ONE page. Neither a single
// contact identifier nor the navigation upper plane disambiguates those.
function select(levels:Level[],layer?:string,y?:number){
  const rows=levels.filter(q=>!layer||q.id===layer||family(q.id)===layer)
  if(y===undefined&&!layer)return {reason:'needs-height-or-layer'}
  if(!rows.length)return {reason:layer?'layer-missing':'no-support'}
  if(y===undefined)return rows.length===1?{level:rows[0]}:{reason:'ambiguous-layer'}
  rows.sort((a,b)=>Math.abs(a.dy!)-Math.abs(b.dy!))
  if(rows[1]&&Math.abs(rows[1].dy!)-Math.abs(rows[0].dy!)<=.005)return {reason:'ambiguous-layer'}
  return {level:rows[0]}
}

export function sectionReader(w:World){
  const s=surfaceFor(w.def)
  if(!s||!w.def.atlas)throw Error('Need installed campus contacts')
  const p=w.physics,read=geometryReader(w.def),walk=p['walk']
  const skin=walk.offset(),rise=walk.autostepMaxHeight()??0
  const method={radius:RADIUS,height:HEIGHT,skin,autostep:rise,headRayRadius:.003,headRayRange:40,
    scope:'Installed contacts and fixed boxes. WSP faces are visual evidence only and exclude replacement GLBs.'}

  function foot(q:Level,layers:Level[]){
    const [x,y,z]=q.p
    p.ensure(q.p)
    const h=p.support(q.p,.012,.015,ignore)
    if(!h)return
    const at:Vec=[x,h.y+skin,z],centerBlocker=p.outside(at)??p.standBlocker(at,ignore)??null
    const sameLayer=same(h.id,q.id)&&Math.abs(y-h.y)<=.005
    // Match the rounded sole used by transfers. A signed stair can meet an
    // existing riser before the centre ray reaches its ramp. Require a real
    // upward contact, never step past an intervening floor or ignore a wall.
    const top=h.y+3*RADIUS,point:Vec=[0,0,0]
    const ball=p.cast([x,top,z],[x,h.y,z],RADIUS,ignore,true,point)
    let sole:{id:string;y:number;point:Vec;normalY:number}|undefined
    if(ball&&sameLayer){
      const height=top-ball.distance-RADIUS,normalY=(height+RADIUS-point[1])/RADIUS
      const riser=ball.id===centerBlocker&&ball.id.startsWith('surface.wall-')&&s!.layers?.source(q.id)?.entrance
      if(height>h.y+.002&&height-h.y<=rise&&normalY>=Math.cos(walk.maxSlopeClimbAngle())&&normalY<=1.001&&
          (same(ball.id,h.id)||riser)&&!layers.some(v=>v.p[1]>h.y+.005&&v.p[1]<=height+.005)){
        at[1]=height+skin
        sole={id:ball.id,y:round(height),point,normalY:round(normalY)}
      }
    }
    const blocked=sole?p.outside(at)??p.standBlocker(at,ignore)??null:centerBlocker
    return {id:h.id,y:round(h.y),at,centerBlocker,sole,blocked,sameLayer}
  }
  function section(spec:Route,a:Station){
    const {xz,expectedY}=a,[x,z]=xz
    const issues:string[]=[],review:string[]=[]
    const col=groundProbe(w.def,s!,p.water,xz,expectedY)
    const {layers,terrain,water,navigation:nav}=col
    const {level,reason}=select(layers,spec.layer,expectedY)
    if(!col.bounds)review.push('outside-survey')
    if(reason)(reason==='layer-missing'||reason==='no-support'?issues:review).push(reason)
    const levels=layers.map(q=>({id:q.id,y:q.p[1],dy:q.dy,shape:q.shape,material:q.material}))
    const main=level&&levels[layers.indexOf(level)]
    const src=level&&s!.layers?.source(level.id)
    const source=src?{name:src.name,path:src.path,sha256:src.sha256,entrance:src.entrance,component:src.component}:level?.source
    const hit=level&&foot(level,layers)
    const elevation=main?.y??expectedY
    const g=col.bounds&&read(elevation===undefined?{schema:1,xz,limit:5}:{schema:1,point:[x,elevation,z],limit:5})
    const geometry=g&&g.available?g.layers.map(v=>({
      y:round(v.y),tile:v.tile,hosts:v.hosts,material:v.material,roofCandidate:v.roofCandidate,delta:main&&round(v.y-main.y)
    })):[]
    if(level&&main){
      if(main.dy!==undefined&&Math.abs(main.dy)>spec.tolerance)issues.push('height-mismatch')
      if(!hit)issues.push('missing-contact')
      else if(!hit.sameLayer)review.push('competing-contact')
      if(hit?.blocked)(same(hit.blocked,main.id)?review:issues).push('blocked-capsule')
      if(water&&water.level>main.y+skin)review.push('submerged')
      const deck=(q:typeof main)=>/deck|bridge/.test(q.id)||nav?.upper!==undefined&&Math.abs(nav.upper-q.y)<=.03
      if(spec.intent==='bridge'&&!deck(main))review.push('unverified-deck')
      if(spec.intent==='underpass'&&!levels.some(q=>q.y>main.y&&deck(q)))review.push('no-deck-above')
      if(spec.intent==='roof'&&!main.id.includes('roof')&&
        !geometry.some(v=>v.roofCandidate&&Math.abs(v.delta!)<=spec.tolerance))review.push('unverified-roof')
      // GrassGrid treats 4 and 7 as soil. Do not guess the grass fraction
      // of a mixed 100..103 face from only its first corner.
      const face=geometry[0]
      const lawn=face&&Math.abs(face.delta!)<=spec.tolerance&&face.material.group===0&&
        (face.material.paint===4||face.material.paint===7)
      if(spec.intent==='lawn'&&main.material!=='grass'&&!lawn)review.push('unverified-lawn')
      if(spec.intent==='stairs'&&!src?.entrance&&!/step|stair|ascent/.test(main.id))review.push('unverified-stairs')
      if(spec.intent==='shoulder'||spec.intent==='road'){
        if(!nav||!(nav.walkCost||nav.cost||nav.pavement))review.push('unverified-road')
        else if(Math.abs(main.y-nav.y)>spec.tolerance)review.push('road-height-mismatch')
      }
    }

    // Include freshly mounted pages in these casts. A direct world.castRay
    // would silently miss pending colliders until the next simulation tick.
    const floor=hit?.sole?.y??hit?.y
    const up=floor!==undefined&&p.cast([x,floor+.02,z],[x,floor+method.headRayRange,z],method.headRayRadius,[],true)
    const overhead=up?{id:up.id,clearance:round(up.distance+.02+method.headRayRadius)}:null
    const cover=floor!==undefined&&s!.cover?.cast([x,floor+.02,z],[x,floor+method.headRayRange,z],true)
    const ceiling=cover?{id:cover.id,clearance:round(cover.distance+.02)}:null
    if(overhead&&overhead.clearance<HEIGHT+skin||ceiling&&ceiling.clearance<HEIGHT+skin)review.push('low-headroom')

    // Cross-sections test the bed under the footprint; do not expand the
    // walk capsule by the same radius again. A point has no incoming bearing.
    const [dx,dz]=a.normal
    const normals:XZ[]=[[dx,dz],[-dx,-dz]]
    if(spec.points.length===1)normals.push([0,1],[0,-1])
    const sides=main&&spec.radius?normals.map(([u,v])=>{
      const at:XZ=[x+u*spec.radius,z+v*spec.radius]
      const sample=groundProbe(w.def,s!,p.water,at,main.y)
      const side=select(sample.layers,spec.layer,main.y)
      const q=side.level
      if(q)p.ensure(q.p)
      const contact=q&&p.support(q.p,.012,.015,ignore)
      const gap=!q||!contact||!same(q.id,contact.id)||Math.abs(contact.y-q.p[1])>.005||Math.abs(contact.y-main.y)>rise
      return {xz:at,id:q?.id,y:q?.p[1],dy:q?.dy,reason:side.reason,contact,gap}
    }):[]
    if(sides.some(v=>v.gap))review.push('edge-gap')
    return {xz,expectedY,distance:round(a.distance),vertex:a.vertex,levels,main,source,foot:hit,
      footDelta:expectedY!==undefined&&floor!==undefined?round(floor-expectedY):undefined,
      overhead,ceiling,geometry,plots:g&&g.available?g.plots.map(({id,key})=>({id,key})):[],
      terrain,water,navigation:nav,roadDelta:main&&nav&&round(main.y-nav.y),sides,issues,review}
  }

  function profile({spec,stations}:{spec:Route;stations:Station[]}){
    const rows=stations.map(a=>section(spec,a))
    const spans=rows.slice(1).map((row,i)=>{
      const from=rows[i].foot,to=row.foot
      if(!from||!to)return {index:i,review:['unresolved-span']}
      const dy=round(to.at[1]-from.at[1]),length=round(row.distance-rows[i].distance)
      const forward=p.traceWalk(from.at,to.at,ignore),backward=p.traceWalk(to.at,from.at,ignore)
      const review:string[]=[]
      if(forward||backward)review.push('sweep-hit')
      if(Math.abs(dy)>rise)review.push('exceeds-step')
      return {index:i,length,dy,forward,backward,review}
    })
    return {rows,spans}
  }
  return {method,profile}
}
