import {slide} from './barriers'
import * as T from 'three'
import {vadd,right,forward,dot,delta} from 'ws/kernel/math'

// The authored paths are in metres. Query the same support that carries the
// player for each marker. In particular the promenade and steps are not flat.
export function staging(w,view,c){
 const a=w.actor,origin=[...a.p],yaw=a.yaw+c.ray*Math.PI/12
 const f=forward(yaw),r=right(yaw),base=new T.Group(),zone=new T.Group()
 view.scene.add(base);base.add(zone)
 const limits=[],samples=new Map(),parts=new Set<any>()
 const at=(d,h=0,x=0)=>{
   const p=vadd(vadd(origin,f,d),r,x)
   const key=Math.round(d*6)+'/'+Math.round(x*4)
   if(!samples.has(key)){
     const g=w.physics.support(p,1.1,1.22,['player'])
     samples.set(key,g&&Math.abs(g.y-origin[1])<1.05?g.y:origin[1]-.012)
   }
   p[1]=h+samples.get(key);return p
 }
 const axes=()=>{const v=delta(w.actor.p,origin);return [dot(v,f),dot(v,r)]}
 const set=(obj,d,h=0,x=0)=>{obj.position.fromArray(at(d,h,x));obj.rotation.y=yaw;return obj}
 function group(d,h=0,x=0){let o=new T.Group();zone.add(o);return set(o,d,h,x)}
 const metal=0x293537,copper=0xad7951,wood=0x885637,cyan=0x7ddacb,gold=0xe6ba75,red=0xf05435
 function part(o,g,x,y,z,color,lit=false){
   const mat=lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.64,metalness:color===metal?.41:.07})
   const obj=new T.Mesh(g,mat);o.add(obj);obj.position.set(x,y,z)
   parts.add(g);parts.add(mat);return obj
 }
 const box=(o,x,y,z,sx,sy,sz,k=metal,l=false)=>part(o,new T.BoxGeometry(sx,sy,sz),x,y,z,k,l)
 const ring=(o,x,y,z,r,t,k=gold)=>part(o,new T.TorusGeometry(r,t,8,44),x,y,z,k,true)
 const disk=(o,x,y,z,r,h,k,l=false)=>part(o,new T.CylinderGeometry(r,r,h,22),x,y,z,k,l)
 function mark(d,x=0,color=gold,size=.42){
   const b=group(d,.033,x)
   ring(b,0,0,0,size,.014,color).rotation.x=-Math.PI/2
   for(const s of [-1,1])box(b,s*.052,.009,0,.032,.014,.165,color,true).rotation.y=-s*.7
   return b
 }
 function plaque(o,label,x,y,z,width,color='#eadab1'){
   const sheet=document.createElement('canvas');sheet.width=512;sheet.height=144
   const ctx=sheet.getContext('2d')!
   ctx.fillStyle='#132529';ctx.fillRect(0,0,512,144);ctx.fillStyle=color
   ctx.fillRect(0,0,6,144);ctx.fillRect(506,0,6,144)
   ctx.font='600 69px "Microsoft YaHei UI"';ctx.textBaseline='middle';ctx.textAlign='center';ctx.fillText(label,256,70,459)
   const map=new T.CanvasTexture(sheet);parts.add(map);map.colorSpace=T.SRGBColorSpace
   const p=part(o,new T.PlaneGeometry(width,width*144/512),x,y,z,0xffffff,true)
   p.material.map=map;p.material.side=T.DoubleSide
   return p
 }
 const people=new Map()
 function guard(id,p,radius=.604){people.set(id,[p[0],p[1],radius])}
 function step(){people.clear()}
 function limit(d,x,halfDepth,halfWidth){
   const rec=[d,x,halfDepth+.245,halfWidth+.245];limits.push(rec)
   return (on=true,forward=d,lateral=x)=>{rec[0]=forward;rec[1]=lateral;rec[2]=on?halfDepth+.245:-1}
 }
 return {limit,guard,step,part,own:o=>parts.add(o),at,yaw,axes,set,group,box,ring,disk,mark,plaque,gold,cyan,red,metal,
   block(motion){
     if(!limits.length&&!people.size)return
     const [d,x]=axes()
     let dz=dot(motion,f),dx=dot(motion,r)
     for(const [z,v,rad] of people.values()){
       const u=z-d,b=v-x,dist=Math.hypot(u,b)
       if(dist>rad+.23||dist<.0001)continue
       const inward=(u*dz+b*dx)/dist
       const trim=Math.min(Math.max(0,inward),Math.max(0,inward+rad-dist))
       dz-=trim*u/dist;dx-=trim*b/dist
     }
     const [along,side]=slide(d,x,dz,dx,limits)
     motion[0]=f[0]*along+r[0]*side;motion[2]=f[2]*along+r[2]*side
   },
   visible(v){base.visible=v},
   clear(){view.scene.remove(base);for(const obj of parts)obj.dispose();parts.clear();samples.clear()}}
}
