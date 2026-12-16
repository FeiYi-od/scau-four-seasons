// SPDX-License-Identifier: GPL-3.0-only
// Front crawl, in metres and seconds. The tempo bonus rewards alternating strokes.
import * as T from 'three'
import {tickWater} from './interior.js'

function athlete(scene, color) {
  const body = new T.Group()
  const suit = new T.MeshStandardMaterial({color,roughness:.39})
  const dark = new T.MeshStandardMaterial({color:0x173449,roughness:.46})
  const skin = new T.MeshStandardMaterial({color:0xd58f64,roughness:.56})
  const foam = new T.MeshBasicMaterial({color:0xe0fbff,transparent:true,opacity:.75,depthWrite:false})
  const ball = new T.SphereGeometry(1,14,10)
  function ell(parent, mat,x,y,z,w,h,d) {
    const m=new T.Mesh(ball,mat)
    m.scale.set(w,h,d)
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  function joint(parent,x,y,z) {
    const m=new T.Group()
    m.position.set(x,y,z)
    parent.add(m)
    return m
  }
  scene.add(body)
  const chest=joint(body,0,0,0)
  ell(chest,suit,.11,0,0,.36,.151,.205)
  ell(chest,dark,-.18,0,0,.237,.135,.162)
  ell(chest,skin,.431,.008,0,.128,.11,.105)
  ell(chest,suit,.464,.057,0,.128,.09,.119)
  ell(chest,dark,.476,-.003,0,.093,.039,.119)
  const limbs=[-1,1].map(s=>{
    const arm=joint(chest,.318,0,.2*s)
    ell(arm,skin,.155,0,0,.181,.055,.056)
    const elbow=joint(arm,.308,0,0)
    ell(elbow,skin,.156,0,0,.188,.044,.049)
    ell(elbow,skin,.356,.008,0,.096,.028,.051)
    const thigh=joint(body,-.264,0,.093*s)
    ell(thigh,dark,-.195,0,0,.247,.089,.072)
    const knee=joint(thigh,-.398,0,0)
    ell(knee,skin,-.203,0,0,.23,.062,.057)
    ell(knee,skin,-.438,.024,0,.114,.035,.048)
    return {arm,elbow,thigh,knee}
  })
  const dots=Array.from({length:32},()=>ell(body,foam,0,0,0,.03,.03,.03))
  function pose(angle, seconds, speed) {
    chest.rotation.x=.45*Math.sin(angle)
    limbs.forEach(({arm,elbow,thigh,knee},i)=>{
      const p=angle+Math.PI*i
      arm.rotation.z=-p
      arm.rotation.y=(i?1:-1)*(.1+.24*Math.cos(p))
      elbow.rotation.z=.76*Math.sin(p)-.51
      thigh.rotation.z=.182*Math.sin(p*3)
      knee.rotation.z=-.34*Math.max(0,Math.cos(p*3))
    })
    dots.forEach((dot,i)=>{
      const f=(i*.61+seconds*1.65)%1
      const s=i%2?1:-1
      const size=(1-f)*.038*(.58+speed*.45)
      dot.scale.set(size*1.94,size,size)
      dot.position.set((i%5===0?.49:-1.12)-f*.91,.086+Math.sin(f*Math.PI)*.162,
                        s*(.11+f*.299+.054*Math.sin(i)))
    })
  }
  return {body,pose}
}

export function race({engine,scene,metres,finish,showPause,ui,audio}) {
  const swimmers = [0xfb7b33,0x0671ba,0x62b84c,0x9c67df].map((col,i)=>({
    ...athlete(scene,col),d:0,speed:0,phase:i,track:[1.25,-1.25,3.75,-3.75][i],
    done:null,rate:[0,1.59,1.42,1.73][i],
  }))
  let t=-2.6, lastTurn='', stamp=-1, chain=0, kick=0, ended=false, paused=false
  const self=swimmers[0]
  const el=id=>ui.querySelector('#'+id)
  const fmt=t=>t.toFixed(2)
  const live=el('raceCall'),action=el('freestyle')
  const stroke=key=>{
    if(t<0 || paused || ended || t-stamp<.225)return
    const side=key==='Space'?(lastTurn==='KeyJ'?'KeyK':'KeyJ'):key
    const beat=t-stamp
    const good=lastTurn!==side && beat>.31 && beat<.76
    chain=good?Math.min(6,chain+1):0
    lastTurn=side
    stamp=t
    kick=Math.min(2.34,kick+ (good?.936:.542))
    action.textContent=good?'节奏连击 × '+chain:'左右交替划水'
    ui.dataset.arm=side==='KeyJ'?'l':'r'
    audio.play('ui')
  }
  const keydown=e=>{
    if(e.repeat)return
    if(['KeyJ','KeyK','Space'].includes(e.code))stroke(e.code)
    if(e.code==='Escape'&&!ended){e.preventDefault();session.setPaused(!paused)}
  }
  const session={
    opts:{sport:'swim'+metres},
    state:{phase:'ready',metres,distance:0,elapsed:0},
    get paused(){return paused},
    setPaused(v){paused=v;showPause(v,session)},
    dispose(){window.removeEventListener('keydown',keydown);engine.onFrame=null;ui.hidden=true;ui.innerHTML=''},
  }
  window.addEventListener('keydown',keydown)
  for(const b of ui.querySelectorAll('[data-stroke]')){
    b.addEventListener('pointerdown',e=>{e.preventDefault();stroke(b.dataset.stroke)})
  }
  const cam=engine.camera
  cam.fov=54
  cam.updateProjectionMatrix()
  function update(dt) {
    if (paused || ended)return
    const past=t
    t+=dt
    const elapsed=Math.max(0,t)
    if(past<0 && t>=0){
      kick=1.6
      audio.play('ui')
      session.state.phase='race'
    }
    live.textContent=t<0?String(Math.ceil(-t)):t<.9?'出发':''
    live.hidden=t>=.9
    kick=Math.max(0,kick-dt*1.44)
    swimmers.forEach((s,i)=>{
      if(t>0&&!s.done){
        const goal=i?s.rate+.115*Math.cos(elapsed*1.12+i):(.55*Math.max(0,1-(t-stamp)*.5)+kick*.716+chain*.047)
        s.speed+=(goal-s.speed)*(1-Math.exp(-dt*3.56))
        s.d+=s.speed*dt
        if(s.d>=metres){
          s.done=t-(s.d-metres)/s.speed
          s.d=metres
        }
      }
      s.phase+=dt*(s.done||t<0?.94:2.4+s.speed*2.21)
      const x=-metres/2+1.28+s.d*(metres-2.22)/metres
      s.body.position.set(x,-.146+.025*Math.sin(s.phase),s.track)
      s.pose(s.phase,elapsed,s.speed)
    })
    if(t-stamp>1.2 && t>1.3){chain=0;action.textContent='按 J、K 交替划水'}
    tickWater(scene,elapsed)
    const x=self.body.position.x
    cam.position.set(Math.max(-metres/2+.655,x-3.59),cam.aspect<1?6.2:4.66,6.35)
    cam.lookAt(Math.min(metres/2-1.6,x+.56),-.13,.25)
    session.state.distance=self.d
    session.state.elapsed=elapsed
    const place=1+swimmers.slice(1).filter(s=>s.done!=null||s.d>self.d).length
    el('split').textContent=fmt(self.d)+' / '+metres+' m'
    el('chronos').textContent=fmt(elapsed)+' s'
    el('rank').textContent='第 '+place+' 名'
    el('distance').style.width=100*self.d/metres+'%'
    if (self.done){
      ended=true
      session.state.phase='over'
      session.state.place=place
      session.state.elapsed=self.done
      finish({place,time:self.done})
    }
  }
  engine.onFrame=update
  update(0)
  return session
}
