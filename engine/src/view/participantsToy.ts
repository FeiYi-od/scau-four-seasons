// SPDX-License-Identifier: MIT
import {BufferGeometry,CircleGeometry,Color,CylinderGeometry,ExtrudeGeometry,Group,LatheGeometry,Mesh,Shape,Vector2,Vector3,
  type Material,type Object3D} from 'three'
import {capacity,colourOf,roundSeat} from '../content/loads'
import type {Entity} from '../content/schema'
import {clamp,euler,yawQ} from '../kernel/math'
import {composeQ} from '../systems/handPose'
import {ease} from '../systems/returnBallPath'
import {carryPose} from '../systems/toolPose'
import {palmSockets,type PalmTool} from '../systems/palmSockets'
import {supplyOffset} from '../systems/cartridge'
import {bindTool} from './art/loaded'
import {parts} from './art/moulding'
import {tooling} from './art/sport'
import {prop} from './props'
import type {Participant} from './participants'

type Toy=NonNullable<Participant['toy']>
export const finish=(id:Toy,team?:Participant['team'])=>id==='kit.wave'&&team==='amber'?'kit.wave.amber':id
type Finish=ReturnType<typeof finish>
function pattern(id:Toy,source?:Entity){
  if(source?.body?.shape!=='box'||!source.view||!source.grip?.feed)throw Error('Missing activity equipment '+id)
  return {source,sockets:palmSockets('blaster',source.body.size,source.grip.sockets),feed:source.grip.feed}
}

// Swap only vertex colours on a rack prototype. A second team finish uses
// the same index, position, normal, material and program. The base Whirl
// belongs to this rack and can take its primer before it has any clones.
function dye<T extends Group|Mesh>(model:T,palette:[Color,Color][],copy=true){
  model.traverse(o=>{
    if(!(o instanceof Mesh))return
    const g:BufferGeometry=o.geometry,c=g.attributes.color
    if(!c)return
    let tint:typeof c|undefined
    for(let i=0;i<c.count;i++){
      const r=c.getX(i)
      for(const [from,to] of palette){
        if(Math.abs(r-from.r)>.00001||Math.abs(c.getY(i)-from.g)>.00001||Math.abs(c.getZ(i)-from.b)>.00001)continue
        tint??=copy?c.clone():c
        tint.setXYZ(i,to.r,to.g,to.b)
        break
      }
    }
    if(tint&&copy){
      const next=new BufferGeometry()
      Object.assign(next.attributes,g.attributes)
      next.setIndex(g.index);next.setAttribute('color',tint)
      o.geometry=next
    }
  })
  return model
}
function sunCase(blue:Group|Mesh,from:Entity,to:Entity){
  return dye(blue,[
    [new Color(from.view!.color),new Color(to.view!.color)],
    [new Color(0xdfef54),new Color(0x7cece4)],[new Color(0x2d5880),new Color(0x96452b)]
  ])
}

// A dark frame separates the side panels from the bib. Ivory ribs on
// the drum and collar read end-on. Keep the original orange safety tip.
const cool=new Color(0x77deff)
function matchShell(model:Group|Mesh,source:Entity){
  dye(model,[
    [new Color(source.view!.color),cool],
    [new Color(0x405362),new Color(0x182f48)],
    [new Color(0x647d8f),new Color(0xfff6dd)]
  ],false)
}
function amberCase(blue:Group|Mesh){
  return dye(blue,[[cool,new Color(0xffdf3c)]])
}

// Single satin batch in the same local millimetres as Whirl and Alto.
// Keep the open stock, finger guard and drum in silhouette. Surface inlays
// need only one quad per side, not separate materials or a printed texture.
function distant(id:Toy,source:Entity){
  const wide=id==='kit.wave',m=parts(),paint=new Color(source.view!.color).getHex()
  const {legend}=tooling(m)
  const ink=0x405362,dark=0x202d3a,edge=0x647d8f,tip=0xff6318,lime=0xdfef54,ice=0xe5eeeb
  function slab(half:number,c:number,outline:[number,number][]){
    const shape=new Shape(outline.map(([z,y])=>new Vector2(-z,y)))
    const g=new ExtrudeGeometry(shape,{depth:2*half,bevelEnabled:false})
    m.put(g.rotateY(Math.PI/2).translate(-half,0,0),c)
  }
  function stripe(x:number,c:number,z:number,y:number,w:number,h:number,lean=0){
    for(const s of [-1,1]){
      const u=s*x
      m.patch([[u,y,z],[u,y,z+w],[u,y+h,z+w+lean],[u,y+h,z+lean]],[s,0,0],c)
    }
  }
  function wheel(x:number,r:number,w:number,c:number){
    m.put(new CylinderGeometry(r,r,w,16).rotateZ(-Math.PI/2).translate(x,26,-3),c)
  }
  const z=wide?-344:-207,y=wide?35:23,r=wide?29.5:33.3
  const rim=[[r-9,26],[r-9,2],[r-6,0],[r-2,1],[r,4],[r,18],[r-2,21],[r,24],[r,32],[r-4,34]]
  m.put(new LatheGeometry(rim.map(([x,y])=>new Vector2(x,y)),12).rotateX(Math.PI/2).translate(0,y,z),tip)
  m.put(new CircleGeometry(r-8,12).rotateY(Math.PI).translate(0,y,z+25),dark)
  const button=wide?90:18
  slab(9,tip,[[button-4,-4],[button+13,-4],[button+14,-27],[button,-44],[button-9,-44],[button+4,-28]])
  if(wide){
    m.put(new CylinderGeometry(26,26,40,12).rotateX(Math.PI/2).translate(0,y,-291),ink)
    slab(34,ink,[[-274,6],[-274,79],[-256,93],[-224,116],[137,116],[187,81],[187,18],[157,-9],
      [81,-7],[74,51],[46,74],[-53,74],[-85,43],[-85,-6],[-256,-6]])
    slab(39,paint,[[-271,22],[-271,78],[-153,86],[-128,102],[-96,102],[-82,71],[-96,22]])
    stripe(40,ink,-257,48,105,30,12)
    for(let i=0;i<6;i++)stripe(41,dark,-253+i*16,52,10,23,11)
    stripe(40,ice,-246,33,90,5,4)
    slab(31,edge,[[-244,14],[-104,12],[-85,-5],[-85,-44],[-126,-44],[-141,-30],[-243,-37]])
    for(let i=0;i<10;i++)stripe(33,ink,-229+i*10,-24,6,32,-6)
    stripe(34,0xff9737,-241,10,133,5)
    slab(38,paint,[[-110,74],[-110,110],[136,110],[177,78],[177,35],[95,29],[48,74]])
    stripe(39,dark,-87,75,166,21,9)
    stripe(40,ice,-47,101,95,4)
    legend('WHIRL',40,79,0,12,ice)
    stripe(41,dark,91,45,82,34,7)
    legend('SPORT',42,60,133,11,ice)
    stripe(42,lime,111,72,49,5)
    stripe(35,edge,89,8,70,12,7)
    m.box([0,109,-171],[32,15,109],0,dark)
    m.box([0,120,-84],[35,5,136],0,edge)
    m.box([0,118,65],[29,5,83],0,dark)
    m.box([0,128,-243],[32,16,20],0,dark)
    m.box([0,126,123],[36,20,19],0,dark)
    wheel(0,77.6,41,ink);wheel(-39,23,45,dark);wheel(-68,33,15,edge);wheel(-75,24,2,dark)
    for(let i=0;i<capacity(source);i++){
      const [,y,z]=roundSeat(source,i)
      for(const sign of [-1,1])m.put(new CircleGeometry(14,8).rotateY(sign*Math.PI/2)
        .translate(sign*22,y*1000,z*1000),new Color(colourOf(source,i)).getHex())
    }
    m.box([31,45,-3],[14,41,145],0,paint)
    for(let i=-3;i<=3;i++){
      const u=i*16
      m.patch([[39,35,u-9],[39,35,u-1],[39,58,u+9],[39,58,u+1]],[1,0,0],dark)
    }
    slab(26,ink,[[170,38],[170,85],[303,91],[337,70],[327,47],[268,44],[254,37]])
    stripe(28,dark,222,48,98,28,4);stripe(29,paint,232,55,71,13,9)
    slab(19,ink,[[157,28],[242,-25],[313,-25],[313,-45],[240,-45],[164,1]])
    slab(26,dark,[[312,84],[341,70],[342,-43],[327,-56],[303,-56],[300,-42]])
    stripe(27,paint,305,-42,9,89,8)
    slab(21,ink,[[103,2],[160,2],[169,-114],[179,-129],[173,-136],[124,-136],[122,-102],[114,-36]])
    stripe(22,paint,128,-125,42,7)
    slab(12,dark,[[62,-6],[79,-6],[84,-46],[124,-46],[124,-57],[82,-57],[70,-44]])
  }else{
    slab(31,ink,[[-177,4],[-177,60],[-160,75],[107,77],[130,65],[134,12],[94,-7],
      [69,-17],[32,-11],[-48,-7],[-63,-14],[-161,-14]])
    slab(34,paint,[[-171,24],[-171,55],[-156,66],[-98,70],[113,70],[129,59],[129,24]])
    stripe(35,dark,32,28,85,37,10)
    for(let i=0;i<8;i++)stripe(36,i?edge:lime,37+i*9,28,5,36,11)
    stripe(35,ink,-150,34,63,27,9);stripe(35,lime,-163,28,83,5,4)
    stripe(32,0x2d5880,-167,-7,109,22,7)
    legend('ALTO',35,42,-37,14,ice)
    legend('06',35,42,3,10,lime)
    m.box([0,-16,-107],[46,9,111],0,dark)
    m.box([0,77,-60],[24,6,84],0,edge)
    m.box([0,45,132],[40,31,7],0,dark)
    m.box([0,82,93],[35,22,19],0,dark)
    m.box([0,82,-138],[11,14,14],0,dark)
    slab(14,ink,[[-59,-5],[-31,-5],[-30,-33],[-20,-46],[26,-46],[44,-28],[50,-48],[37,-57],[-25,-57],[-42,-40]])
    slab(20,ink,[[30,2],[86,2],[91,-22],[96,-103],[104,-110],[104,-119],[49,-119],[45,-110],[52,-103],[40,-30]])
    stripe(23,tip,51,-117,50,5)
  }
  for(let i=0;i<6;i++)stripe(22,edge,(wide?125:57)+i*2,-31-i*13,15,3,1)
  const mesh=m.build().children[0] as Mesh
  mesh.removeFromParent()
  if(wide)matchShell(mesh,source)
  mesh.geometry.scale(.001,.001,.001)
  mesh.castShadow=false
  return mesh
}

/** Equipment is scoped to the loaded world. Empty worlds can create actors
 * without shipping a campus pack, and an edited grip belongs to this rack. */
export class ToyRack{
  private patterns=new Map<Toy,ReturnType<typeof pattern>>()
  constructor(private defs:ReadonlyMap<string,Entity>=new Map()){}
  pattern(id:Toy){
    let p=this.patterns.get(id)
    if(!p){p=pattern(id,this.defs.get(id));this.patterns.set(id,p)}
    return p
  }
  private detail=new Map<Finish,Group|Mesh>()
  private profile=new Map<Finish,Group|Mesh>()
  get(id:Finish,near:boolean):Group|Mesh{
    const shelf=near?this.detail:this.profile
    let model=shelf.get(id)
    if(!model){
      if(id==='kit.wave.amber')model=amberCase(this.get('kit.wave',near))
      else if(id==='kit.sun'&&this.defs.has('kit.toy'))
        model=sunCase(this.get('kit.toy',near),this.pattern('kit.toy').source,this.pattern(id).source)
      else if(!near)model=distant(id,this.pattern(id).source)
      else{
        const {source}=this.pattern(id)
        model=prop(source)
        if(id==='kit.wave')matchShell(model,source)
        bindTool(source,model) // fit the carousel's batch of soft rounds once
        // The torso and arms already cast. Only the outer case needs a
        // silhouette in the shadow pass, not the tiny mechanism inside.
        model.traverse(o=>{o.castShadow=o.parent===model&&o.name==='Portable.satin'})
      }
      shelf.set(id,model)
    }
    // Only transforms vary per hand. No per-actor edits to a shared draw range.
    return model.clone()
  }
  dispose(){
    const buffers=new Set<BufferGeometry>(),finishes=new Set<Material>()
    for(const model of [...this.detail.values(),...this.profile.values()])model.traverse(o=>{
      if(o instanceof Mesh){buffers.add(o.geometry);finishes.add(o.material)}
    })
    buffers.forEach(g=>g.dispose());finishes.forEach(m=>m.dispose())
    this.profile.clear();this.detail.clear();this.patterns.clear()
  }
}

export function heldToy(rack:ToyRack,parent:Group){
  let style:Finish|undefined,close=false,detail:Group|Mesh|undefined,profile:Group|Mesh|undefined
  // Keep one hand anchor across both levels. The representation can change
  // on a firing frame without changing the grip, recoil or aim transform.
  const item=new Group(),metres=new Group()
  metres.add(item)
  let button:Object3D|undefined,slide:Object3D|undefined,rotor:Object3D|undefined,insert:Object3D|undefined
  let rest=0,home=0
  const pivot=new Vector3()
  return (row:Participant,near:boolean,lift:number,bob:number,drive:number,swing:number):PalmTool|undefined=>{
    const id=row.toy,next=id&&finish(id,row.team)
    if(style!==next||close!==near){
      // The hands own their two representations. Put the mechanism
      // back in its bind position before parking a mid-action detail.
      if(style!==next)detail=profile=undefined
      else if(close){
        if(button)button.position.z=rest
        if(slide)slide.position.z=home
        if(insert)insert.position.copy(pivot)
      }
      item.clear()
      style=next;close=near
      if(style){
        item.add(near?detail??=rack.get(style,true):profile??=rack.get(style,false))
        item.name='participant:'+id
        if(!metres.parent)parent.add(metres)
        button=item.getObjectByName('ToyButton')
        rest=button?.position.z??0
        slide=item.getObjectByName('SoftSlide')
        home=slide?.position.z??0
        insert=item.getObjectByName('Insert')
        if(insert)pivot.copy(insert.position)
        rotor=item.getObjectByName('Carousel')
      }else{
        metres.removeFromParent()
        button=slide=insert=rotor=undefined
      }
    }
    if(!id)return
    const {source,sockets,feed}=rack.pattern(id)
    const phase=Math.max(0,row.fire??10),progress=clamp(row.reload??0)
    const tool:PalmTool={kind:'blaster',phase,...sockets,
      ...carryPose(source,'right',false,row.pitch,phase,lift,0,progress)}
    // Carry below the other players' sightline. The physical sight and
    // recoil path take over completely on aim or firing.
    const down=(1-ease(lift))*(1-ease(progress/.3)+ease((progress-.818)/.182))
    const carry=down*drive,stride=carry*swing
    if(down&&id==='kit.wave'){
      // Across the ribs at rest, with both hands still solved against the
      // two live sockets. Ease fully out before sighting or exchanging.
      tool.q=composeQ(yawQ(.65*down+.16*carry-.033*stride),tool.q)
      if(carry)tool.q=composeQ(tool.q,euler([-.16*carry,0,0]))
      tool.p[0]-=.043*down+.017*stride
      tool.p[1]-=.032*down+.046*carry
      tool.p[2]+=.053*down+.023*carry-.017*stride
    }else if(down){
      const outside=id==='kit.sun'
      tool.p[0]-=(outside?.012:.06)*down
      tool.p[1]-=(outside?.093:.025)*down
      tool.p[2]+=(outside?.174:.123)*down
      tool.p[0]+=.023*carry
      tool.p[1]-=(outside?.037:.064)*carry+.022*stride
      tool.p[2]+=.054*carry-.049*stride
      tool.q=composeQ(tool.q,euler([-(outside?.85:.63)*down-.16*carry+.05*stride,(outside?-.09:.22)*down,.15*down]))
    }
    // A resident ducks behind a low wall less deeply than the player
    // crawling under a beam. The launcher follows that actual eye drop.
    tool.p[1]-=bob*(.27*down+.34*carry)+.35*clamp(row.crouch??0)
    // Match community/game.release. The hand centre follows stature,
    // while the case, sockets and muzzle stay rigid in world metres.
    const {scale}=parent
    metres.scale.set(1/scale.x,1/scale.y,1/scale.z)
    tool.p[1]*=parent.userData.stature?parent.userData.stature/176:scale.y
    item.position.fromArray(tool.p)
    item.quaternion.fromArray(tool.q)
    if(progress>0&&progress<1)tool.reload={side:'right',progress,feed:feed.port,axis:feed.axis}
    if(insert)insert.position.fromArray(supplyOffset(progress,feed.axis)).add(pivot)
    if(button){
      const t=clamp(phase/.19)
      button.position.z=rest+.005*(1-t*t*(3-2*t))
    }
    if(slide)slide.position.z=home+.0126*Math.sin(Math.PI*clamp(phase/.162)**.68)
    if(rotor){
      const t=clamp(phase/.152)
      rotor.rotation.x=(1-t*t*(3-2*t))*Math.PI*2/source.grip!.rounds!
    }
    return tool
  }
}
