// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three'
import {makeSky} from '@engine'

let buffer
export async function loadPlaza() {
  if(buffer)return
  const raw=atob(document.getElementById('shell').textContent.trim())
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i)
  buffer=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  if(new DataView(buffer).getUint32(0)!==0x57534831)throw Error('找不到高清场馆外壳')
}

// Preserve planting positions. Use three levels of procedural canopy at the gym scale.
function groves(scene,points,web) {
  const box=new T.Object3D()
  let seed=1345
  const rnd=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
  const count=points.length/4
  const total=points.reduce((n,v,i)=>n+Number(i%4===3&&!v),0)
  if(!count)return
  const group=new T.Group()
  const leaves=new T.InstancedMesh(new T.IcosahedronGeometry(1,web?0:1),
                 new T.MeshLambertMaterial({flatShading:true}),count+total*(web?3:8))
  const stems=new T.InstancedMesh(new T.CylinderGeometry(.085,.18,1,7),
                new T.MeshStandardMaterial({color:0x685139}),total)
  group.add(leaves,stems)
  let l=0,t=0
  for(let i=0;i<points.length;i+=4){
    const x=points[i],y=points[i+2],z=-points[i+1]
    const shrub=points[i+3]
    const volume=shrub?.34+rnd()*.63:2.23+rnd()*2.23
    const top=shrub?volume*.44:volume*1.41+.74
    if(!shrub){
      box.position.set(x,y+top*.46,z)
      box.rotation.set(0,0,0)
      box.scale.set(1,top*1.15,1)
      box.updateMatrix()
      stems.setMatrixAt(t++,box.matrix)
    }
    const hue=.194+.11*rnd(),light=.248+.149*rnd()
    for(let j=0;j<(shrub?1:web?4:9);j++){
      const angle=j*2.399
      const r=!j?0:.68*volume
      box.position.set(x+r*Math.cos(angle),y+top+(j?rnd()-.5:.14)*volume,z+r*Math.sin(angle))
      box.rotation.set(.4*rnd(),angle,.3*rnd())
      const size=volume*(j?.512:.901)
      box.scale.set(size*(1+rnd()*.31),size*(shrub?.77:.983),size)
      box.updateMatrix()
      leaves.setMatrixAt(l,box.matrix)
      leaves.setColorAt(l++,new T.Color().setHSL(hue,.326+rnd()*.22,light+rnd()*.076))
    }
  }
  leaves.castShadow=stems.castShadow=true
  leaves.receiveShadow=true
  group.name='三馆林带'
  scene.add(group)
}

export function campusShell(scene,origin,web,sun) {
  const [,scale,n,k,plants]=new Uint32Array(buffer,0,5)
  const Coord=scale===100?Int16Array:Int32Array
  const coords=new Coord(buffer,20,n*3)
  const offset=20+coords.byteLength
  const rgb=new Uint8Array(buffer,offset,n*3)
  const aligned=(offset+rgb.byteLength+3)&~3
  const index=new Uint32Array(buffer,aligned,k)
  const points=new Float32Array(buffer,aligned+index.byteLength,plants*4)
  const positions=new Float32Array(3*n),colors=new Uint8Array(3*n)
  for(let i=0,j=0;i<n;i++,j+=3) {
    positions[j]=coords[i]/scale+120
    positions[j+1]=coords[i+2*n]/scale
    positions[j+2]=540-coords[i+n]/scale
    colors[j]=rgb[i]
    colors[j+1]=rgb[i+n]
    colors[j+2]=rgb[i+2*n]
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(positions,3))
  geo.setAttribute('color',new T.BufferAttribute(colors,3,true))
  geo.setIndex(new T.BufferAttribute(index,1))
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.632,metalness:.153,
                                        flatShading:true,side:T.DoubleSide})
  const mesh=new T.Mesh(geo,mat)
  mesh.castShadow=mesh.receiveShadow=true
  mesh.name='三馆 · R74'
  const site=new T.Group()
  site.position.set(-origin[0],-origin[2],origin[1])
  site.add(mesh)
  groves(site,points,web)
  scene.add(site)
  scene.background=new T.Color('#dbe9ec')
  scene.fog=new T.FogExp2(0xd8e7ee,.00345)
  // The sky is outside all overview positions. Exterior shadows favour the street.
  const sky=makeSky('#5597cd','#e6eee7','#f5f8f6')
  sky.scale.setScalar(1.55)
  scene.add(sky)
  const ground=new T.Mesh(new T.PlaneGeometry(1300,1300),new T.MeshLambertMaterial({color:0x96ad76}))
  ground.rotation.x=-Math.PI/2
  ground.position.y=-5.7
  scene.add(ground)
  sun.position.set(30,47,21)
  sun.shadow.camera.far=156
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.013
  sun.intensity=2.46
}
