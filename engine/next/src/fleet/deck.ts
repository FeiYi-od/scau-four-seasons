// SPDX-License-Identifier: MIT
// The profile comes from the authored vehicle in +Z-forward coordinates,
// including the reversal applied to parked campus meshes by Parking.
import R from '@dimforge/rapier3d-compat'
import {vehicleQ} from '../../../src/systems/riding'
import type {Motor} from '../drive'
import {dist,type Ground} from '../ground'
import profiles from '../../data/vehicle-decks.json'

const deck=(c:Motor)=>profiles[(c.mount?.id??'so7') as keyof typeof profiles]
const cache=new Map<string,{v:Float32Array,i:Uint32Array}>()
function hull(c:Motor){
 const row=deck(c)
 if(!row)return
 const existing=cache.get(row.digest)
 if(existing)return existing
 // A slight crown between shoulders. Weld adjacent strips so walking
 // up the hood cannot snag on the internal edges of the windshield.
 const width=c.dims.width,x=.436*width,u=.161*width
 const pos:number[]=[],index:number[]=[]
 const n=6
 for(const [oz,cy,ey] of row.bands){
   const z=oz*.001,y=cy*.001,r=ey*.001
   const b=pos.length/3
   pos.push(-x,.085,z,x,.085,z,x,r,z,u,y,z,-u,y,z,-x,r,z)
   if(b)for(let j=0;j<n;j++){
     const a=b+j,d=b+(j+1)%n
     index.push(a-n,d-n,d,a-n,d,a)
   }
 }
 const end=pos.length/3-n
 for(let j=1;j<n-1;j++)index.push(0,j+1,j,end,end+j,end+j+1)
 const data={v:new Float32Array(pos),i:new Uint32Array(index)}
 cache.set(row.digest,data)
 return data
}
export function vehicleShape(c:Motor){
 const data=hull(c)
 if(!data)return
 const q=vehicleQ(c.yaw,c.pitch,c.roll)
 return R.ColliderDesc.trimesh(data.v,data.i,R.TriMeshFlags.FIX_INTERNAL_EDGES)
   .setTranslation(c.x,c.y,c.z).setRotation({x:q[0],y:q[1],z:q[2],w:q[3]})
}
export function vehicleSurface(g:Ground,c:Motor,name:string,own=false){
 const shape=vehicleShape(c)
 if(!shape)return
 // Query-only on the active motor. Tyres, closed doors and the chassis
 // must never collide with their own skin. Other parked cars are solid.
 const surface=g.world.createCollider(shape.setSensor(own))
 g.names.set(surface.handle,'deck.'+name)
 return surface
}

export class FootDeck{
 private patch?:R.Collider
 private x=0;private y=0;private z=0;private yaw=0;private roll=0;private pitch=0
 get present(){return !!this.patch}
 clear(g:Ground){
   if(!this.patch)return
   g.names.delete(this.patch.handle)
   g.world.removeCollider(this.patch,false)
   this.patch=undefined
 }
 update(g:Ground,c:Motor,p:{x:number,y:number,z:number},eligible:boolean){
   if(!eligible||!deck(c)||Math.abs(c.speed)>.15||Math.abs(c.side)>.15||Math.abs(c.vy)>.22||
      c.grounded<c.wheels.length-1||Math.abs(c.y-p.y)>4.5||dist(p,c)>c.dims.length*.5+(this.patch?3.9:3.2)){
     this.clear(g);return
   }
   const {x,y,z,yaw,roll,pitch}=c
   if(this.patch&&Math.hypot(this.x-x,this.y-y,this.z-z)<.006&&
     Math.abs(this.yaw-yaw)+Math.abs(this.roll-roll)+Math.abs(this.pitch-pitch)<.003)return
   this.clear(g)
   this.patch=vehicleSurface(g,c,'active',true)
   Object.assign(this,{x,y,z,yaw,pitch,roll})
   // The walking sweep can be requested on this very frame.
   g.world.step()
 }
}
