// SPDX-License-Identifier: MIT
import {enamel,grain,printRow} from './lettering.mjs'
export const gateX=-601.55, gateZ=355.35, halfGap=2.60
const width=halfGap-.012, swing=1.555
const pose=(side,a)=>({
  x:gateX-side*(halfGap-Math.cos(a)*width/2),z:gateZ+Math.sin(a)*width/2,
  yaw:-side*a
})
export function clearance(side,a,x,z){
  const px=side*(x-gateX)+halfGap, pz=z-gateZ
  const along=Math.min(width,Math.max(0,px*Math.cos(a)+pz*Math.sin(a)))
  return Math.hypot(px-along*Math.cos(a),pz-along*Math.sin(a))
}
export function motion(open=false){
  let fraction=open?1:0,goal=fraction,waiting=false
  const angle=t=>swing*t*t*(3-2*t)
  return {
    toggle(){goal=1-goal;waiting=false},
    state(){return {fraction,angle:angle(fraction),goal,waiting}},
    step(dt,people){
      if(fraction===goal)return false
      const next=fraction+Math.sign(goal-fraction)*Math.min(Math.abs(goal-fraction),dt/1.85)
      // Check the next leaf footprint before moving its physical skin.
      // A person walking out of the sweep must always be able to move away.
      waiting=people.some(([x,z,r])=>[1,-1].some(s=>{
        const d=clearance(s,angle(next),x,z)
        return d<r+.10&&d<clearance(s,angle(fraction),x,z)
      }))
      if(waiting)return false
      fraction=next
      return true
    }
  }
}
function bars({T,root,box,rod,mesh,sign},side){
  const dark=new T.MeshStandardMaterial({color:0x303636,metalness:.48,roughness:.44})
  const brass=0x96815d, edge=0x555e5d
  const h=t=>2.39+.78*(1-(1-t)**2)
  for(let i=0;i<=18;i++){
    const t=i/18, x=side*(.038+t*(width-.076)),top=h(t)
    const frame=i===0||i===18||i===6
    box(x,(.102+top)/2,0,frame?.068:.027,top-.102,frame?.078:.028,dark)
    for(const y of [.32,1.08,1.86]){
      if(!frame&&i%2===0)box(x,y,0,.049,.054,.05,edge)
    }
    if(i>0){
      const u=(i-1)/18,xa=side*(.038+u*(width-.076))
      for(const d of [0,.16])rod([xa,h(u)-d,0],[x,top-d,0],d?.018:.036,dark,10)
      if(i%2===0){
        const hoop=new T.Mesh(new T.TorusGeometry(.060,.009,6,16),dark)
        root.add(hoop)
        hoop.position.set(x,(top+h(u))/2-.08,0)
        hoop.scale.y=.92
        hoop.position.x-=side*.068
        hoop.rotation.z=side*Math.atan((top-h(u))/.14)
        box(x-side*.069,top-.078-(top-h(u))/2,0,.034,.034,.034,brass).rotation.z=.785
      }
    }
  }
  for(const y of [.105,.265,1.14,1.79])box(side*width/2,y,0,width,y===.105?.086:.044,.06,dark)
  for(const tip of [1,-1]){
    rod([side*2.425,.94,tip*.083],[side*2.425,1.31,tip*.083],.018,edge)
    for(const y of [.94,1.31])rod([side*2.425,y,0],[side*2.425,y,tip*.089],.016,edge)
  }
  box(side*2.52,1.095,0,.14,.184,.104,dark)
  for(const y of [.29,1.23,2.18]){
    rod([0,y-.115,0],[0,y+.115,0],.056,edge,12)
    rod([0,y+.095,0],[0,y+.13,0],.06,brass,12)
  }
  // The signs are mounted to the leaves and follow the two real hinge axes.
  const x=side*(side>0?.78:1.66),w=side>0?.82:1.03
  box(x,1.31,-.055,w,.86,.038,0x50666e)
  box(x,1.31,-.077,w-.026,.83,.012,0xededdb)
  box(x,1.31,-.086,w-.052,.804,.012,0x1459a2)
  const face=sign('dorm-sign-'+side,Math.round((w-.05)*1280),1024,(g,W,H)=>{
    enamel(g,W,H)
    const content=side>0?['本区学生','请刷门禁进入','非本区学生车辆','禁止入内停车']:['宿舍门口','禁止停车']
    if(side>0)g.fillRect(W*.092,H*.5,W*.816,5)
    content.forEach((s,k)=>{
      const cy=side>0?[.168,.373,.635,.837][k]:[.34,.66][k]
      printRow(g,s,W*.5,H*cy,W*.89,H*(side>0?.15:.259),{weight:700,spacing:.06})
    })
    grain(g,W,H,15)
  },false,.2)
  mesh(new T.PlaneGeometry(w-.051,.804),face,x,1.31,-.094,Math.PI)
  for(const i of [-1,1])for(const j of [-1,1])
    rod([x+i*(w*.5-.05),1.31+j*.373,-.093],[x+i*(w*.5-.05),1.31+j*.373,-.102],.012,edge,10)
}
export function gate(make,block,ground,group,actor){
  const y=ground(gateX,gateZ)-.007
  // Old save files can put the player in what used to be a clear opening.
  // Fit the leaves to that arrival, never relocate the player.
  function arrival({p:[x,h,z],riding},angle){
    if(Math.abs(h-y)>=2.5||Math.hypot(x-gateX,z-gateZ)>5)return
    const margin=a=>Math.min(clearance(1,a,x,z),clearance(-1,a,x,z))
    if(margin(angle)>=(riding?1.25:.45))return
    return margin(swing)>margin(0)
  }
  let flow=motion(arrival(actor,0))
  const halves=[1,-1].map(side=>{
    const kit=make()
    bars(kit,side)
    const node=kit.finish(),start=pose(side,flow.state().angle)
    node.rotation.y=start.yaw
    node.position.set(gateX-side*halfGap,y,gateZ)
    node.name=side>0?'小五山宿舍 · 西扇':'小五山宿舍 · 东扇'
    group.add(node)
    const skins=block(start.x,y+1.406,start.z,width,2.71,.116,start.yaw)
    return a=>{
      const p=pose(side,a)
      node.rotation.y=p.yaw
      for(const skin of skins){
        skin.setTranslation({x:p.x,y:y+1.406,z:p.z})
        skin.setRotation({x:0,y:Math.sin(p.yaw/2),z:0,w:Math.cos(p.yaw/2)})
      }
    }
  })
  return {
    state:()=>flow.state(),toggle:()=>flow.toggle(),
    restored(actor){
      const open=arrival(actor,flow.state().angle)
      if(open===undefined)return false
      flow=motion(open)
      for(const apply of halves)apply(flow.state().angle)
      return true
    },
    near:([x,h,z])=>Math.abs(h-y)<2.5&&Math.hypot(x-gateX,z-gateZ)<6.5,
    step(dt,actor,riding){
      const people=Math.abs(actor[1]-y)<2.5?[[actor[0],actor[2],riding?1.13:.37]]:[]
      if(!flow.step(dt,people))return false
      for(const apply of halves)apply(flow.state().angle)
      return true
    }
  }
}
