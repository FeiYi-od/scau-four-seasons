// SPDX-License-Identifier: MIT
import {printRow,lacquer} from './lettering.mjs'
// Local metre coordinates. Plain painted parts share a vertex-colour batch.
// Mapped/metallic materials and geometry with authored RGB keep their own shader.
export function workshop(T,merge,ground,block,night) {
  const root = new T.Group(), paints = new Map(), sheets = new Map()
  const grey = new T.MeshStandardMaterial({vertexColors:true,roughness:.77})
  function paint(c){
    if(c?.isMaterial)return c
    if(!paints.has(c))paints.set(c,new T.MeshStandardMaterial({color:c}))
    return paints.get(c)
  }
  function mesh(g,m,x,y,z,yaw=0){
    const node=new T.Mesh(g,paint(m))
    node.position.set(x,y,z);node.rotation.y=yaw
    root.add(node)
    return node
  }
  function box(x,y,z,w,h,d,c,yaw=0){
    return mesh(new T.BoxGeometry(w,h,d),c,x,y,z,yaw)
  }
  const up=new T.Vector3(0,1,0)
  function rod(a,b,r,c,sides=8){
    const dir=new T.Vector3(...b).sub(new T.Vector3(...a))
    const part=mesh(new T.CylinderGeometry(r,r,dir.length(),sides),c,
      (a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
    part.quaternion.setFromUnitVectors(up,dir.normalize())
    return part
  }
  function sign(key,w,h,draw,clear=false,glow=.12){
    if(sheets.has(key))return sheets.get(key)
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    draw(canvas.getContext('2d'),w,h)
    const map=new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=12
    const m=new T.MeshStandardMaterial({map,roughness:.63,transparent:clear,
      emissiveMap:map,emissive:0xffffff,emissiveIntensity:glow,depthWrite:!clear})
    sheets.set(key,m)
    return m
  }
  function label(text,x,y,z,w,h,yaw=0,o={}){
    const scale=Math.min(2816/w,960/h,Math.max(1180,256/h))
    const width=Math.round(w*scale),height=Math.round(h*scale)
    const mat=sign(JSON.stringify([text,width,height,o]),width,height,(g,W,H)=>{
      if(o.bg)return lacquer(g,W,H,text)
      const rows=text.split('\n'),line=H/rows.length
      g.fillStyle=o.fg||'#fbfbf4'
      g.shadowColor='#111a2188';g.shadowOffsetY=line*.014;g.shadowBlur=line*.017
      rows.forEach((s,i)=>printRow(g,s,W/2,line*(i+.5),W*.965,line*.78,
        {weight:o.weight??600,spacing:.079}))
    },!o.bg,o.glow??.14)
    return mesh(new T.PlaneGeometry(w,h),mat,x,y,z,yaw)
  }
  function finish(){
    const out=new T.Group(), buckets=new Map()
    const flat=new Set(paints.values())
    root.updateMatrixWorld(true)
    root.traverseVisible(p=>{
      if(!p.isMesh)return
      const m=p.material, geo=p.geometry.clone().applyMatrix4(p.matrixWorld)
      const simple=flat.has(m)&&!geo.attributes.color
      if(simple){
        const attr=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3)
        for(let i=0;i<attr.count;i++)attr.setXYZ(i,m.color.r,m.color.g,m.color.b)
        geo.setAttribute('color',attr)
      }
      const material=simple?grey:m
      const x=p.matrixWorld.elements[12],z=p.matrixWorld.elements[14]
      const key=[material.id,!!geo.index,Object.keys(geo.attributes).sort(),Math.floor(x/32),Math.floor(z/32)].join('/')
      if(!buckets.has(key))buckets.set(key,{material,parts:[]})
      buckets.get(key).parts.push(geo)
    })
    for(const {material,parts} of buckets.values()){
      const geom=parts.length===1?parts[0]:merge(parts,false)
      geom.computeBoundingSphere()
      const item=new T.Mesh(geom,material)
      item.receiveShadow=true;item.castShadow=!material.transparent
      out.add(item)
    }
    return out
  }
  return {T,root,ground,box,rod,label,block,night,sign,mesh,finish}
}
