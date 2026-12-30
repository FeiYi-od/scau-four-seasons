// SPDX-License-Identifier: MIT
import type {LiveContacts} from './liveContacts'
import {Brush,type BrushTable} from './brush'
import {FootDeck} from './fleet/deck'
import {CampusPaths} from './navigation'
import {Euler,Quaternion} from 'three'
import R from '@dimforge/rapier3d-compat'
import {ContactStream} from '../../src/kernel/stream'
import {SurfaceData,type Atlas} from '../../src/content/surface'
import {Roads} from '../../src/content/roads'
import {Cover} from '../../src/content/cover'
import {motionBytes,onSite} from './web'
import {Finishes} from '../../src/content/finishes'
import {ContactLayers,layerFiles} from '../../src/content/contactLayers'
import {SandFooting} from '../../src/systems/sandFooting'
import type {SandBed} from '../../src/systems/sand'
import {onJumpStrip} from '../../src/systems/sandRim'
import {personMass} from '../../src/kernel/physics'

// Parked detail is climbable on foot, including windows and mirrors.
// A rolling chassis always uses the live bumper, before and after waking
// a parked vehicle. Switching back to a wider parked skin must not trap it.
export const footShell=0x0002ffff
export const drivingQuery=0x0001fffd
export type P={x:number,y:number,z:number}
export type XZ=Pick<P,'x'|'z'>
export type Trim={stems?:BrushTable;structures?:Record<string,number[][]>;sources?:Record<string,string>;crowns?:Record<string,number[][]>;boxes:Box[];fittings?:Record<string,Box[]>;panels:number[][];banisters?:number[][];rails?:[number,number,number,number,number][]}
export type Box=[string,number,number,number,number,number,number,number|[number,number,number]]
export const rot=(a:number)=>({x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)})
export const off=(p:XZ,yaw:number,x:number,z:number)=>({
 x:p.x+x*Math.cos(yaw)+z*Math.sin(yaw),z:p.z-x*Math.sin(yaw)+z*Math.cos(yaw)
})
export const local=(p:XZ,a:number,q:XZ)=>off({x:0,z:0},-a,q.x-p.x,q.z-p.z)
export const dist=(p:XZ,q:XZ)=>Math.hypot(q.x-p.x,q.z-p.z)
export const clamp=(x:number,min=0,max=1)=>Math.min(max,Math.max(min,x))
export const delta=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x))
export const approach=(a:number,b:number,d:number)=>a+clamp(b-a,-d,d)
const down={x:0,y:-1,z:0}, noRot=rot(0)
export async function bytes(file:string){
 if(onSite)return new Uint8Array(await motionBytes(file))
 const r=await fetch(file)
 if(!r.ok||!r.body)throw Error(file+' '+r.status)
 return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
export async function survey(meta:Atlas){
 const files=[meta.contact,meta.navigation!,meta.cover!,meta.finishes!,...layerFiles(meta)]
 const [ground,roads,cover,fin,...layers]=await Promise.all(files.map(f=>bytes(f.path)))
 return new SurfaceData(ground,new Roads(roads),new Cover(cover),new Finishes(fin,{geometry:meta.geometry.sha256,contact:meta.contact.sha256}),new ContactLayers(meta,layers))
}
export class Ground{
 live?:LiveContacts
 sand?:SandFooting
 useSand(bed:SandBed){
   this.sand=new SandFooting(bed,personMass,this.world,c=>this.names.get(c.handle))
 }
 readonly world=new R.World({x:0,y:-9.81,z:0})
 readonly tiles:ContactStream
 readonly brush?:Brush
 readonly names=new Map<number,string>()
 readonly deck=new FootDeck()
 private crowns=new Set<number>()
 nearCrown(p:XZ){return this.crowns.has(Math.floor(p.x/4)*10000+Math.floor(p.z/4))}
 readonly solids:Box[]
 generation=0
 readonly nav?:CampusPaths
 constructor(readonly data:SurfaceData,boxes:Box[],deck:number[][],navigation=true,private readonly trim?:Trim,bed?:Int16Array){
   const mount=(id:string,d:R.ColliderDesc)=>{
     const c=this.world.createCollider(d);this.names.set(c.handle,id);return c
   }
   this.tiles=new ContactStream(data,mount,(_,c)=>{this.names.delete(c.handle);this.world.removeCollider(c,false)},bed)
   if(trim?.stems){
     this.brush=new Brush(data,trim.stems)
     this.tiles.fitWalls(this.brush.walls)
   }
   // Surveyed trim shares physical contacts with the bridge. Keep it out of the separate east-side navigation bake.
   const parts=new Map(Object.entries(trim?.fittings??{}))
   this.solids=boxes.flatMap(b=>parts.get(b[0])??[b]).concat(trim?.boxes??[])
   for(const [id,x,y,z,w,h,l,a] of this.solids)mount(id,R.ColliderDesc.cuboid(w/2,h/2,l/2).setTranslation(x,y,z).setRotation(typeof a==='number'?rot(a):new Quaternion().setFromEuler(new Euler(...a))))
   for(const [id,faces] of Object.entries(trim?.structures??{})){
     if(!faces.length)continue
     const xyz=new Float32Array(faces.flat())
     mount('prop.'+id,R.ColliderDesc.trimesh(xyz,Uint32Array.from({length:xyz.length/3},(_,i)=>i),R.TriMeshFlags.FIX_INTERNAL_EDGES))
   }
   for(const [id,faces] of Object.entries(trim?.crowns??{})){
     const xyz=new Float32Array(faces.flat())
     for(let i=0;i<xyz.length;i+=3){
       const x=Math.floor(xyz[i]/4),z=Math.floor(xyz[i+2]/4)
       for(let a=x-1;a<=x+1;a++)for(let b=z-1;b<=z+1;b++)this.crowns.add(a*10000+b)
     }
     mount('crown.'+id,R.ColliderDesc.trimesh(xyz,Uint32Array.from({length:xyz.length/3},(_,i)=>i),R.TriMeshFlags.FIX_INTERNAL_EDGES))
   }
   if(trim?.panels.length){
     const xyz=new Float32Array(trim.panels.flat())
     mount('campus.overhangs',R.ColliderDesc.trimesh(xyz,Uint32Array.from({length:xyz.length/3},(_,i)=>i)))
   }
   if(deck.length){
     if(navigation)this.nav=new CampusPaths(deck,boxes,data.trees)
     const xyz=new Float32Array(deck.flat())
     mount('east.apron',R.ColliderDesc.trimesh(xyz,Uint32Array.from({length:xyz.length/3},(_,i)=>i)))
   }
 }
 // Resolve a visual crossbar only on its own signed physical barrier.
 // The original body, cap depth, head clearance and landing stay intact.
 handline(handle:number,edge:P,angle:number){
   const name=this.names.get(handle)
   if(!name)return
   if(this.trim?.banisters&&/^grounds\.(east|west)-rail-(north|south)-/.test(name)){
     for(const [x,y,bx,by,z,radius] of this.trim.banisters){
       const a=local(edge,angle,{x,z}),b=local(edge,angle,{x:bx,z})
       if(Math.min(a.x,b.x)>-.21||Math.max(a.x,b.x)<.21)continue
       const slope=(b.z-a.z)/(b.x-a.x),forward=a.z-a.x*slope
       const grade=(by-y)/(b.x-a.x),up=y-a.x*grade-edge.y
       if(Math.abs(slope)<.027&&forward>0&&forward<.26&&up<=.02&&up>=-.33)
         return {forward,slope,up,grade,radius}
     }
   }
   if(!this.trim?.rails||!name.startsWith('surface.hsreal-barrier.'))return
   for(const [x,z,bx,bz,y] of this.trim.rails){
     const up=y-edge.y
     if(up>.04||up<-.30)continue
     const a=local(edge,angle,{x,z}),b=local(edge,angle,{x:bx,z:bz})
     if(Math.min(a.x,b.x)>-.24||Math.max(a.x,b.x)<.24)continue
     const slope=(b.z-a.z)/(b.x-a.x),forward=a.z-a.x*slope
     if(Math.abs(slope)<.027&&forward>-.04&&forward<.33)return {forward,up,slope,grade:0,radius:.031}
   }
 }
 focus(points:XZ[]){
   this.tiles.update(points.map(p=>[p.x,0,p.z]))
   this.world.step()
   this.tiles.pending.clear()
   this.generation++
 }
 floor(x:number,z:number,top:number,depth=4,flags?:R.QueryFilterFlags,groups?:number){
   const h=this.world.castRay(new R.Ray({x,y:top,z},down),depth,false,flags,groups)
   if(!h)return -Infinity
   const y=top-h.timeOfImpact
   // The driver still sees the rigid field. Foot IK and the controller
   // must agree about the upper layer without covering a parked vehicle.
   if(groups===undefined&&this.sand&&onJumpStrip(x,z)&&this.sand.layer(this.names.get(h.collider.handle),y)){
     const patch=this.sand.probe(x,z,y)
     if(patch)return patch.height
   }
   return y
 }
 kind(p:XZ,support?:number){
   if(this.data.isWet(p.x,p.z))return 'water'
   if(support!==undefined){
     // A route cost of zero also covers parking bays and underground
     // decks. Read the finish of this wheel's actual supporting layer.
     const id=this.names.get(support)
     if(id){
       const finish=this.data.finishes?.at(id,p.x,p.z)
       if(finish)return finish==='grass'||finish==='soil'?'grass':'paved'
       if(!id.startsWith('surface.ground.'))return 'paved'
     }
   }
   if(p.x>640&&p.x<783&&p.z>546&&p.z<560)return 'paved'
   const roads=this.data.roads!,cost=roads.cost[roads.cell(p.x,p.z)]&63
   return cost>0&&cost<48?'paved':'grass'
 }
 clear(a:P,b:P,r=0){
   const v={x:b.x-a.x,y:b.y-a.y,z:b.z-a.z}
   if(v.x*v.x+v.y*v.y+v.z*v.z<1e-7)return true
   if(r)return !this.world.castShape(a,noRot,v,new R.Ball(r),0,1,true)
   return !this.world.castRay(new R.Ray(a,v),1,true)
 }
 safe(p:P,h=1.6,r=.235){
   return !this.world.intersectionWithShape({x:p.x,y:p.y+h/2+.04,z:p.z},noRot,new R.Capsule(h/2-r-.02,r))
 }
 // A descending capsule can meet a bulge that was outside the preceding
 // horizontal sweep. Resolve the side contact in its tangent plane. Never
 // turn the contact impulse into lift, or let it cross another obstacle.
 recoverSide(p:P,height:number,grounded:boolean,r=.235){
   const lift=grounded?.268:.048,half=(height-lift)/2
   const shape=new R.Capsule(Math.max(.02,half-r-.006),r-.002)
   const q={x:p.x,y:p.y+lift+half,z:p.z}
   let moved=false
   for(let i=0;i<3;i++){
     const hit=this.world.intersectionWithShape(q,noRot,shape)
     if(!hit)break
     const c=hit.contactShape(shape,q,noRot,.001)
     if(!c||c.distance>=-.0001)break
     const {x,y,z}=c.normal1
     if(Math.abs(y)>.67)break
     const d=Math.min(.065,(-c.distance+.006)/(x*x+z*z))
     const v={x:d*x,y:0,z:d*z}
     const block=this.world.castShape(q,noRot,v,shape,0,1,false,undefined,undefined,hit)
     const f=block?clamp(block.time_of_impact):1
     if(f<.001)break
     q.x+=v.x*f;q.z+=v.z*f
     moved=true
   }
   if(moved){p.x=q.x;p.z=q.z}
   return moved
 }
 slide(p:P,dx:number,dz:number,height:number,grounded:boolean,r=.235,actor?:{vx:number,vz:number}){
   const lift=grounded?.268:.048
   const half=(height-lift)/2
   const shape=new R.Capsule(Math.max(.02,half-r),r)
   const live=actor&&this.live
   if(live){
     const u=live.recover({x:p.x,y:p.y+lift+half,z:p.z},shape)
     if(u.x||u.z)this.slide(p,u.x,u.z,height,grounded,r)
   }
   let remaining=1
   for(let i=0;i<3&&dx*dx+dz*dz>1e-10;i++){
     const q={x:p.x,y:p.y+lift+half,z:p.z},v={x:dx,y:0,z:dz}
     const fixed=this.world.castShape(q,noRot,v,shape,.004,1,false)
     const peer=live?.cast(q,noRot,v,shape,r,.004,fixed?.time_of_impact??1,1-remaining,remaining)
     const hit=peer??fixed
     const t=hit?clamp(hit.time_of_impact):1
     p.x+=dx*t;p.z+=dz*t
     if(!hit)return
     const n=hit.normal1,l=n.x*n.x+n.z*n.z
     if(l<.005)break
     const u=peer?.motion
     const into=(n.x*(dx-(u?.x??0))+n.z*(dz-(u?.z??0)))/l
     if(live&&actor&&into<0){
       const dt=remaining/60
       live.walk(peer??live.fixed(fixed!),{x:dx/dt,y:0,z:dz/dt},dt)
       if(peer){
         const stop=Math.min(0,(actor.vx*n.x+actor.vz*n.z)/l)
         actor.vx-=stop*n.x;actor.vz-=stop*n.z
       }
     }
     dx=(dx-into*n.x)*(1-t);dz=(dz-into*n.z)*(1-t)
     remaining*=1-t
   }
 }
}
