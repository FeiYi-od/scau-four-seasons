// SPDX-License-Identifier: MIT
// Optional presentation adapters are selected by the offline build. A data
// pack can never register JS, request an external URL or start a second world.
import type * as T from 'three'
import type {World} from '../kernel/world'
import type {Entity,Vec} from '../content/schema'
import {envelope} from '../content/lathe'
import type {Precipitation} from './precipitation'
import type {Sky} from './sky'
import type {Landscape} from './campus'
import type {RegionalSource} from './siteStream'

export type LayerHost={
  world:World;scene:T.Scene;renderer:T.WebGLRenderer;sky:Sky;weather:Precipitation;compact:boolean;software:boolean
  partition:(mesh:T.Object3D)=>void
  regional?:RegionalSource
  primeRegion?:(root:T.Group)=>Promise<unknown>
  prepareRegion?:(mesh:T.Object3D,asset:string)=>void
}
export type Enclosure={
  bounds:T.Box3
  shell:T.Object3D
  courts:Map<string,T.Object3D[]>
  fixtures:ReadonlyMap<T.Object3D,T.Box3>
}
export type Layer={
  /** A sealed room with a separate interior mesh, never an open venue. */
  enclosure?:(eye:T.Vector3)=>Enclosure|undefined
  stream?:Pick<Landscape,'prime'|'preloadLanding'|'prepareArrival'|'prepareOpening'|'settle'|'metrics'|'setStockHidden'|'aerialOverview'|'focus'|'lampAt'|'lintels'|'brushContact'>
  showcase?:(entity:Entity,mesh:T.Object3D)=>void
  attach:(entity:Entity,mesh:T.Object3D)=>void
  chaseCeiling?:(pivot:Vec,goal:Vec)=>number|undefined
  draw:(camera:T.PerspectiveCamera,seconds:number)=>void
}
const registry=new Map<string,(host:LayerHost)=>Layer>()
export function registerLayer(map:string,factory:(host:LayerHost)=>Layer){
  if(registry.has(map))throw Error('duplicate-presentation '+map)
  registry.set(map,factory)
}
export function mountLayer(host:LayerHost){
  return registry.get(host.world.def.id)?.(host)
}

/** Cull outside objects only for the duration of a sealed interior pass.
 * Keep the projection (including depth precision), lighting and physics
 * intact. Nested parts have local coordinates, so we leave those alone. */
export function maskExterior(scene:T.Scene,{bounds,fixtures}:Pick<Enclosure,'bounds'|'fixtures'>,objects:Iterable<{
  mesh:T.Object3D;shadow?:T.Object3D;e:Pick<Entity,'body'|'view'>
}>){
  const hidden:T.Object3D[]=[]
  for(const [mesh,box] of fixtures){
    if(mesh.visible&&mesh.parent===scene&&!bounds.intersectsBox(box)){
      mesh.visible=false;hidden.push(mesh)
    }
  }
  for(const {mesh,shadow,e} of objects){
    if(!mesh.visible||mesh.parent!==scene||!e.body||e.body.mode==='fixed')continue
    // Allow a full body diagonal for rotating doors / lifted loads and
    // another metre for contact shadows. The model origin may be offset.
    const size=envelope(e.body),offset=e.view?.offset
    const radius=1+Math.hypot(...size)+(offset?Math.hypot(...offset):0)
    if(bounds.distanceToPoint(mesh.position)<=radius)continue
    mesh.visible=false;hidden.push(mesh)
    if(shadow?.visible){shadow.visible=false;hidden.push(shadow)}
  }
  return ()=>{for(const node of hidden)node.visible=true}
}
