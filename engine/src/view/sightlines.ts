// SPDX-License-Identifier: MIT
import {Mesh,type Object3D,type Material,type Vector3} from 'three'
import {clamp} from '../kernel/math'
import type {Vec} from '../content/schema'

type Point=Pick<Vector3,'x'|'y'|'z'>
const smooth=(p:number)=>{const t=clamp(p);return t*t*(3-2*t)}

/** Distance to the part of the eye-to-target segment level with a standing
 * body. Include the ends of the vertical capsule, so a raised camera can
 * see over the crowd. The target's own space is never screened. */
function overlap(eye:Point,actor:Point,top:number,x:number,y:number,z:number,r:number){
  const dx=x-eye.x,dz=z-eye.z,dy=y-eye.y,h=dx*dx+dz*dz,d=h+dy*dy
  if(d<.01)return 0
  const ax=actor.x-eye.x,az=actor.z-eye.z,along=ax*dx+az*dz
  const low=actor.y+.19-eye.y,high=actor.y+top-.16-eye.y
  let t=clamp(along/Math.max(.00001,h))
  if(dy*t<low)t=clamp((along+low*dy)/d)
  else if(dy*t>high)t=clamp((along+high*dy)/d)
  const gap=dy*t-clamp(dy*t,low,high)
  const lateral=Math.hypot(dx*t-ax,dz*t-az,gap)
  return smooth((r-lateral)/.265)*smooth(((1-t)*Math.sqrt(d)-.18)/.55)
}

export function obstruction(eye:Point,body:Point,height:number,hero:Vec,first:boolean,ball?:Vec,low=false){
  const dx=body.x-eye.x,dz=body.z-eye.z,dy=eye.y-body.y
  // When the camera is inside a shoulder, the whole head can fill the screen.
  const near=smooth((.72-Math.hypot(dx,dz,dy-clamp(dy,.15,height-.10)))/.39)
  if(first||near===1)return near
  const [x,y,z]=hero
  const torso=overlap(eye,body,height,x,y+(low?.75:1.32),z,.49)
  const legs=overlap(eye,body,height,x,y+.42,z,.43)
  // Keep the silhouette of a defender playing the ball. Only unrelated
  // foreground traffic should recede when the ball is further away.
  let cover=0
  if(ball&&Math.hypot(ball[0]-body.x,ball[2]-body.z)>1.12){
    cover=overlap(eye,body,height,ball[0],ball[1],ball[2],.48)
  }
  return Math.max(near,.97*torso,.82*legs,.72*cover)
}

// Every layer (shirt, skin and hair) uses the same stationary pattern.
// Ordinary transparency would expose the inside of a head or a shirt.
const mask=`
  #include <clipping_planes_fragment>
  vec2 wsPixel=floor(gl_FragCoord.xy);
  if(fract(52.98294*fract(dot(wsPixel,vec2(.06711056,.00583715)))) < screenCover) discard;
`
type Copy={material:Material;version:number}
class Screen{
  cover={value:0}
  identity=''
  last=0
  copies=new Map<Material,Copy>()
  variant=(src:Material)=>{
    const old=this.copies.get(src)
    if(old?.version===src.version)return old.material
    old?.material.dispose()
    const variant=src.clone(),key=src.customProgramCacheKey()
    variant.customProgramCacheKey=()=>key+':screen-cover'
    const tailor=src.onBeforeCompile
    variant.onBeforeCompile=(shader,renderer)=>{
      tailor.call(src,shader,renderer)
      shader.uniforms.screenCover=this.cover
      shader.fragmentShader='uniform float screenCover;\n'+shader.fragmentShader
        .replace('#include <clipping_planes_fragment>',mask)
    }
    this.copies.set(src,{material:variant,version:src.version})
    return variant
  }
  dispose(){
    for(const {material} of this.copies.values())material.dispose()
    this.copies.clear()
  }
}

/** A view-only pass. Never modify an actor, its shared materials, collision
 * filter, shadow depth material or the camera path. The pool can swap bodies
 * on the next tick. Restore the original meshes even on a failed draw. */
export class Sightlines{
  private screens=new Map<Object3D,Screen>()
  private restore=new Map<Mesh,Material|Material[]>()
  private time=0
  private hidden:Object3D[]=[]
  private active=new Set<Object3D>()
  begin(dt:number){
    this.active.clear()
    this.time+=dt
  }
  apply(root:Object3D,eye:Point,hero:Vec,first:boolean,dt:number,ball?:Vec,low=false){
    if(!root.visible)return
    const top=root.userData.stature?root.userData.stature*.01:root.scale.y*1.76
    const target=obstruction(eye,root.position,top,hero,first,ball,low)
    let screen=this.screens.get(root)
    if(!screen&&!target)return
    if(!screen)this.screens.set(root,screen=new Screen())
    this.active.add(root)
    const prev=screen.cover.value
    // Fade out fast enough for a runner cutting in. Ease back more slowly.
    const elapsed=dt>0?dt:0
    const mix=screen.identity!==root.name||this.time-screen.last>.3||target===1?1:
      1-Math.exp(-(target>prev?36:15)*elapsed)
    screen.identity=root.name
    screen.cover.value=prev+mix*(target-prev)
    if(screen.cover.value<.012){
      screen.cover.value=0
      if(this.time-screen.last>4)this.release(root,screen)
      return
    }
    this.mask(root,screen)
  }
  /** Distance transition uses the same pixel mask for a body, its glass
   * and its occupants. No ghost limbs or blending through the chassis. */
  horizon(root:Object3D,distance:number,range:number){
    if(!root.visible||distance<=range-32)return
    let screen=this.screens.get(root)
    if(!screen)this.screens.set(root,screen=new Screen())
    this.active.add(root)
    screen.cover.value=smooth((distance-(range-32))/28)
    this.mask(root,screen)
  }
  private mask(root:Object3D,screen:Screen){
    screen.last=this.time
    if(screen.cover.value>.995){
      root.visible=false
      this.hidden.push(root)
      return
    }
    root.traverseVisible(o=>{
      if(!(o instanceof Mesh))return
      this.restore.set(o,o.material)
      o.material=Array.isArray(o.material)?o.material.map(screen.variant):screen.variant(o.material)
    })
  }
  end(){
    for(const [mesh,original] of this.restore)mesh.material=original
    this.restore.clear()
    for(const root of this.hidden)root.visible=true
    this.hidden.length=0
    for(const [root,screen] of this.screens){
      if(!this.active.has(root))this.release(root,screen)
    }
    this.active.clear()
  }
  private release(root:Object3D,screen:Screen){
    screen.dispose();this.screens.delete(root)
  }
  dispose(){
    this.end()
    for(const screen of this.screens.values())screen.dispose()
    this.screens.clear()
  }
}
