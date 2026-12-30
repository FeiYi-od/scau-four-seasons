// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../content/schema'
import {beds,blossom,bloomRadius,grove,leader,radius,target,trafficLight,type Party} from './party'
import {DiscArt} from './discArt'
import {festivalKind} from './festival'
import {FestivalScene} from './festivalScene'
import {courseOf,gateHalf} from './courses'
import {shades} from './partyArt'

const sun='#ffda79'
const paint=(color:string,opacity=1)=>new T.MeshBasicMaterial({color,transparent:opacity<1,opacity,
  depthWrite:opacity===1,side:T.DoubleSide,toneMapped:false})
function ring(group:T.Group,p:Vec,r:number,color:string,grade=0){
  // Match the grade of the four landings instead of floating a horizontal
  // halo over the low side of the lawn. The boundary stays circular in XZ.
  const slope=(mesh:T.Mesh)=>{
    mesh.updateMatrix()
    mesh.matrixAutoUpdate=false
    mesh.matrix.premultiply(new T.Matrix4().set(1,0,0,0,grade,1,0,-p[0]*grade,0,0,1,0,0,0,0,1))
  }
  const disc=new T.Mesh(new T.RingGeometry(r-Math.min(.15,r*.075),r,80),paint(color,.93))
  disc.rotation.x=-Math.PI/2
  disc.position.set(p[0],p[1]+.085,p[2])
  if(grade)slope(disc)
  group.add(disc)
  // A thin vertical band keeps the edge readable on the sloping boardwalk.
  const wall=new T.Mesh(new T.CylinderGeometry(r,r,Math.min(.29,r*.18),80,1,true),paint(color,.26))
  wall.position.set(p[0],p[1]+.076,p[2])
  if(grade)slope(wall)
  group.add(wall)
}
export function signalLight(group:T.Group,x:number,y:number,z:number,yaw:number){
  const back=new T.Mesh(new T.CircleGeometry(.695,24),paint('#16252b'))
  back.rotation.y=yaw;back.position.set(x,y,z)
  const light=new T.Mesh(new T.CircleGeometry(.534,24),paint('#72efb0'))
  light.rotation.y=yaw;light.position.copy(back.position)
  light.translateZ(.052)
  group.add(back,light)
  return light
}
export function gate(group:T.Group,x:number,z:number){
  const checks=new T.InstancedMesh(new T.BoxGeometry(.31,.024,.32),paint('#fff9d9'),100)
  for(let i=0;i<100;i++){
    checks.setMatrixAt(i,new T.Matrix4().makeTranslation(x+((i%2)-.5)*.31,.455,z+(Math.floor(i/2)-24.5)*.32))
    checks.setColorAt(i,new T.Color((Math.floor(i/2)+i)%2?'#193442':'#fff5d3'))
  }
  group.add(checks)
  for(const side of [-1,1]){
    const staff=new T.Mesh(new T.CylinderGeometry(.038,.055,3.4,8),paint('#fffbe7'))
    staff.position.set(x,2.075,z+8*side)
    group.add(staff)
    const cloth=new T.Mesh(new T.PlaneGeometry(1.52,.94),paint(sun))
    cloth.position.set(x,2.62,z+8.77*side);cloth.rotation.y=Math.PI/2
    group.add(cloth)
  }
}
function fruit(){
  const prop=new T.Group()
  const skin=new T.Mesh(new T.IcosahedronGeometry(.167,2),new T.MeshStandardMaterial({color:'#ba2a28',flatShading:true}))
  skin.scale.y=1.07
  prop.add(skin)
  // One batch of raised facets. The stems and alternating facets keep the
  // silhouette and the colour readable at a few dozen pixels on a phone.
  const n=165,scales=new T.InstancedMesh(new T.IcosahedronGeometry(.029),new T.MeshStandardMaterial({
    roughness:.78,flatShading:true,emissive:'#530905',emissiveIntensity:.5
  }),n)
  const m=new T.Matrix4()
  for(let i=0;i<n;i++){
    const a=2.399963*i,y=1-(2*i+1)/n,r=.167*Math.sqrt(1-y*y)
    scales.setMatrixAt(i,m.makeTranslation(Math.cos(a)*r,y*.181,Math.sin(a)*r))
    scales.setColorAt(i,new T.Color().setHSL(.004+.041*(i%7)/7,.88,.46+.085*y+.085*(i%5)/5))
  }
  prop.add(scales)
  const stem=new T.Mesh(new T.CylinderGeometry(.009,.013,.153,6),paint('#885734'))
  stem.position.set(.023,.216,0);stem.rotation.z=-.34;prop.add(stem)
  const leaf=new T.Mesh(new T.OctahedronGeometry(.1),new T.MeshStandardMaterial({color:'#72b74e',flatShading:true}))
  leaf.scale.set(1.35,.41,.67)
  leaf.position.set(.16,.29,0);leaf.rotation.z=.18;leaf.rotation.x=.47
  prop.add(leaf)
  return prop
}

function footprints(){
  const pair=new T.Group()
  const sole=new T.Shape()
  sole.moveTo(-.05,-.1);sole.bezierCurveTo(-.14,.04,-.10,.24,.02,.21)
  sole.bezierCurveTo(.1,.2,.12,.03,.058,-.1);sole.closePath()
  const heel=new T.Shape()
  heel.moveTo(-.052,-.128);heel.lineTo(.057,-.128)
  heel.bezierCurveTo(.09,-.26,-.09,-.26,-.052,-.128)
  for(const side of [-1,1]){
    const shoe=new T.Mesh(new T.ShapeGeometry([sole,heel]),paint('#fff5ba'))
    shoe.position.set(0,0,.14*side);shoe.scale.x=side
    shoe.rotation.set(-Math.PI*.5,0,-Math.PI*.5+side*.15);pair.add(shoe)
  }
  pair.scale.setScalar(1.55)
  return pair
}

/** Only participants mount geometry. Disposing a round never touches the
 * campus materials, the physics world, fellow players or the global HUD. */
export class TrailArt{
  private root=new T.Group()
  private key=''
  private disc?:DiscArt
  private festival?:FestivalScene
  private flags:T.Group[]=[]
  private berry?:T.Group
  private shoes?:T.Group
  private lights:T.Mesh<T.CircleGeometry,T.MeshBasicMaterial>[]=[]
  private stripe?:T.Mesh<T.BoxGeometry,T.MeshBasicMaterial>
  constructor(private scene:T.Scene){}
  render(s:Party,seat:number,carrier:Vec|undefined,now:number,me:Vec,tick=s.at,palm?:T.Vector3,other?:Vec,grip?:(id:string,out:T.Vector3)=>boolean){
    const key=[s.key,s.kind,s.kind==='bloom'||s.kind==='cook'?s.stage+':'+!!s.called:'',s.course,seat].join('.')
    if(this.key!==key){
      this.clear();this.key=key
      if(festivalKind(s.kind))this.festival=new FestivalScene(this.root,s,ring)
      else if(s.kind==='disc')this.disc=new DiscArt(this.root)
      else if(s.kind==='bloom'){
        if(leader(s)!==seat)beds[s.stage].forEach((p,i)=>{
          if(!s.called||i===target(s))ring(this.root,p,bloomRadius,shades[blossom(s,i)],[.217,.298,.142,.095][s.stage])
        })
      }else if(s.kind==='fruit'){
        ring(this.root,grove,radius,sun)
        this.berry=fruit()
        this.root.add(this.berry)
      }else{
        const c=courseOf(s),[x,y,z]=c.point,finishX=x+c.length
        const end=new T.Group()
        gate(end,0,0)
        end.position.set(finishX,y-.395,z)
        end.scale.z=c.half/8
        this.root.add(end)
        for(const mark of c.gates){
          const g=new T.Group()
          for(const side of [-1,1]){
            const post=new T.Mesh(new T.CylinderGeometry(.048,.057,2.48,10),paint('#fbf4cd'))
            post.position.set(0,1.24,gateHalf*side)
            const banner=new T.Mesh(new T.BoxGeometry(.055,.81,.78),paint(sun))
            banner.position.set(0,2.05,(gateHalf+.38)*side)
            g.add(post,banner)
          }
          const tape=new T.Mesh(new T.BoxGeometry(.27,.047,gateHalf*2),paint(sun))
          tape.position.y=.064;g.add(tape)
          g.position.set(x+mark.x,y,z+mark.z);this.root.add(g);this.flags.push(g)
        }
        this.stripe=new T.Mesh(new T.BoxGeometry(.21,.026,2*c.half),paint('#72efb0'))
        this.stripe.position.set(x,y+.058,z)
        this.shoes=footprints()
        this.root.add(this.stripe,this.shoes)
        for(const side of [-1,1]){
          this.lights.push(signalLight(this.root,finishX-.095,y+3.385,z+c.half*side,-Math.PI/2))
        }
      }
      this.scene.add(this.root)
    }
    this.root.visible=true
    this.festival?.draw(s,seat,now,tick,grip)
    if(this.disc&&carrier)this.disc.draw(s,seat,carrier,me,tick,palm,other)
    if(this.berry){
      this.berry.visible=!!carrier
      if(carrier){
        this.berry.position.set(carrier[0],carrier[1]+2.17+.048*Math.sin(now*.005),carrier[2])
        this.berry.rotation.y=now*.0017
      }
    }
    if(this.stripe){
      const back=s.back?.[seat]
      const light=trafficLight(s)
      const c=courseOf(s),[x,y,z]=c.point
      this.stripe.position.x=x+(back??0)/10
      for(const [i,g] of this.flags.entries())g.visible=i>=(s.passed?.[seat]??0)
      const ink=light==='stop'?'#ff5a45':light==='slow'?sun:'#57ecaa'
      this.stripe.material.color.set(back!=null?'#ff7154':ink)
      this.shoes!.visible=back!=null
      this.shoes!.position.set(this.stripe.position.x-.32,y+.091,Math.min(z+c.half-.5,Math.max(z-c.half+.5,me[2])))
      for(const lamp of this.lights)lamp.material.color.set(ink)
    }
  }
  hide(){this.root.visible=false}
  clear(){
    if(!this.key)return
    this.key='';this.root.removeFromParent()
    this.root.traverse(el=>{
      if(el instanceof T.InstancedMesh)el.dispose()
      if(el instanceof T.Mesh){el.geometry.dispose();el.material.dispose()}
    })
    this.root.clear();this.festival=undefined;this.flags=[];this.disc=undefined;this.berry=this.stripe=this.shoes=undefined;this.lights=[]
  }
}
