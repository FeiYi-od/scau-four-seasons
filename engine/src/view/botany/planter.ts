// SPDX-License-Identifier: MIT
import * as T from 'three'
import {Shape} from '../grounds/shape'
import {registerFitting} from '../modelSource'

/** A stone planting box can be an oriented cuboid in a joined mesh. Fit the
 * trim to the source, including its yaw. Reject skewed / open / changed boxes. */
export function planterFrame(g:T.BufferGeometry,first:number){
  const index=g.index,p=g.getAttribute('position')
  if(!index||!p||!Number.isInteger(first)||first<0||first*3+36>index.count)return
  const corners:T.Vector3[]=[]
  for(let k=0;k<36;k++){
    const v=new T.Vector3().fromBufferAttribute(p,index.getX(first*3+k))
    if(!corners.some(a=>a.distanceToSquared(v)<.000001))corners.push(v)
  }
  if(corners.length!==8)return
  const box=new T.Box3().setFromPoints(corners)
  const cap=corners.filter(c=>c.y>box.max.y-.001),height=box.max.y-box.min.y
  if(cap.length!==4||height<.12||height>1.6)return
  const p0=cap[0],edge=cap.slice(1).sort((a,b)=>p0.distanceToSquared(a)-p0.distanceToSquared(b))
  const u=edge[1].clone().sub(p0).setY(0).normalize(),v=new T.Vector3(-u.z,0,u.x)
  const center=box.getCenter(new T.Vector3()).setY(box.max.y)
  const x=p0.distanceTo(edge[1])*.5,z=p0.distanceTo(edge[0])*.5
  if(!(x>=z&&x<12&&z>.18)||corners.some(c=>{
    const q=c.clone().sub(center)
    return Math.abs(Math.abs(q.dot(u))-x)>.002||Math.abs(Math.abs(q.dot(v))-z)>.002||
      Math.min(Math.abs(q.y),Math.abs(q.y+height))>.002
  }))return
  return {center,u,v,x,z,height}
}

const applied=new WeakMap<T.Mesh,Set<number>>()
export function dressPlanter(host:T.Mesh,first:number,noise:T.Texture){
  if(applied.get(host)?.has(first)||host instanceof T.InstancedMesh)return
  const frame=planterFrame(host.geometry,first)
  if(!frame)return
  const {center,u,v,x,z,height}=frame
  const shape=new Shape(),coords:number[]=[]
  // One material for honed cap, darker reveal, split granite and compost.
  // Duplicate the corners on a chamfer so it catches a narrow line of sun.
  function vertex(i:number,trim:number,h:number,tint:number,kind:number){
    const a=(x-trim)*(i<2?-1:1),b=(z-trim)*(i===0||i===3?-1:1)
    shape.point(center.x+a*u.x+b*v.x,center.y+h,center.z+a*u.z+b*v.z,tint)
    coords.push(a,h,b,kind)
  }
  const band=Math.min(.097,z*.23)
  const section=[
    [-.003,-height+.003,0x534b44],[-.003,-height+.06,0x71675d],[-.012,-height+.067,0xb2a395],
    [-.012,-.054,0x68574d],[-.012,-.046,0x64544a],[-.029,-.042,0xc4b7a8],
    [-.029,.025,0xd1c9bc],[-.02,.034,0xb7ad9d],[band,.034,0x928679],
    [band+.008,.026,0x766450],[band+.008,.008,0x4a3826]
  ]
  for(let i=1;i<section.length;i++)for(let j=0;j<4;j++){
    const [a,h,tint]=section[i-1],[b,k]=section[i],at=shape.count
    const next=(j+1)%4,type=i===3?1:0
    vertex(j,a,h,tint,type);vertex(next,a,h,tint,type)
    vertex(next,b,k,tint,type);vertex(j,b,k,tint,type)
    shape.quad(at,at+1,at+2,at+3)
  }
  const base=shape.count
  for(let j=0;j<4;j++)vertex(j,band,.009,0x654a32,2)
  shape.quad(base,base+1,base+2,base+3)
  const g=shape.geometry()
  g.setAttribute('bed',new T.Float32BufferAttribute(coords,4))
  const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.84})
  m.name='五山 · 花岗岩与种植土'
  m.customProgramCacheKey=()=>'stone-planter-v1'
  m.onBeforeCompile=s=>{
    s.uniforms.soilGrain={value:noise}
    s.uniforms.bedSize={value:new T.Vector2(x-band,z-band)}
    s.vertexShader='attribute vec4 bed; varying vec4 bedUVW;\n'+s.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n bedUVW=bed;')
    s.fragmentShader='uniform sampler2D soilGrain; uniform vec2 bedSize; varying vec4 bedUVW;\n'+
      s.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        bool compost=bedUVW.w>1.5;
        vec2 st=compost?bedUVW.xz:vec2(bedUVW.x+bedUVW.z,bedUVW.y+.53*bedUVW.z);
        vec3 grit=texture2D(soilGrain,st*.86).rgb-.5;
        vec3 vein=texture2D(soilGrain,st*.173).rgb-.5;
        if(compost){
          vec2 edge=bedSize-abs(st);
          float rim=smoothstep(.0,.067,min(edge.x,edge.y));
          float shade=smoothstep(.04,.46,abs(st.y)+.084*vein.x);
          float pebble=smoothstep(.19,.37,vein.y+.36*grit.z);
          diffuseColor.rgb*=max(.17,.88+1.06*grit.y+1.04*vein.r+1.22*pebble)*(.54+.46*rim)*(.39+.61*shade);
        }else{
          float grain=.28*grit.r+.22*grit.b+.117*vein.g;
          float reveal=bedUVW.w>.5?1.-.4*smoothstep(-.111,-.052,bedUVW.y):1.;
          diffuseColor.rgb*=(.97+grain)*reveal;
        }
      `)
  }
  const detail=new T.Mesh(g,m)
  detail.name='五山 · 花槽收边'
  detail.receiveShadow=true
  detail.userData.siteZone='plant'
  registerFitting(detail,host,first,12)
  host.add(detail)
  if(!applied.has(host))applied.set(host,new Set())
  applied.get(host)!.add(first)
  return detail
}
