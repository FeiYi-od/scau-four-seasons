// SPDX-License-Identifier: MIT
import * as T from 'three'
import {axes,localPoint,worldPoint,type Field} from '../content/pitch'
import type {World} from '../kernel/world'
import {clamp,look,plane,wave} from '../kernel/math'
import {HZ,type TravelState} from '../kernel/protocol'
import type {Participant,ParticipantView} from './participants'
import {footPoint,wallMotion} from '../systems/football/state'
import {teamTalk} from '../systems/football/dialogue'
import {goalFrame,scoreboard} from './groundBoard'
import {strikePose,windUp} from './strikePose'

export function teamRows(w:World,s:TravelState,rows:Participant[],arrivals?:ParticipantView){
  const m=s.football,talk=teamTalk(m,w.football.current,s.tick)
  for(const {field,host} of w.football.fields){
    if(!host||m?.field===field.id&&m.players.length)continue
    const e=host.footballer,a=s.actor,d=plane(a.p,host.p)
    if(d>63){
      arrivals?.approach(host.id,e.appearance,d,63)
      continue
    }
    const talk=m?.field===field.id&&m.phase==='invite'
    const waiting=host.yaw??0,face=look(host.p,a.p),pitch=(s.tick-(m?.since??0))/HZ
    const yaw=waiting+wave(face-waiting)*clamp((6-d)/3.4)
    const voice=talk?pitch:undefined
    rows.push({id:host.id,p:host.p,yaw,pitch:-.022,velocity:[0,0,0],stride:.13,
      team:e.team===0?'jade':'amber',outfit:'court',face:e.face,appearance:e.appearance,
      wave:voice,gesture:'invite',speech:voice,observing:true,headYaw:clamp(wave(face-yaw),-.6,.6),
      sport:{number:e.number,keeper:e.role==='keeper',lunge:0,celebrate:false,low:0}})
  }
  if(!m?.players.length)return
  const current=w.football.current!,field=current.field,yaw=field.yaw??0
  const b=localPoint(field,w.physics.p(field.pitch.ball))
  for(let i=0;i<m.players.length;i++){
    const r=m.players[i],e=(m.drill?current.players.find(p=>p.id===r.id)!:current.players[i]).footballer,keeper=r.role==='keeper'
    const group=m.phase==='huddle'||m.phase==='gather'||m.phase==='lineup'
    const greeting=group&&r.id===talk?.speaker.id?talk.age:undefined
    const watch=group?0:wave(look(r.p,b)-r.yaw)
    const jump=r.blockAt!==undefined?wallMotion(r,s.tick):undefined
    const screen=m.restart==='free-kick'&&m.serve!==r.team&&!keeper&&plane(r.p,m.spot)<10.3
    const brace=jump?.brace??(screen&&(m.set||m.phase==='ready')?1:0)
    const run=m.server===r.id&&m.set?.run
    const kick=run?windUp(run,m.spot,r.p,yaw):r.kick
    const low=keeper&&!group?clamp(1-plane(r.p,b)/18):0
    const dive=r.dive,age=dive?(s.tick-dive.at)/HZ:1
    const lunge=dive?Math.sin(Math.PI*clamp(age/.71))*dive.side*(r.team===1?-1:1):0
    rows.push({id:r.id,p:worldPoint(field,footPoint(r,s.tick)),yaw:r.yaw+yaw,pitch:group?-.018:clamp((b[1]-1.6)/Math.max(1,plane(r.p,b)),-.36,.25),
      wave:greeting,speech:greeting,gesture:'speak',observing:group,
      headYaw:clamp(watch,-.85,.85),velocity:axes(r.v,yaw),stride:r.stride,
      team:r.team===0?'jade':'amber',outfit:'court',face:e.face,appearance:e.appearance,
      sport:{number:e.number,keeper,lunge,brace,celebrate:r.task==='celebrate',low,leg:strikePose(kick,s.tick,yaw+r.yaw)},
      crouch:low*.225+Math.abs(lunge)*.42+(jump?.bend??0)*.18})
  }
}

function net(field:Field,dir:number){
  const {length,goal:[width,h,d]}=field.pitch
  const w=width*.5,back=h-.26,points:number[]=[]
  function line(a:Trio,b:Trio){
    const count=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])/.27)
    for(let k=0;k<count;k++)for(const t of [k/count,(k+1)/count]){
      for(let j=0;j<3;j++)points.push(a[j]+(b[j]-a[j])*t)
    }
  }
  type Trio=[number,number,number]
  const n=Math.ceil(width/.155),vertical=Math.ceil(back/.155),depth=Math.ceil(d/.155)
  for(let i=0;i<=n;i++){
    const x=-w+width*i/n
    line([x,.03,d],[x,back,d]);line([x,back,d],[x,h,0])
  }
  for(let j=1;j<=vertical;j++){
    const y=back*j/vertical
    line([-w,y,d],[w,y,d])
    for(const x of [-w,w])line([x,y,d],[x,h*j/vertical,0])
  }
  for(let i=1;i<=depth;i++){
    const y=h-.26*i/depth,z=d*i/depth
    line([-w,y,z],[w,y,z])
    for(const x of [-w,w])line([x,.03,z],[x,y,z])
  }
  const rest=new Float32Array(points),pos=new T.BufferAttribute(rest.slice(),3).setUsage(T.DynamicDrawUsage)
  const geo=new T.BufferGeometry().setAttribute('position',pos)
  const mat=new T.LineBasicMaterial({color:'#fff9e5',transparent:true,opacity:.39,depthWrite:false})
  const mesh=new T.LineSegments(geo,mat)
  mesh.name=field.id+(dir<0?':north':':south')
  mesh.position.set(0,0,dir*length*.5);mesh.scale.z=dir
  let at=-1e6,x=0,y=0,active=false
  return {mesh,dir,shake(tick:number,px:number,py:number){at=tick;x=px;y=py},update(tick:number,distance:number){
    const age=(tick-at)/HZ-.052
    mesh.visible=distance<124
    mat.opacity=clamp(.52-distance*.006,.105,.44)
    if(age>=0&&age<1.84){
      for(let i=0;i<rest.length;i+=3){
        const a=rest[i],b=rest[i+1],z=rest[i+2]
        const r=Math.hypot(a-x,b-y,z-d),u=Math.max(0,age-r*.043)
        const anchor=clamp(b*2)*clamp(z*1.6)*clamp((w-Math.abs(a))*2.5)
        pos.array[i+2]=z+.55*anchor*Math.exp(-3.15*u-r*.86)*Math.sin(u*17)
      }
      pos.needsUpdate=active=true
    }else if(active){pos.array.set(rest);pos.needsUpdate=true;active=false}
  }}
}

/** One net draw per end. The rule book owns the crossing location and
 * the cloth follows that event, including when a save is replayed. */
export class PitchView{
  private grounds:ReturnType<typeof ground>[]
  private cursor=0
  private epoch=-1
  constructor(private world:World,scene:T.Scene){
    this.grounds=world.football.fields.map(({field})=>ground(field,scene))
  }
  // All pitches use the same panel and contact-shadow programs. The first
  // shot after gathering can expose both, even if neither faced the camera
  // at admission. Compile one real pair without moving the ball or camera.
  prepare(compile:(mesh:T.Object3D)=>void,ball:(id:string)=>T.Object3D|undefined){
    const pitch=this.grounds[0]
    if(!pitch)return
    const panels=ball(pitch.field.pitch.ball)
    if(panels)compile(panels)
    compile(pitch.shadow)
  }
  update(s:TravelState){
    if(!this.grounds.length)return
    const history=this.world.events
    if(this.epoch!==history.epoch){this.cursor=history.seq;this.epoch=history.epoch}
    if(this.cursor!==history.seq){
      const log=history.since(this.cursor,{type:'football.goal'})
      for(const evt of log.events){
        const target=this.grounds.find(x=>x.field.id===evt.subject)
        const v=evt.data!
        target?.nets.find(x=>x.dir===v.side)?.shake(evt.tick,Number(v.x),Number(v.y))
      }
      this.cursor=log.cursor
    }
    for(const {field,nets,root,shadow,board} of this.grounds){
      root.visible=plane(s.actor.p,field.p)<195
      if(!root.visible)continue
      board?.(s)
      const player=localPoint(field,s.actor.p)
      for(const net of nets)net.update(s.tick,Math.hypot(player[0],player[2]-net.mesh.position.z))
      const ball=localPoint(field,this.world.position(field.pitch.ball))
      const height=Math.max(0,ball[1]-.11)
      shadow.visible=Math.abs(ball[0])<field.pitch.width*.5+1&&Math.abs(ball[2])<field.pitch.length*.5+1
      shadow.position.set(ball[0],.017,ball[2]);shadow.scale.setScalar(1+Math.min(2,height)*.76)
      shadow.material.opacity=.58/(1+height*1.45)
    }
  }
}
function ground(field:Field,scene:T.Scene){
  const root=new T.Group(),nets=[net(field,-1),net(field,1)]
  root.position.fromArray(field.p);root.rotation.y=field.yaw??0
  const shade=new T.CircleGeometry(.144,28)
  const shadow=new T.Mesh(shade,new T.MeshBasicMaterial({color:'#092816',depthWrite:false,transparent:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}))
  shadow.rotation.x=-Math.PI/2
  root.add(goalFrame(field),shadow,...nets.map(a=>a.mesh));scene.add(root)
  return {field,nets,root,shadow,board:scoreboard(field,root)}
}
