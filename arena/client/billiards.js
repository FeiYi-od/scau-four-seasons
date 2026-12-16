// SPDX-License-Identifier: MIT
import * as T from 'three'

// The coordinates are relative to the playable table in activities.py.
// Radius, cushion extents and pockets refer to the cloth, in metres.
const r=.0286, hx=1.266-r, hz=.6315-r, y=.799+r
const tau=2*Math.PI
const cups=[-1,1].flatMap(s=>[-1,0,1].map(x=>[x*1.264,s*.641]))
const clamp=T.MathUtils.clamp

export function billiards(game){
  const {scene,cam,engine,state,mesh,held,feedback,complete}=game
  const table=new T.Group()
  table.position.x=-3.295
  scene.add(table)
  const origin=[-.594,0]
  const balls=[
    [0xfdf7e8,...origin],[0xe9693b,.398,.34],[0xffc346,.398,-.34],[0x5095ee,.036,.04]
  ].map(([color,x,z])=>{
    const body=mesh(table,new T.SphereGeometry(r,28,18),color,x,y,z)
    body.material.roughness=.27
    const shade=mesh(table,new T.CircleGeometry(.033,24),0x144332,x,.801,z)
    shade.rotation.x=-Math.PI/2
    return {body,shade,x,z,vx:0,vz:0,active:true}
  })
  const cue=balls[0]
  let angle=Math.atan2(.34,.992),charging=false,power=0,moving=false,foul=false,shots=0,potted=0
  const lineMaterial=new T.LineDashedMaterial({color:0xeaffd9,dashSize:.034,gapSize:.018,transparent:true,opacity:.94})
  const line=new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(),new T.Vector3()]),lineMaterial)
  const ghost=mesh(table,new T.RingGeometry(.025,.03,32),0xfcfff3,0,.831,0)
  ghost.rotation.x=-Math.PI/2
  ghost.material=new T.MeshBasicMaterial({color:0xffedb3,side:T.DoubleSide})
  const stick=mesh(table,new T.CylinderGeometry(.007,.015,1.294,12),0xeab16c,0,y,0)
  table.add(line)
  const canvas=engine.renderer.domElement
  const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),-y)
  function point(e){
    if(moving||game.stopped()||state.phase!=='active')return
    const b=canvas.getBoundingClientRect()
    ray.setFromCamera(new T.Vector2(2*(e.clientX-b.left)/b.width-1,1-2*(e.clientY-b.top)/b.height),cam)
    const p=ray.ray.intersectPlane(ground,new T.Vector3())
    if(!p)return
    const dx=p.x-table.position.x-cue.x,dz=p.z-cue.z
    if(Math.hypot(dx,dz)>.026)angle=Math.atan2(dz,dx)
  }
  const move=e=>{if(e.buttons===1)point(e)}
  canvas.addEventListener('pointerdown',point)
  canvas.addEventListener('pointermove',move)
  function aim(){
    const ux=Math.cos(angle),uz=Math.sin(angle)
    let t=Math.min(ux===0?100:(Math.sign(ux)*hx-cue.x)/ux,
                   uz===0?100:(Math.sign(uz)*hz-cue.z)/uz)
    for(const b of balls.slice(1)){
      if(!b.active)continue
      const dx=b.x-cue.x,dz=b.z-cue.z
      const proj=dx*ux+dz*uz,k=4*r*r-(dx*dx+dz*dz-proj*proj)
      if(proj>0&&k>0)t=Math.min(t,Math.max(0,proj-Math.sqrt(k)))
    }
    const x=cue.x+ux*t,z=cue.z+uz*t
    const attr=line.geometry.attributes.position
    attr.setXYZ(0,cue.x,y,cue.z)
    attr.setXYZ(1,x,y,z)
    attr.needsUpdate=true
    line.geometry.computeBoundingSphere()
    line.computeLineDistances()
    ghost.position.set(x,y,z)
    stick.position.set(cue.x-ux*(.69+power*.225),y+.039,cue.z-uz*(.69+power*.225))
    stick.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),new T.Vector3(ux,-.051,uz).normalize())
  }
  function fire(){
    if(!charging||moving)return
    const v=1.32+3.125*power
    cue.vx=Math.cos(angle)*v
    cue.vz=Math.sin(angle)*v
    moving=true
    charging=false
    foul=false
    shots++
    game.audio.play('bounce')
  }
  function advance(dt){
    let bump=false
    for(const b of balls){
      if(!b.active)continue
      const speed=Math.hypot(b.vx,b.vz)
      if(speed===0)continue
      b.x+=b.vx*dt;b.z+=b.vz*dt
      b.body.rotation.z-=b.vx*dt/r
      b.body.rotation.x+=b.vz*dt/r
      const factor=Math.max(0,1-(.63+.112*speed)*dt/speed)
      b.vx*=factor;b.vz*=factor
      if(cups.some(([x,z])=>Math.hypot(x-b.x,z-b.z)<.077)){
        b.active=false
        if(b===cue){foul=true;feedback('白球落袋 · 加一杆',false)}
        else {potted++;feedback('入袋  +1')}
        continue
      }
      if(Math.abs(b.x)>hx){b.vx=-Math.sign(b.x)*Math.abs(b.vx)*.834;b.x=clamp(b.x,-hx,hx)}
      if(Math.abs(b.z)>hz){b.vz=-Math.sign(b.z)*Math.abs(b.vz)*.834;b.z=clamp(b.z,-hz,hz)}
    }
    for(let i=0;i<balls.length;i++)for(let j=i+1;j<balls.length;j++){
      const a=balls[i],b=balls[j]
      if(!a.active||!b.active)continue
      const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz)
      if(d>2*r||d===0)continue
      const nx=dx/d,nz=dz/d,shift=(2*r-d)/2
      a.x-=nx*shift;a.z-=nz*shift
      b.x+=nx*shift;b.z+=nz*shift
      const impulse=((a.vx-b.vx)*nx+(a.vz-b.vz)*nz)*.976
      if(impulse<=0)continue
      a.vx-=nx*impulse;a.vz-=nz*impulse
      b.vx+=nx*impulse;b.vz+=nz*impulse
      if(impulse>.19)bump=true
    }
    if(bump)game.audio.play('bounce')
    if(!balls.some(b=>b.active&&Math.hypot(b.vx,b.vz)>.003)){
      moving=false
      if(foul){
        shots++
        cue.active=true
        cue.x=origin[0];cue.z=origin[1]
        while(balls.slice(1).some(b=>b.active&&Math.hypot(cue.x-b.x,cue.z-b.z)<.062))cue.x-=.074
      }
      for(const b of balls)b.vx=b.vz=0
      power=0
      if(potted===3||shots>=12)complete(potted===3?'清台成功':'练习结束',`进球 ${potted} / 3　共 ${shots} 杆`,potted*100+Math.max(0,12-shots)*5)
    }
  }
  return {
    down(key){
      if(moving)return
      if(key==='J'){charging=true;power=0}
      if(key==='A')angle-=.006
      if(key==='D')angle+=.006
    },
    up(key){if(key==='J')fire()},
    release(){charging=false;power=0},
    step(dt){
      if(!moving){
        angle+=(Number(held.has('D'))-Number(held.has('A')))*(held.has('K')?.243:1.335)*dt
        if(charging)power=Math.min(1,power+dt*.861)
      }else advance(dt)
      state.score=potted
    },
    render(){
      const portrait=cam.aspect<.83
      cam.up.set(portrait?1:0,0,portrait?0:-1)
      const span=Math.max(portrait?3.85:2.44,(portrait?1.73:3.22)/cam.aspect)
      const height=3.47
      game.camera([-3.295,height,0],[-3.295,y,0],2*T.MathUtils.radToDeg(Math.atan2(span/2,height-y)),false)
      for(const b of balls){
        b.body.visible=b.shade.visible=b.active
        b.body.position.set(b.x,y,b.z)
        b.shade.position.set(b.x,.801,b.z)
      }
      line.visible=stick.visible=ghost.visible=!moving
      if(!moving)aim()
      game.hud(`${potted} / 3 球`,`第 ${Math.min(12,shots+Number(!moving))} / 12 杆`,
        moving?'球在滚动':charging?'松开 J 击球':'点桌面瞄准 · 按住 J 蓄力',power)
    },
    dispose(){
      cam.up.set(0,1,0)
      canvas.removeEventListener('pointerdown',point)
      canvas.removeEventListener('pointermove',move)
    }
  }
}
