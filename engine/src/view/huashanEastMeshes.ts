// SPDX-License-Identifier: MIT
import type {Group,Mesh,BufferGeometry} from 'three'
import {nineToe} from '../content/huashanEastGround'
import type {WestGrade} from '../content/xiyuanWest'
import {cyclePose,eastX,wingX,endSeven} from '../content/huashanEastSetback'

const groups=new WeakSet<Group>()
const geometry=new WeakSet<BufferGeometry>()
const building=/^(hscourts-6141191(48|50)-[01]|hsgallery-dorms-[0-9]+|hsterrace-dorms-[0-9]+|hsreturns-(dorms|ten|lakeside|parcel)-16|hsparcel-upper-[0-9]+|hscanopy-ten-(2|21)|hscourier-(nine|lowerdoors)-[0-9]+)$/
const update=(g:BufferGeometry)=>{
  g.getAttribute('position').needsUpdate=true
  g.computeBoundingBox();g.computeBoundingSphere()
}
function shift(o:Mesh,grade:WestGrade){
  const k=o.name,g=o.geometry
  // The lower court replaces the former verge fan. Bring its dry
  // groundcover up to the walkable bed without moving the stair or kerb.
  if(k==='hsapron-hs1113-west-groundcover'&&grade.court&&!geometry.has(g)){
    const p=g.getAttribute('position')
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i)
      if(x<=-1096.1||x>=-1087.1||z<=-377.4||z>=-365.34)continue
      // Feather into the original approach and landing along the two
      // shared edges. The far end of this patch is a free mesh edge.
      const u=Math.min(1,(x+1096.1)/1.12,(z+377.4)/2.1),y=p.getY(i)
      p.setY(i,y+u*u*(3-2*u)*Math.max(0,grade.surface.height(x,z)-y))
    }
    g.computeVertexNormals()
    update(g)
    geometry.add(g)
    return
  }
  const main=k==='hscourts-614119150-0'||k==='hscourts-614119150-1'
  const gallery=k==='hscourtyard-hs1113-court-0'
  if(k==='hsparcel-parcel-9'&&g.getAttribute('position').count===1896&&g.index?.count===3294){
    o.visible=false
    return
  }
  const oldBank=k==='hsreturns-lakeside-17'
  const grid=k==='hsmosaic-lakeside-19'
  const lower=k==='hscourtyard-lakeside-0',paving=k==='hsmosaic-lakeside-18'
  const seven=k==='hslane-693341424-0'
  // Original straight kerb ran across the two new fillets. Tuck only
  // its lip under the new treads. Keep the original running surface.
  if((k==='hslane-streets-0'||k==='hslane-road_mesh-0')&&!geometry.has(g)){
    const p=g.getAttribute('position'),paint=g.getAttribute('color')
    if(!paint)return
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),z=p.getZ(i),y=p.getY(i)
      if(x< -1068||x> -1049||z< -294||z> -270)continue
      const r=Math.round(paint.getX(i)*255)
      if(k==='hslane-streets-0'){
        if(x< -1052.11&&z> -290.59&&(r===74||r===154)&&y>-.88)
          p.setY(i,Math.min(y,-.505+.016*(x+1052)))
      }else{
        if(r===177&&z> -278&&z< -274&&x> -1058.2&&x< -1053.9)p.setY(i,y-.115)
        if(r===32||r===106||r===172){
          const f=Math.max(0,Math.min(1,(z+294)/4,(-270-z)/3,(x+1068)/4))
          paint.setXYZ(i,paint.getX(i)*(1-f)+.40*f,paint.getY(i)*(1-f)+.377*f,paint.getZ(i)*(1-f)+.319*f)
        }
      }
    }
    update(g);paint.needsUpdate=true;geometry.add(g)
    return
  }
  if(!(oldBank||gallery||lower||paving||seven||grid||building.test(k))||geometry.has(g))return
  const p=g.getAttribute('position')
  // These disconnected groups contain the old exposed stair, its sloping
  // berms and the red parking grid. Adjacent entrance slabs and unrelated
  // courts use different indices in the same three original GLB nodes.
  if(g.index){
    const count=g.index.count
    const remove=lower&&count===17663*3?[3556,5046]:oldBank&&count===1650*3?[0,336]:
      grid&&count===3380*3?[0,480]:null
    if(remove){
      const [a,b]=remove,idx=g.index.array
      const kept=Array.from(idx.slice(0,a*3)).concat(Array.from(idx.slice(b*3)))
      g.setIndex(kept)
    }
  }
  if(oldBank||grid){geometry.add(g);return}
  let changed=false
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    if(lower||paving){
      const h=nineToe(x,y,z)
      if(h!==y){p.setY(i,h);changed=true}
      if(paving)continue
    }

    if(seven){
      const weight=endSeven(x,z)
      if(weight){p.setXYZ(i,x-1.53*weight,y,z+2.14*weight);changed=true}
      continue
    }
    // The lower planter and gallery share a model with a long flat path
    // and bicycle stands. Their paving, cover and parked cycles stay put.
    if(gallery&&(y<1.42||x< -1051.4||x> -1020.9||z< -342.4||z> -338.4))continue
    if(lower&&(y<1.48&&x< -1049.95||z> -296||z< -341.47))continue
    const u=main?wingX(x,z):eastX(x,z)
    if(u!==x){p.setX(i,u);changed=true}
  }
  if(changed)update(g)
  geometry.add(g)
}
// Copy the two native GLB nodes before the west ranks are arranged.
// Per-bike Y is shared with collision. No changes to the original actors,
// parking identities, materials, source spans, indices or vertex normals.
function dispatch(o:Mesh,g:WestGrade,ends:number[],frame:boolean,base:number){
  const c=o.clone(false),mesh=c.geometry=o.geometry.clone()
  const p=mesh.getAttribute('position'),paint=mesh.getAttribute('color')
  const h=[-2.82735,-2.823749,-2.814407,-2.802331,-2.780725,-2.755338,-2.719995]
  const pose=h.map((_,j)=>cyclePose(g.surface,j+base))
  let j=0
  for(let i=0;i<p.count;i++){
    if(i===ends[j])j++
    const q=pose[j](p.getX(i)+1114.14-j*.808342,p.getZ(i)+409.93+j*.051805,p.getY(i)-h[j])
    p.setXYZ(i,q[0],q[1],q[2])
    if(!frame||!paint)continue
    const rgb=(Math.round(paint.getX(i)*255)<<16)+(Math.round(paint.getY(i)*255)<<8)+Math.round(paint.getZ(i)*255)
    if([0x2a5563,0x135498,0xd28e0e,0x08162d,0xd8c49c].includes(rgb))
      paint.setXYZ(i,.092+j*.004,.249+j*.008,.506+j*.014)
  }
  update(mesh)
  if(frame&&paint)paint.needsUpdate=true
  c.name=o.name+'-nine-cycles-'+base
  o.parent!.add(c)
}
export function eastMeshes(root:Group,g:WestGrade){
  if(groups.has(root))return
  root.traverse(o=>{const p=o as Mesh;if(p.isMesh)shift(p,g)})
  const a=root.getObjectByName('hsyard-ten-0') as Mesh|undefined
  const b=root.getObjectByName('hsyard-delivery-0') as Mesh|undefined
  if(a?.isMesh&&b?.isMesh&&a.parent&&b.parent&&a.geometry.getAttribute('position').count===6474&&b.geometry.getAttribute('position').count===1758){
    for(const base of [0,7]){
      dispatch(a,g,[908,1822,2732,3671,4617,5531,6474],true,base)
      dispatch(b,g,[242,484,742,996,1244,1496,1758],false,base)
    }
  }
  groups.add(root)
}
