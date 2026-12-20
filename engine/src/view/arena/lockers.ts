// SPDX-License-Identifier: MIT
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {lockerLinks} from '../../adapters/arenaLockers'
import type {World} from '../../kernel/world'
import {registerComponents} from '../modelSource'

type RGB=[number,number,number]
const shell:RGB=[.039,.051,.067],lining:RGB=[.215,.265,.275],nickel:RGB=[.328,.377,.386]
function assembly(){
  const vertices:number[]=[],normals:number[]=[],colors:number[]=[],index:number[]=[]
  function add(g:T.BufferGeometry,color:RGB){
    const start=vertices.length/3,pos=g.getAttribute('position'),normal=g.getAttribute('normal')
    for(let i=0;i<pos.count;i++){
      vertices.push(pos.getX(i),pos.getY(i),pos.getZ(i))
      normals.push(normal.getX(i),normal.getY(i),normal.getZ(i))
      colors.push(...color)
    }
    if(g.index)for(const v of g.index.array)index.push(start+v)
    else for(let i=0;i<pos.count;i++)index.push(start+i)
    g.dispose()
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:RGB,bevel=0){
    add((bevel?new RoundedBoxGeometry(w,h,d,1,bevel):new T.BoxGeometry(w,h,d)).translate(x,y,z),color)
  }
  function finish(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    g.setIndex(index)
    return g
  }
  return {add,box,finish}
}

// Cut open the original impenetrable iron proxy in its own GLB frame.
// Local +Z is the front, rotated by the source instance's quaternion.
function casing(){
  const {box,finish}=assembly()
  box(0,.94,-.191,.433,1.88,.092,shell)
  box(0,.94,-.143,.396,1.8,.004,[.122,.148,.151])
  for(const x of [-.20725,.20725]){
    box(x,.94,.036,.0185,1.88,.362,shell)
    box(x*.952,.94,.029,.002,1.8,.314,lining)
  }
  for(const [y,h] of [[.0345,.069],[.96,.018],[1.8655,.029]]){
    box(0,y,.036,.396,h,.362,lining)
    box(0,y,.219,.431,h,.004,shell)
  }
  for(const y of [.069,.969]){
    box(0,y+.0008,.04,.382,.0016,.341,[.098,.127,.131])
    for(const x of [-.125,.125])box(x,y+.767,-.125,.018,.041,.039,nickel)
  }
  const g=finish(),p=g.getAttribute('position'),c=g.getAttribute('color')
  // A soft ambient gradient inside the lined cavity. Positions stay in
  // the original shell frame so the effect is independent of the camera.
  for(let i=0;i<p.count;i++){
    const y=p.getY(i),z=p.getZ(i)
    const opening=T.MathUtils.smoothstep(z,-.15,.216)
    const rise=T.MathUtils.smoothstep(y,.08,1.86)
    const scale=.52+.37*opening+.12*rise
    c.setXYZ(i,c.getX(i)*scale,c.getY(i)*scale,c.getZ(i)*scale)
  }
  return g
}

// Recover the six actual components of the Blender leaf. Both levels use
// the same tooling. Soften the edge of each fold and keep the vent reveals.
function leaf(raw:T.BufferGeometry,detail:boolean){
  const {add,box,finish}=assembly()
  const a=raw.getAttribute('position'),rgb=raw.getAttribute('color'),idx=raw.index!
  if(idx.count!==432||!rgb)throw Error('Changed locker sheet export')
  for(let i=0;i<216;i+=36){
    const lo=new T.Vector3(Infinity,Infinity,Infinity),hi=lo.clone().multiplyScalar(-1)
    const v=new T.Vector3()
    for(let j=i;j<i+36;j++){v.fromBufferAttribute(a,idx.getX(j));lo.min(v);hi.max(v)}
    const c=lo.clone().lerp(hi,.5),d=hi.clone().sub(lo),k=idx.getX(i)
    const color:RGB=[rgb.getX(k),rgb.getY(k),rgb.getZ(k)]
    box(-c.x,c.y-.51,.245-c.z,d.x,d.y,d.z,color,!detail?0:i===0?.006:i===36?.004:0)
    if(detail&&i>=72){
      add(new T.PlaneGeometry(.234,.006).rotateY(Math.PI).translate(0,c.y-.514,-.0278),shell)
      add(new T.PlaneGeometry(.232,.011).translate(0,c.y-.51,.0207),lining)
    }
  }
  if(!detail)return finish()
  // Hinge knuckles, escutcheon and mechanical latch on the inside.
  for(const h of [-.316,.316]){
    add(new T.CylinderGeometry(.005,.005,.091,6,1,true).translate(.208,h,-.02),nickel)
    box(.192,h,0,.021,.077,.042,nickel)
  }
  add(new T.CylinderGeometry(.015,.015,.004,10).rotateX(Math.PI/2).translate(-.14,.016,-.053),nickel)
  box(-.14,.016,-.055,.012,.003,.002,shell)
  box(-.14,-.024,-.052,.034,.024,.005,shell)
  box(-.151,.016,.024,.065,.018,.011,nickel)
  // Open leaf: the latch, return folds and inner vent slots remain visible.
  for(const x of [-.182,.182])box(x,0,.021,.016,.834,.003,lining)
  box(0,.134,-.022,.117,.057,.005,shell)
  return finish()
}

function labels(ids:string[]){
  const c=document.createElement('canvas')
  c.width=768;c.height=192
  const p=c.getContext('2d')!
  p.font='700 40px Arial';p.textAlign='center';p.textBaseline='middle'
  for(const [i,id] of ids.entries()){
    const [,block,tier]=/\.([ew]\d+)\.(upper|lower)$/.exec(id)!
    const x=128*(i%6),y=64*Math.floor(i/6),up=tier==='upper'
    p.fillStyle='#e8e4d5';p.fillRect(x,y,128,64)
    p.fillStyle='#253943';p.fillText(block.toUpperCase(),x+51,y+34)
    p.fillStyle=block[0]==='w'?'#ae4c27':'#197781'
    p.beginPath();p.moveTo(x+101,y+(up?18:46));p.lineTo(x+88,y+(up?40:24));p.lineTo(x+114,y+(up?40:24));p.fill()
  }
  const atlas=new T.CanvasTexture(c)
  atlas.colorSpace=T.SRGBColorSpace;atlas.anisotropy=2
  const material=new T.MeshBasicMaterial({map:atlas})
  material.customProgramCacheKey=()=>'locker-label-v1'
  material.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      float n=float(gl_InstanceID);
      vMapUv=(vec2(mod(n,6.),2.-floor(n/6.))+mix(vec2(.02),vec2(.98),vMapUv))/vec2(6.,3.);`)
  }
  const plate=new T.PlaneGeometry(.103,.049).rotateY(Math.PI).translate(0,.134,-.026)
  return new T.InstancedMesh(plate,material,ids.length)
}

/** One stationary frame draw, one moving draw and one close-up label
 * draw per visible bank. The banks are 25 m apart: a single aggregate
 * sphere kept all the other doors in every first-person close-up. */
export function lockerView(root:T.Object3D,w:World){
  const group=root.getObjectByName('instance-locker')
  if(!group)return
  const links=[...lockerLinks(w.def)]
  if(!links.length)return
  const frame=group.children.find(o=>o instanceof T.InstancedMesh&&o.material.name==='gym-metal') as T.InstancedMesh
  const source=group.children.find(o=>o instanceof T.InstancedMesh&&o.material.name==='gym-wall') as T.InstancedMesh
  if(!frame||!source||source.count!==18||links.length!==36)throw Error('Check locker instance links')
  const fine=leaf(source.geometry,true),coarse=leaf(source.geometry,false),shells=casing()
  const matrix=new T.Matrix4(),unit=new T.Vector3(1,1,1)
  const p=new T.Vector3(),q=new T.Quaternion()
  group.remove(frame,source)
  const bank=(id:string)=>{
    const rows=links.filter(l=>l.e.slide!.gate===id+'.reach')
    const frames=rows.filter(l=>l.tier==='lower')
    if(rows.length!==18||frames.length!==9)throw Error('Check locker bank membership')
    const body=new T.InstancedMesh(shells,frame.material,frames.length)
    body.name='locker-frame';body.receiveShadow=frame.receiveShadow
    frames.forEach(({index},i)=>{frame.getMatrixAt(index,matrix);body.setMatrixAt(i,matrix)})
    registerComponents(body,frames.map(({index})=>({entity:id,source:frame,ordinal:index,component:'case'})))
    const leaves=new T.InstancedMesh(coarse,source.material,rows.length)
    leaves.name='locker-leaves';leaves.receiveShadow=source.receiveShadow
    // Indoor storage is fully covered. Keep its geometry out of the
    // outdoor sun map and use cavity shading and the lobby bounce light.
    const tags=labels(rows.map(l=>l.e.id));tags.name='locker-labels'
    tags.instanceMatrix=leaves.instanceMatrix
    leaves.instanceMatrix.setUsage(T.DynamicDrawUsage)
    const mapping=rows.map(({e,index,tier})=>({entity:e.id,source,ordinal:index,component:tier}))
    registerComponents(leaves,mapping);registerComponents(tags,mapping)
    group.add(body,leaves,tags)
    const last=rows.map(()=>-1)
    function sync(){
      let changed=false
      for(let i=0;i<rows.length;i++){
        const {e}=rows[i],f=w.state.gates[e.id].fraction
        if(last[i]===f)continue
        last[i]=f;changed=true
        p.fromArray(w.physics.p(e.id));q.fromArray(w.physics.q(e.id))
        leaves.setMatrixAt(i,matrix.compose(p,q,unit))
      }
      if(changed){
        leaves.instanceMatrix.needsUpdate=true
        leaves.computeBoundingSphere()
        tags.boundingSphere=leaves.boundingSphere?.clone()??null
      }
    }
    sync()
    const centre=new T.Vector3().fromArray(w.defs.get(id)!.p)
    return (eye:T.Vector3)=>{
      // Both meshes are derived from the same original leaf. Fine folds
      // and the label appear together, with a 2 m hysteresis on exit.
      const threshold=leaves.geometry===fine?11:9
      tags.visible=eye.distanceToSquared(centre)<threshold*threshold
      leaves.geometry=tags.visible?fine:coarse
      sync()
    }
  }
  const west=bank('arena.west-lockers'),east=bank('arena.east-lockers')
  return (eye:T.Vector3)=>{
    group.visible=Math.abs(eye.x-154.5)<62&&Math.abs(eye.z-528)<42
    if(!group.visible)return
    west(eye);east(eye)
  }
}
