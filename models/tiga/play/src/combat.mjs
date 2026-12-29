import {forms} from './forms.mjs'
import {blasts} from './blast.mjs'

// Every target lives in this sandbox only. Visibility overrides are reapplied after
// the campus has updated LOD, never written into the source atlas or saved world.
export function combat({T,view,motor,vehicles,people,ph,fx,sound,rig}){
 const {env,props,s}=motor,blast=blasts(T,view.scene)
 const tip=new T.Vector3(),base=new T.Vector3(),axis=new T.Vector3()
 const height=(x,z)=>ph.stream.data.height(x,z)
 let last=null
 function ray(from,d,range){
   if(!(range>0)||!d.lengthSq())return null
   let hit=null
   for(const [kind,group] of [['building',env],['vehicle',vehicles],['prop',props],['fixture',motor.fixtures],['person',people]]){
     const h=group?.ray?.(from,d,range)
     if(h&&h.distance>=0&&h.distance<=range){range=h.distance;hit={...h,kind}}
   }
   // height() clamps to the last grid vertex. Long shots can leave the
   // surveyed area; the extruded edge must never become a phantom target.
   const above=t=>{
     const x=from.x+d.x*t,z=from.z+d.z*t
     if(!ph.stream.data.inBounds(x,z))return Infinity
     return from.y+d.y*t-height(x,z)
   }
   // Include the final fractional metre when converging a second time from the wrist.
   for(let t=1;t<range+1;t++){
     const a=above(Math.min(t,range))
     if(a>0||!Number.isFinite(a))continue
     let l=t-1,r=Math.min(t,range)
     for(let j=0;j<13;j++){const m=(l+r)*.5;if(above(m)>0)l=m;else r=m}
     return {kind:'ground',distance:r}
   }
   return hit
 }
 function impact(point,target,ultimate=false,distance,move=s.skillKind||s.melee||"multi"){
   const f=forms[s.form],radius=ultimate?f.blast:7
   const {id,kind}=target
   let destroyed=false
   const control=move==='freeze'||move==='cyclone'||move==='flash'
   if(!control&&kind==='vehicle')destroyed=vehicles.destroy(id)
   if(ultimate&&kind==='building')destroyed=env.demolish?.(id)
   if(ultimate&&kind==='prop')destroyed=props.destroy(id)
   if(ultimate&&kind==='fixture')destroyed=motor.fixtures.destroy(id)
   const affected=people?.hit(point,radius,move,kind==='person'?id:undefined)??0
   last={kind,id,destroyed:!!destroyed,point:point.toArray(),ultimate,distance,move,affected}
   // A stasis, ice or flash hit should not trigger vehicle explosions.
   if(control)return
   blast.fire(point,radius*.81)
   sound('hit');motor.shock(point,radius);props.knock(point,radius)
   if(Math.abs(height(point.x,point.z)-point.y)<1.3)fx.hit(point.toArray(),.86)
 }
 function melee(kind){
   const kick=kind==='kick',f=forms[s.form]
   if(kick)rig.feet[1].getWorldPosition(tip)
   else rig.bones.Mid2_R.getWorldPosition(tip)
   base.set(s.x,s.y+(kick?25:38.5),s.z)
   axis.subVectors(tip,base)
   const range=axis.length()+3
   const touched=ray(base,axis.normalize(),range)
   if(touched){tip.copy(base).addScaledVector(axis,touched.distance);impact(tip,touched)}
   else {
     const affected=people?.hit(tip,(kick?11:8)*f.force,kind)??0
     if(affected)last={kind:'person',move:kind,affected,point:tip.toArray(),destroyed:false}
     motor.shock(tip,(kick?11:8)*f.force);props.knock(tip,6*f.force)}
 }
 return {ray,impact,melee,aimPeople:()=>people?.aimPoints?.()??[],get last(){return last},get count(){return blast.count},
   reset(){last=null;vehicles.reset();people?.reset();blast.reset()},step(dt){blast.step(dt);people?.step(dt)},
   update(){env.update?.();vehicles.update();people?.update()}}
}
