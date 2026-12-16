// SPDX-License-Identifier: MIT
// The standalone edition keeps the playable area in the room's own coordinates.
import * as T from 'three'
const {clamp}=T.MathUtils
const {sin,PI,abs}=Math
const turn=PI/2
const shot={name:'篮球',label:'定点投篮',keys:'J',buttons:['蓄力投篮'],
  help:'按住 J 蓄力，在绿色区间松开投篮。每球变换站位和距离，投满 10 球结算。',make:shoot}
const exchanges={
  volleyball:['排球','接发球',3.5,6.25,1.02,2.94,.106,0xffd256],
  badminton:['羽毛球','接高远球',2.27,4.85,.77,2.51,.043,0xfffce4],
  tennis:['网球','底线回球',3.68,10.05,1.23,1.84,.055,0xc9f552],
  'table-tennis':['乒乓球','正反手接球',.66,1.61,.39,1.25,.031,0xff8730]
}
export const drills={basketball:shot}
for(const [id,[name,label]] of Object.entries(exchanges)){
  drills[id]={name,label,keys:'ADJ',buttons:['向左','向右','回球'],
    help:'用 A、D 移向蓝色落点，光标进入绿色区域时按 J 回球。共 12 球，连续成功可加分。',make:receive}
}

function court(g){
  const horizontal=g.room==='main'||g.room==='bird'
  const x=({table:-3.42,net:-10.86,upper:10.86})[g.room]||0
  const z=({hoops:16.9,bird:4.055})[g.room]||0
  const point=(u,h,v)=>horizontal?[x-v,h,z+u]:[x+u,h,z+v]
  const group=new T.Group()
  group.position.set(x,0,z)
  group.rotation.y=horizontal?-turn:0
  g.scene.add(group)
  return {
    group,
    pose:(j,u,h,v,dt)=>g.pose(j,...point(u,h,v),horizontal?turn:PI,dt,.046,24),
    follow:(from,to,fov)=>g.camera(point(...from),point(...to),fov)
  }
}
function ball(g,group,r,col){
  const mesh=g.mesh(group,new T.SphereGeometry(r,24,16),col,0,0,0)
  if(g.sport==='basketball'){
    for(const angle of [0,turn]){
      const line=g.mesh(mesh,new T.TorusGeometry(r,.003,6,44),0x482312,0,0,0)
      line.rotation.y=angle
    }
    g.mesh(mesh,new T.TorusGeometry(r,.003,6,44),0x482312,0,0,0).rotation.x=turn
  }
  if(g.sport==='badminton'){
    const cone=g.mesh(mesh,new T.CylinderGeometry(.079,.029,.13,12,1,true),0xfffdf6,0,.084,0)
    cone.material.side=T.DoubleSide
  }
  return mesh
}
// Constant gravity, with velocity chosen to reach the endpoint after duration.
function arc(item,start,end,duration,t,gravity=9.81){
  const fraction=t/duration
  item.position.lerpVectors(start,end,fraction)
  item.position.y+=gravity*t*(duration-t)/2
  item.rotation.x=t*5.7
}

function shoot(g){
  const c=court(g),b=ball(g,c.group,.12,0xf56a27)
  const {state}=g
  const rim=12.425
  const stations=[[0,4.225],[-2,4.8],[2,5.7],[0,6.75],[3,4.64],[-3,5.4],[0,5.7],[2,6.75],[-2,6.75],[0,7.1]]
  let shot=0,u=0,v=0,target=0,charge=0,flight=0,good=false,holding=false,made=0
  const start=new T.Vector3(),end=new T.Vector3()
  const duration=1.08
  function reset(){
    const [x,dist]=stations[shot]
    u=x;v=-(rim-dist);target=.29+Math.hypot(x,dist)*.065
    charge=flight=0;holding=false
    start.set(u,2.04,v-.25)
  }
  function launch(){
    if(!holding||flight)return
    holding=false
    const error=charge-target
    end.set(0,3.05,-rim-error*2.05)
    good=abs(error)<=.052
    flight=.001
  }
  reset()
  return {
    down(k){if(k==='J'&&!flight)holding=true},
    up(k){if(k==='J')launch()},
    release(){if(holding){charge=0;holding=false}},
    step(dt){
      if(holding){
        charge=Math.min(1,charge+dt*.794)
        if(charge===1)launch()
      }
      if(!flight)return
      const last=flight
      flight+=dt
      if(last<duration&&flight>=duration){
        if(good){
          made++
          const pts=target>=.72?3:2
          state.score+=pts
          g.feedback('命中  +'+pts)
        }else g.feedback(charge<target?'力量不足':'力量过大',false)
      }
      if(flight>duration+.54){
        shot++
        if(shot===stations.length)return g.complete('投篮结束',`命中 ${made} / 10　${state.score} 分`)
        reset()
      }
    },
    render(dt){
      const raise=flight?Math.max(0,1-flight*1.8):charge
      const jump=flight?.213*Math.max(0,sin(Math.min(1,flight*2.7)*PI)):0
      c.pose({hipL:[-9,0,11],hipR:[-5,0,-11],knL:[12,0,0],knR:[9,0,0],
        shL:[-67-85*raise,0,-9],shR:[-67-85*raise,0,9],elL:[-47,0,0],elR:[-42,0,0]},
        u,.035+jump,v,dt)
      if(flight)arc(b,start,end,duration,flight)
      else b.position.set(u,1.44+.61*raise,v-.47+.22*raise)
      c.follow([u+1.06,2.56,v+3.81],[u*.49,2.24,(v-rim)/2],48)
      g.hud(state.score+' 分','第 '+(shot+1)+' / 10 球',flight?'看篮筐':holding?'绿色区域松开':'按住 J 蓄力',charge,[target-.052,target+.052])
    }
  }
}

function receive(g){
  const c=court(g),{state,sport}=g
  const [,,span,baseline,reach,peak,radius,color]=exchanges[sport]
  const table=sport==='table-tennis',volley=sport==='volleyball'
  const bat=!volley,scale=table?.56:1
  const b=ball(g,c.group,radius,color)
  const base=table?.785:.05
  const target=g.mesh(c.group,new T.RingGeometry(reach*.55,reach*.69,42),0x15dce6,0,base+.018,baseline)
  target.rotation.x=-turn
  const paddle=new T.Group()
  c.group.add(paddle)
  if(bat){
    g.mesh(paddle,new T.CylinderGeometry(.025,.023,.42*scale,9),0x143942,0,.15*scale,0)
    const head=g.mesh(paddle,new T.TorusGeometry(.175*scale,.016*scale,8,28),0xff743a,0,.48*scale,0)
    head.scale.y=1.27
    const face=g.mesh(paddle,new T.CircleGeometry(.17*scale,24),table?0xc73131:0xc5e9dd,0,.48*scale,0)
    face.scale.y=1.27
    face.material.side=T.DoubleSide
    if(!table){face.material.transparent=true;face.material.opacity=.45}
  }
  const landing=[0,-.62,.48,-.77,.86,.1,-.34,.84,-.94,.2,-.86,.77]
  let index=0,move=0,streak=0,hits=0,t=0,swing=0,hit=false,judged=false
  const start=new T.Vector3(),end=new T.Vector3()
  const height=volley?1.19:table?.982:1.1
  const contact=table?1.21:baseline-.51
  const time=table?1.07:1.51
  function serve(){
    start.set(-span*.34,height,-contact)
    end.set(span*landing[index],height,contact)
    target.position.set(end.x,base+.016,contact)
    t=swing=0;hit=judged=false
  }
  function judge(success){
    hit=success;judged=true
    streak=success?streak+1:0
    if(success){
      hits++
      const pts=10+Math.min(streak-1,5)*2
      state.score+=pts
      g.feedback(streak>1?streak+' 连击  +'+pts:'好球  +10')
      start.copy(b.position)
      end.set(-move*.65,height,-contact)
      t=0
    }else g.feedback(abs(move-end.x)>reach?'移动到蓝圈':'注意时机',false)
  }
  serve()
  return {
    down(k){
      if(k!=='J'||judged||swing>0)return
      swing=.2
      if(abs(t/time-1)<.116&&abs(move-end.x)<=reach)judge(true)
      else if(t/time>.884)judge(false)
    },
    step(dt){
      t+=dt
      swing=Math.max(0,swing-dt)
      move=clamp(move+g.axis()*span*2.14*dt,-span,span)
      if(!judged&&t>time*1.116)judge(false)
      if(judged&&t>(hit?time:time*1.42)){
        index++
        if(index===landing.length)return g.complete('接球结束',`成功 ${hits} / 12　${state.score} 分`)
        serve()
      }
    },
    render(dt){
      const follow=move*(table?.6:.44)
      const swingPhase=sin(swing*PI*5)
      const lift=volley?-61-swingPhase*44:-26
      c.pose({spine:[13,0,0],hipL:[-24,0,15],hipR:[-19,0,-15],knL:[33,0,0],knR:[27,0,0],
        shL:[lift,0,17],shR:[lift-60*swingPhase,0,-21],elR:[-27,0,0],lift:-.065},move,.028,baseline+(table?.32:0),dt)
      paddle.position.set(move+.31,1.03+.19*swingPhase,baseline-(table?.1:.33)-.3*swingPhase)
      paddle.rotation.z=-1.06+1.74*swingPhase
      arc(b,start,end,time,t,8*(peak-height)/(time*time))
      target.visible=!judged
      b.visible=hit||t<time*1.16
      const cameraZ=table?4.17:baseline+(sport==='badminton'?3.35:sport==='tennis'?6.25:4.53)
      c.follow([follow+.46,table?2.51:sport==='tennis'?5.21:3.83,cameraZ],[follow,.94,baseline*.32],table?44:53)
      g.hud(state.score+' 分','第 '+(index+1)+' / 12 球',judged?'准备下一球':'移动到蓝圈 · 绿色区间按 J',judged?0:t/time*.82,[.725,.915])
    }
  }
}
