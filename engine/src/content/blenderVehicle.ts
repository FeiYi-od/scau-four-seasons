// SPDX-License-Identifier: MIT
import {z} from 'zod'
import type {Entity} from './schema'

// The four articulated node names retain compatibility with unannotated GLBs.
// Every other role is carried explicitly by the exported node's custom data.
const names={
  frame:'Frame',front:'FrontWheel',rear:'RearWheel',steering:'Steering',
  seat:'VehicleSeat',grip:'VehicleGrip',foot:'VehicleFoot',headlamp:'VehicleHeadlamp',
  stop:'VehicleStop',speed:'VehicleSpeed',trip:'VehicleTrip',
  'brake-left':'VehicleBrakeLeft','brake-right':'VehicleBrakeRight'
}
type Role=keyof typeof names
const fork=new Set<Role>(['front','grip','headlamp','brake-left','brake-right','speed','trip'])
const marks=new Set<Role>(['seat','foot','grip','speed','trip'])
const required:Role[]=['frame','front','rear','steering','seat','foot','grip']
const index=z.number().int().nonnegative()
const vec=z.array(z.number()).length(3)
const extras=z.strictObject({
  ws_part:z.enum(Object.keys(names) as [Role,...Role[]]),
  ws_width:z.number().min(.015).max(.6).optional(),ws_height:z.number().min(.015).max(.6).optional(),
  ws_accent:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),ws_angle:z.number().refine(n=>Math.abs(n)>=.01&&Math.abs(n)<=1.4).optional()
})
const rig=z.object({
  scene:index,scenes:z.array(z.object({nodes:z.array(index).length(1)})).length(1),
  nodes:z.array(z.object({
    name:z.string(),mesh:index.optional(),translation:vec.optional(),rotation:z.array(z.number()).length(4).optional(),
    scale:vec.optional(),matrix:z.never().optional(),children:z.array(index).optional(),extras
  })).max(Object.keys(names).length),
  meshes:z.array(z.object({primitives:z.array(z.object({attributes:z.object({POSITION:index,NORMAL:index})})).min(1)})),
  accessors:z.array(z.object({min:z.array(z.number()).optional(),max:z.array(z.number()).optional()})),
  buffers:z.array(z.object({uri:z.never().optional()})),images:z.array(z.object({uri:z.never().optional()})).optional()
})
const close=(a:number[],b:number[])=>a.every((v,i)=>Math.abs(v-b[i])<.00003)
function check(value:unknown,reason:string):asserts value{
  if(!value)throw Error('blender.vehicle-'+reason)
}
type Link={node?:string;host?:string;role:string;pieces:string[]}
export function checkRig(file:unknown,e:Entity,asset:string,links:Record<string,Link>){
  const {nodes,scenes,scene,meshes,accessors}=rig.parse(file)
  const {ride:s,body,view,id}=e
  check(body?.mode==='kinematic'&&body.shape==='box'&&view?.kind==='vehicle'&&view.asset===asset&&
    s?.frontHub&&s.rearHub&&s.steeringPivot&&s.wheelRadius>0,'root')
  check(close(s.offset,[0,body.size[1]/2+.02,0])&&view.offset&&close(view.offset,s.offset.map(v=>-v)),'offset')
  check(s.frontHub[2]<0&&s.rearHub[2]>0&&Math.abs(s.wheelbase-s.rearHub[2]+s.frontHub[2])<.00001&&
    [s.frontHub,s.rearHub].every(p=>Math.abs(p[1]-s.wheelRadius)<.0021&&Math.abs(p[0])<.0031)&&
    Math.abs(Math.hypot(...s.steeringAxis)-1)<.00001&&s.steeringAxis[1]>.5,'axles')
  check(s.grip[0]>0&&s.foot[0]>0&&s.grip[1]>s.seat[1]&&s.seat[1]>s.foot[1]&&
    s.foot[1]>0&&Math.abs(s.seat[0])<.0051&&s.grip[2]<s.seat[2],'contact')
  const parts=new Map(nodes.map((n,i)=>[n.extras.ws_part,i]))
  check(parts.size===nodes.length&&nodes.length===Object.keys(links).length&&
    required.every(k=>parts.has(k))&&(!parts.has('trip')||parts.has('speed'))&&scenes[scene]?.nodes[0]===parts.get('frame'),'parts')
  const parents=new Map<number,Role>()
  for(const n of nodes)for(const child of n.children??[]){
    check(child<nodes.length&&!parents.has(child),'duplicate-parent')
    parents.set(child,n.extras.ws_part)
  }
  const markers:Partial<Record<Role,number[]>>={
    frame:[0,0,0],front:s.frontHub,rear:s.rearHub,steering:s.steeringPivot,grip:s.grip,seat:s.seat,foot:s.foot
  }
  for(const [role,i] of parts){
    const n=nodes[i],meta=n.extras,k=role==='frame'?id:id+'.'+role
    const parent=role==='frame'?undefined:fork.has(role)?'steering':'frame'
    check(n.name===names[role]&&parents.get(i)===parent&&close(n.scale??[1,1,1],[1,1,1]),'hierarchy-'+role)
    const link=links[k]
    check(link?.node===n.name&&link.role===(parent?'part':'vehicle')&&link.host===(parent?id:undefined),'link-'+role)
    const display=role==='speed'||role==='trip'
    check(!!meta.ws_width===display&&!!meta.ws_height===display&&!!meta.ws_accent===(role==='speed')&&
      !!meta.ws_angle===role.startsWith('brake-'),'properties-'+role)
    const q=n.rotation??[0,0,0,1]
    check(Math.abs(Math.hypot(...q)-1)<.0001&&(!required.includes(role)||close(q.slice(0,3),[0,0,0])),'rotation-'+role)
    const pos=(n.translation??[0,0,0]).map((x,j)=>x+(parent==='steering'?s.steeringPivot![j]:0))
    const expected=markers[role]
    check(!expected||close(pos,expected),'pivot-'+role)
    check(pos.every((v,j)=>Math.abs(v-s.offset[j])<=body.size[j]/2+.027),'bounds-'+role)
    if(marks.has(role)){check(n.mesh===undefined&&!link.pieces.length,'marker-'+role);continue}
    check(n.mesh!==undefined&&meshes[n.mesh]&&link.pieces.length,'mesh-'+role)
    const limits=[0,0,0,0]
    for(const {attributes:a} of meshes[n.mesh].primitives){
      const range=accessors[a.POSITION]
      check(accessors[a.NORMAL]&&range?.min?.length===3&&range.max?.length===3,'attributes-'+role)
      for(const point of [range.min,range.max]){
        if(required.includes(role))check(point.every((x,j)=>Math.abs(x+pos[j]-s.offset[j])<=body.size[j]/2+.027),'geometry-'+role)
        for(let j=0;j<4;j++)limits[j]=Math.max(limits[j],point[1+(j>>1)]*(j%2?-1:1))
      }
    }
    if(role==='front'||role==='rear')check(limits.every(v=>Math.abs(v-s.wheelRadius)<.0031),'radius-'+role)
  }
}
