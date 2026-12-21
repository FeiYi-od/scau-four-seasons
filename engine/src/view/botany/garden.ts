// SPDX-License-Identifier: MIT
// The fitted garden authoring kit exports two surfaces. A long blade has
// four original faces around a raised ridge, a hanging one has two.
// Retain root, tip, colour, address and stem direction for each specimen.
import * as T from 'three'
import {refineSurface} from '../modelSource'
import type {Precipitation} from '../precipitation'

type Attr=T.BufferAttribute|T.InterleavedBufferAttribute
function layout(p:Attr,index:T.BufferAttribute){
  const f=index.array
  if(!f.length||f.length%6||f.length>300000||p.count!==f.length)return
  function match(a:number,b:number){
    return p.getX(f[a])===p.getX(f[b])&&p.getY(f[a])===p.getY(f[b])&&p.getZ(f[a])===p.getZ(f[b])
  }
  const faces:number[]=[]
  for(let i=0;i<f.length;){
    if(!match(i,i+3)||!match(i+2,i+4))return
    const long=i+11<f.length&&match(i+2,i+6)&&match(i+1,i+7)&&match(i+2,i+9)&&match(i+8,i+10)&&match(i+5,i+11)
    faces.push(long?4:2);i+=long?12:6
  }
  return faces
}

export function unfoldLeaves(g:T.BufferGeometry,compact:boolean){
  const p=g.getAttribute('position'),tint=g.getAttribute('color'),index=g.index
  if(!p||!tint||!index||!g.hasAttribute('normal')||g.groups.length||g.hasAttribute('uv'))return
  const leaves=layout(p,index)
  if(!leaves)return
  const rows=compact?5:9,vertices=leaves.length*(rows*3+2),triangles=leaves.length*rows*4
  const xyz=new Float32Array(vertices*3),rgb=new Uint8Array(vertices*3),uv=new Uint8Array(vertices*2)
  const indices=vertices<=65536?new Uint16Array(triangles*3):new Uint32Array(triangles*3)
  const parent=index.count<=196608?new Uint16Array(triangles):new Uint32Array(triangles)
  const a=new T.Vector3(),b=a.clone(),c=a.clone(),mid=a.clone(),width=a.clone(),off=a.clone()
  const axis=a.clone(),lip=a.clone(),point=a.clone(),base=a.clone(),sap=new T.Vector3(.105,.184,.058)
  let v=0,face=0,first=0
  const byte=(s:number)=>Math.max(0,Math.min(255,Math.round(255*s)))
  function vertex(q:T.Vector3,x:number,y:number,strength:number){
    const i=v*3
    xyz[i]=q.x;xyz[i+1]=q.y;xyz[i+2]=q.z
    rgb[i]=byte(base.x*strength);rgb[i+1]=byte(base.y*strength);rgb[i+2]=byte(base.z*strength)
    uv[2*v]=byte(x);uv[2*v+1]=byte(y);v++
  }
  function tri(a:number,b:number,c:number,which:number){
    const i=face*3
    indices[i]=a;indices[i+1]=b;indices[i+2]=c
    parent[face++]=first+which
  }
  for(const n of leaves){
    const j=first*3,f=index.array
    a.fromBufferAttribute(p,f[j])
    b.fromBufferAttribute(p,f[j+1])
    c.fromBufferAttribute(p,f[j+5])
    const top=n===4?8:2
    off.fromBufferAttribute(p,f[j+top])
    mid.addVectors(b,c).multiplyScalar(.5)
    width.subVectors(b,c).multiplyScalar(.5)
    const radius=width.length(),turn=Math.sin(1.847*first+13.63*a.x)
    const lift=T.MathUtils.clamp(((off.y-a.y)/Math.max(.01,mid.y-a.y)-.49)*1.67,0,1)
    // A continuous quadratic through the two shoulders. Droop varies with
    // the surveyed tip; an upright plant never acquires a new horizontal lean.
    axis.addVectors(a,off).multiplyScalar(.5)
    mid.sub(axis).multiplyScalar(n===4?.837+.079*turn-.43*lift:1.)
    axis.subVectors(off,a)
    lip.crossVectors(width,axis).normalize()
    if(lip.y<0)lip.negate()
    base.fromBufferAttribute(tint,f[j+6*(n===4?1:0)]).multiplyScalar(n===4?1.01:1.42)
    base.lerp(sap,.319)
    const start=v
    vertex(a,.5,0,.43)
    for(let row=1;row<=rows;row++){
      const t=row/(rows+1),arch=4*t*(1-t)
      const w=radius*Math.pow(arch,.96)*(.722+.084*t+.15*turn-.069*lift)
      b.copy(a).addScaledVector(axis,t).addScaledVector(mid,arch).addScaledVector(width,.56*turn*arch*(1.-t))
      for(let side=1;side>=-1;side--){
        const curl=side*(t-.28)*turn*.81-Math.abs(side)*.104
        point.copy(b).addScaledVector(width,side*w/Math.max(.000001,radius)).addScaledVector(lip,w*(.07+curl))
        vertex(point,.5-.5*side,t,(.56+.59*t+.138*arch)*(1.-.126*Math.abs(side)-turn*side*.038))
      }
      const at=v-3,near=n===4&&t>.5?2:0
      for(let k=0;k<2;k++){
        if(row===1)tri(start,at+k,at+k+1,k)
        else{
          tri(at-3+k,at+k,at+k+1,near+k)
          tri(at-3+k,at+k+1,at-2+k,near+k)
        }
      }
    }
    const end=v
    vertex(off,.5,1,1.16)
    tri(end-3,end,end-2,n-2);tri(end-2,end,end-1,n-1)
    first+=n
  }
  const detail=new T.BufferGeometry()
  detail.setAttribute('position',new T.BufferAttribute(xyz,3))
  detail.setAttribute('color',new T.BufferAttribute(rgb,3,true))
  detail.setAttribute('leafUV',new T.BufferAttribute(uv,2,true))
  detail.setIndex(new T.BufferAttribute(indices,1))
  detail.computeVertexNormals();detail.computeBoundingSphere()
  return {detail,parent,leaves:leaves.length}
}

const done=new WeakSet<T.Mesh>()
export function gardenFoliage(root:T.Object3D,weather:Precipitation,compact:boolean){
  let count=0
  root.traverse(o=>{
    if(!(o instanceof T.Mesh)||o instanceof T.InstancedMesh||done.has(o)||
       !(o.material instanceof T.MeshStandardMaterial)||o.material.name!=='garden plant'||
       o.userData.siteZone!=='plant'||o.material.map)return
    const spans=o.userData.sourceSpans
    if(!Array.isArray(spans)||!spans.length||!spans.every(r=>Array.isArray(r)&&typeof r[2]==='string'&&r[2].startsWith('garden.plants.')))return
    const result=unfoldLeaves(o.geometry,compact)
    if(!result)return
    const {detail,parent,leaves}=result
    refineSurface(o,detail,parent)
    const m=o.material.clone()
    m.customProgramCacheKey=()=>'garden-leaves-v1'
    m.roughness=.56
    m.onBeforeCompile=s=>{
      s.uniforms.leafTime=weather.uniforms.weatherTime
      s.uniforms.leafRain=weather.uniforms.rainfall
      s.vertexShader='attribute vec2 leafUV; varying vec2 bladeUV; uniform float leafTime,leafRain;\n'+
        s.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          bladeUV=leafUV;
          vec3 pos=(modelMatrix*vec4(position,1.)).xyz;
          float breeze=sin(dot(pos.xz,vec2(-.165,.061))+leafTime*1.35);
          float pulse=sin(dot(pos.xz,vec2(.72,-1.1))+leafTime*3.8);
          float sway=(.009*breeze+.002*pulse)*(1.+leafRain)*leafUV.y*leafUV.y;
          transformed+=vec3(sway,.18*sway,-.38*sway);
        `)
      s.fragmentShader='varying vec2 bladeUV;\n'+s.fragmentShader.replace('#include <color_fragment>',`
          #include <color_fragment>
          float midrib=abs(bladeUV.x-.5);
          float frequency=bladeUV.y*22.-midrib*3.91+.44*midrib*midrib;
          float band=1.-smoothstep(.12,.56,fwidth(frequency));
          float veins=.5+.5*cos(6.283185*frequency);
          float ridge=1.-smoothstep(.005,.022+fwidth(bladeUV.x),midrib);
          float edge=smoothstep(.36,.5,midrib);
          diffuseColor.rgb*=1.+(.119*veins*veins+.414*ridge+.17*edge)*band;
        `).replace('#include <opaque_fragment>',`
          outgoingLight+=diffuseColor.rgb*(.052+.107*bladeUV.y)*(.49+.51*max(.0,normal.z));
          #include <opaque_fragment>
        `)
    }
    o.material=m
    done.add(o)
    count+=leaves
  })
  return count
}
