import * as T from 'three'
import type {World} from '../kernel/world'
import {vadd,mul} from '../kernel/math'
import {G} from '../kernel/protocol'
// Preserve the original Blender net vertices including instancing. Only deflect
// strings within the rim's underside. The immutable rigid rim is not animated.
export function baskets(w:World,scene:T.Scene){
  const list=w.rings.map(e=>new T.Vector4(...e.p,99))
  if(list.length){
    const seen=new Set<T.Material>()
    scene.traverse(o=>{
      if(!(o instanceof T.Mesh)||![o.name,o.parent?.name,o.parent?.parent?.name].some(s=>s?.includes('basket')))return
      const m=o.material
      if(seen.has(m)||!(m instanceof T.MeshStandardMaterial))return
      seen.add(m)
      m.customProgramCacheKey=()=>'rim-'+list.length
      m.onBeforeCompile=s=>{
        s.uniforms.rings={value:list}
        s.vertexShader='uniform vec4 rings['+list.length+'];\n'+s.vertexShader.replace('#include <project_vertex>',`
          vec4 worldNet=vec4(transformed,1.0);
          #ifdef USE_INSTANCING
            worldNet=instanceMatrix*worldNet;
          #endif
          worldNet=modelMatrix*worldNet;
          for(int i=0;i<${list.length};i++){
            vec3 local=worldNet.xyz-rings[i].xyz;
            float t=rings[i].w;
            if(t<1.1 && local.y<-.014 && local.y>-.58 && length(local.xz)<.233){
              float k=smoothstep(0.0,.42,-local.y)*(1.0-t/1.1);
              worldNet.y-=sin(t*19.0)*.060*k;
              worldNet.xz+=(local.xz*.39*sin(t*21.0+local.y*4.0)+vec2(.062,.029)*sin(t*17.0))*k;
            }
          }
          vec4 mvPosition=viewMatrix*worldNet;
          gl_Position=projectionMatrix*mvPosition;
        `)
      }
    })
    w.events.subscribe(events=>{
      for(const e of events)if(e.type==='ring.scored'){
        const i=w.rings.findIndex(r=>r.id===e.target)
        if(i>=0)list[i].w=0
      }
    })
  }
  const dots=new T.InstancedMesh(new T.SphereGeometry(.021,7,5),new T.MeshBasicMaterial({color:'#ffeb99',transparent:true,opacity:.86}),22)
  dots.frustumCulled=false
  scene.add(dots)
  const matrix=new T.Matrix4()
  return (dt:number,holding:boolean,assist:boolean)=>{
    for(const v of list)if(v.w<1.2)v.w+=dt
    const a=w.actor
    dots.visible=holding&&!!a.held
    if(!dots.visible)return
    const shot=w.shot(a.charge,assist)!,from=w.position(a.held!)
    dots.material.color.set(shot.target&&Math.abs(shot.sweet-a.charge)<.079?0x6bfeb9:0xffe39f)
    const v=shot.velocity
    let pos=from
    for(let i=0;i<22;i++){
      const t=shot.flight*(i+1)/22
      const k=t-.029*t*t
      const next=vadd(vadd(from,mul(v,k)),[0,-.5*G*t*t*(1-.020*t),0])
      dots.count=i
      const hit=w.physics.cast(pos,next,.035,['player',a.held!])
      if(hit)break
      const scale=.69+i*.025
      matrix.makeScale(scale,scale,scale).setPosition(...next)
      dots.setMatrixAt(i,matrix)
      dots.count=i+1;pos=next
    }
    dots.instanceMatrix.needsUpdate=true
  }
}
