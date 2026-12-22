// SPDX-License-Identifier: MIT
// Run in a blank browser page by export-ripple.mjs. Split the real batched
// cabinet back into individual controls without a second set of dimensions.
import * as T from 'three'
import {mergeVertices} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js'
import world from '../../content/packs/campus.ripple.json'
import {CabinetArt} from '../../src/view/rhythm/cabinet'
import {attractIndex,tunes,keys} from '../../src/systems/rhythm/songs'
import {paper,sleeve} from '../../src/view/rhythm/ink'
import {face} from '../../src/view/rhythm/face'

const vec=new T.Vector3(),v=new T.Vector3()
function centre(g,i){
  const p=g.getAttribute('position')
  return vec.fromBufferAttribute(p,i).add(v.fromBufferAttribute(p,i+1)).add(v.fromBufferAttribute(p,i+2)).multiplyScalar(1/3)
}
function sector({x,y}){
  return (Math.floor((Math.PI/2-Math.atan2(y,x))*4/Math.PI)+8)%8
}
function copy(g,ids,attrs){
  const out=new T.BufferGeometry()
  for(const key of attrs){
    const src=g.getAttribute(key),n=src?.itemSize??(key==='uv'?2:3)
    const dst=new Float32Array(ids.length*n)
    if(src)ids.forEach((j,i)=>dst.set(src.array.subarray(j*n,j*n+n),i*n))
    out.setAttribute(key,new T.BufferAttribute(dst,n))
  }
  return out
}
const name=(i)=>i?'R':'L'
const channels=['position','normal','uv']
async function model(){
  const entity=world.entities.find(e=>e.rhythm)
  const art=new CabinetArt({...entity,p:[0,1.11,0],yaw:0},false)
  const {root,screens}=art
  root.name='Ripple.Centre'
  root.userData={unit:'m',source:entity.id,front:'+Z',tracks:entity.rhythm.songs}
  const shell=root.getObjectByName('Ripple.Chassis'),geom=shell.geometry
  const edge=new T.Color('#cfdeeb'),rgb=new T.Color(),solid=[]
  const sides=screens.map(screen=>{
    screen.updateMatrix()
    return {inv:screen.matrix.clone().invert(),keys:Array.from({length:8},()=>[])}
  })
  // Omit the engine's additive halos and pre-multiplied floor light pools.
  for(const o of [...root.children]){
    if(o.material.transparent){o.removeFromParent();continue}
    if(o===shell||screens.includes(o))continue
    const image=o.material.map?.image
    if(!image){
      o.geometry=mergeVertices(o.geometry)
      o.name=o.material.name='Ripple.LED'
      continue
    }
    const type=image.width===2048?'Marquee':image.width===1024?'Door':
      image.width===368?'Wing':image.width===512?'Reader':
      o.position.z<0?'Vent':'Speaker'
    const side=name(o.position.x>0)
    o.name='Ripple.'+type+(type==='Marquee'?'':'.'+side)+
      (type==='Speaker'?Math.abs(o.position.x)>.5?'.Outer':'.Inner':'')
    o.material.name='Ink.'+type+(type==='Reader'?'.'+side:'')
  }
  for(let i=0;i<geom.attributes.position.count;i+=3){
    rgb.fromBufferAttribute(geom.attributes.color,i)
    if(Math.abs(rgb.r-edge.r)+Math.abs(rgb.g-edge.g)+Math.abs(rgb.b-edge.b)>.00001){
      solid.push(i,i+1,i+2);continue
    }
    const point=centre(geom,i),side=sides[Number(point.x>0)]
    side.keys[sector(point.applyMatrix4(side.inv))].push(i,i+1,i+2)
  }
  shell.geometry=mergeVertices(copy(geom,solid,['position','normal','color']),.00001)
  shell.material=new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.32})
  shell.material.name='Powder coat'
  const rim=new T.MeshStandardMaterial({color:edge,roughness:.29,metalness:.2})
  rim.name='Pearl key edges'
  for(const [i,screen] of screens.entries()){
    const g=screen.geometry,split=sides[i],attract=entity.rhythm.songs
    const tops=split.keys.map(()=>[]),glass=[],side=name(i)
    for(let j=0;j<g.attributes.position.count;j+=3){
      const mid=centre(g,j)
      const ids=mid.z>.005?tops[sector(mid)]:glass
      ids.push(j,j+1,j+2)
    }
    const song=tunes[attract[attractIndex(i,attract.length)]],ink=paper(1536)
    face(ink,sleeve(song.id,1232),song,i,48)
    const tint=screen.material
    tint.map.image=ink.canvas;tint.map.needsUpdate=true
    tint.name='Print.'+side
    screen.material=tint.clone();screen.material.name='Glass.'+side
    screen.name='Ripple.'+side+'.Screen'
    screen.geometry=mergeVertices(copy(g,glass,channels),.00001)
    for(let k=0;k<8;k++){
      if(!tops[k].length||!split.keys[k].length)throw Error('Missing illuminated actuator '+k)
      const cap=copy(g,tops[k],channels),bevel=copy(geom,split.keys[k],channels).applyMatrix4(split.inv)
      const key=new T.BufferGeometry()
      for(const ch of channels){
        const a=cap.getAttribute(ch),b=bevel.getAttribute(ch)
        const attr=new Float32Array(a.array.length+b.array.length)
        attr.set(a.array);attr.set(b.array,a.array.length)
        key.setAttribute(ch,new T.BufferAttribute(attr,a.itemSize))
      }
      key.addGroup(0,tops[k].length,0)
      key.addGroup(tops[k].length,split.keys[k].length,1)
      key.computeBoundingBox()
      const pivot=key.boundingBox.getCenter(new T.Vector3())
      key.translate(-pivot.x,-pivot.y,-pivot.z)
      const obj=new T.Mesh(mergeVertices(key,.00001),[tint,rim])
      obj.name='Ripple.'+side+'.Pad.'+(k+1)
      obj.userData={lane:k,key:keys[k],axis:'-Z'}
      obj.position.copy(pivot);screen.add(obj)
    }
  }
  const scene=new T.Scene()
  scene.name='Xinghu Ripple';scene.add(root)
  root.updateMatrixWorld(true)
  const bounds=new T.Box3().setFromObject(root,true)
  const bytes=await new GLTFExporter().parseAsync(scene,{binary:true,trs:true})
  const url=await new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onerror=reject;reader.onload=()=>resolve(reader.result)
    reader.readAsDataURL(new Blob([bytes]))
  })
  return {min:bounds.min.toArray(),max:bounds.max.toArray(),data:url.split(',')[1]}
}
globalThis.exportRipple=model
