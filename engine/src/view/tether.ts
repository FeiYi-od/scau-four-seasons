// SPDX-License-Identifier: MIT
import {BufferAttribute,BufferGeometry,Color,DoubleSide,DynamicDrawUsage,Group,Mesh,
  MeshBasicMaterial,MeshStandardMaterial,Vector3,type Object3D,type PerspectiveCamera} from 'three'
import {clamp} from '../kernel/math'
import type {Cable,Wrist} from '../systems/tether'
import {HZ,type TravelState} from '../kernel/protocol'
import {Tailor} from './avatar/geometry'

const segments=24,edges=[-1,-.32,.39,1]
const braid={
  left:[0x472617,0xe37d2d,0xffefc0,0x57302a],
  right:[0x102d38,0x0ba69d,0xc8fff8,0x103849]
}
const up=new Vector3(0,1,0)
function tip(band:number){
  const m=new Tailor()
  const dark=0x1c3038,steel=0xc2d1ce
  m.loft([[-.105,.013,.013],[-.065,.018,.018],[-.051,.031,.031],[-.021,.031,.031],[-.012,.042,.042],
    [-.003,.042,.042],[.018,.018,.018],[.036,.007,.007]],i=>i<2?dark:i<4?band:i===4?dark:steel,12)
  return new Mesh(m.build(),new MeshStandardMaterial({vertexColors:true,metalness:.38,roughness:.38}))
}

/** A shallow camera-facing braid with a physical ferrule. Follows the real
 * sleeve, passes through the same depth and fog as the world and pays out
 * the distance between the hand and the catch. A minimum angular width
 * keeps a thin filament readable beyond the resolving power of the camera. */
export class Filament{
  readonly root=new Group()
  private end:ReturnType<typeof tip>
  private data=new BufferAttribute(new Float32Array((segments+1)*edges.length*3),3).setUsage(DynamicDrawUsage)
  private eye=new Vector3()
  private origin=new Vector3()
  private hit=new Vector3()
  private from=new Vector3()
  private point=new Vector3()
  private side=new Vector3()
  private tangent=new Vector3()
  private motion=new Vector3()
  private last=-1
  private retreat=-1
  private launch=-1
  constructor(private outlet:Object3D,hand:Wrist){
    const pal=braid[hand]
    this.end=tip(pal[1])
    const g=new BufferGeometry(),index:number[]=[],colors:number[]=[]
    const dye=pal.map(n=>new Color(n))
    for(let i=0;i<=segments;i++)for(let j=0;j<edges.length;j++){
      colors.push(...dye[j].toArray())
      if(!i||!j)continue
      const b=i*edges.length+j,a=b-edges.length
      index.push(a-1,a,b,b,b-1,a-1)
    }
    g.setIndex(index);g.setAttribute('position',this.data)
    g.setAttribute('color',new BufferAttribute(new Float32Array(colors),3))
    const line=new Mesh(g,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
    line.name='line-braid';line.frustumCulled=false
    this.root.name='wrist-tether';this.root.visible=false
    this.root.add(line,this.end)
  }
  dispose(){
    this.root.removeFromParent()
    for(const mesh of this.root.children){
      if(mesh instanceof Mesh){
        mesh.geometry.dispose()
        mesh.material.dispose()
      }
    }
    this.root.clear()
  }
  frame(s:TravelState,cam:PerspectiveCamera,height:number,t?:Cable){
    const tick=s.tick
    if(!t&&!this.root.visible)return
    this.outlet.getWorldPosition(this.origin)
    if(t){
      // Let the wrist start to uncoil, then fly the head over the exact
      // simulated interval. Store the current position for an early release.
      const u=clamp((tick-t.start-HZ*.063)/(t.travel-HZ*.063))
      this.retreat=-1;this.launch=t.start
      if(!u){this.root.visible=false;return}
      this.hit.fromArray(t.point)
      this.end.position.lerpVectors(this.origin,this.hit,u)
      this.end.position.y+=Math.sin(u*Math.PI)*.034
    }else{
      if(this.retreat<0){this.retreat=this.last;this.from.copy(this.end.position)}
      const left=1-clamp((tick-this.retreat)/(HZ*.18))
      if(!s.appearance?.reel||tick<this.last||!left||tick<this.launch||this.origin.distanceTo(this.from)>62||
         s.actor.transition||s.actor.seated||s.actor.riding||s.actor.held){
        this.root.visible=false;return
      }
      this.end.position.lerpVectors(this.origin,this.from,left*(2-left))
    }
    this.last=tick
    const target=this.end.position
    this.motion.subVectors(target,this.origin)
    const d=this.motion.length()
    this.root.visible=d>.096
    if(!this.root.visible)return
    const hanging=t&&tick>=t.start+t.travel
    const slack=hanging?Math.max(0,t.length-d-.29):0
    const sag=hanging?Math.min(1.94,.017+.000136*d*d+Math.sqrt(.31*d*slack)):.038
    const px=2*Math.tan(cam.fov*Math.PI/360)/Math.max(1,height)
    for(let i=0;i<=segments;i++){
      const f=i/segments
      this.point.lerpVectors(this.origin,target,f)
      this.point.y-=4*f*(1-f)*sag
      this.tangent.copy(this.motion)
      this.tangent.y-=(4-8*f)*sag
      this.tangent.normalize()
      this.eye.subVectors(cam.position,this.point)
      this.side.crossVectors(this.tangent,this.eye)
      if(this.side.lengthSq()<1e-9)this.side.set(1,0,0).applyQuaternion(cam.quaternion)
      const width=Math.max(.0067,Math.min(.084,px*this.eye.length()*1.45))
      this.side.setLength(width)
      for(let j=0;j<edges.length;j++){
        const a=edges[j],p=this.point,r=this.side
        this.data.setXYZ(i*edges.length+j,p.x+a*r.x,p.y+a*r.y,p.z+a*r.z)
      }
    }
    this.end.quaternion.setFromUnitVectors(up,this.tangent)
    this.data.needsUpdate=true
  }
}
