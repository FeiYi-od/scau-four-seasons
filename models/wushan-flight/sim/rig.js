// SPDX-License-Identifier: MIT
import * as T from 'three'
const D=Math.PI/180,clamp=T.MathUtils.clamp
export function mount(gltf,u){
  const rig=new T.Group(),model=gltf.scene
  rig.add(model);const refs={}
  model.traverse(o=>{
    refs[o.name]=o
    if(!o.isMesh)return
    const glass=o.material.transparent
    o.castShadow=!glass;o.receiveShadow=!glass
    if(glass){
      o.material.transparent=true;o.material.depthWrite=false;o.material.side=T.DoubleSide
      o.material.forceSinglePass=true;o.material.envMapIntensity=.64
    }
    if(o.material.map)o.material.map.anisotropy=8
  })
  const state={}
  const smooth=(key,goal,t)=>state[key]=(state[key]??0)+clamp(goal-(state[key]??0),-t,t)
  function rotate(k,axis,v){
    const o=refs[k]
    if(!o)throw Error('缺少活动部件 '+k)
    o.rotation[axis]=v
  }
  let spin=0,tail=0
  function update(dt,opts,flight,v,h,roll,pitch,time,paused=false,motion={}){
    const open=smooth('open',opts.doors&&(u||!flight)?1:0,dt*.85)
    const service=smooth('service',!flight&&opts.service?1:0,dt*.83)
    const engine=smooth('engine',flight||opts.engine?1:0,dt*.48)
    const bank=clamp(roll/.35,-1,1),lift=clamp(pitch/.24,-1,1)
    const prefix=u?'UH_':'F16_'
    const gait=!flight&&opts.flaps?Math.sin(time*2):0
    rotate(prefix+'Airspeed','x',D*(-138+276*clamp(v*1.94384/(u?180:800),0,1)))
    rotate(prefix+'Altimeter','x',Math.max(0,h)*.0206141)
    if(u){
      spin=(spin+(paused?0:dt)*engine*(flight?(__LOCAL__?26.3:33.929):2.3))%(Math.PI*2)
      tail=(tail+(paused?0:dt)*engine*(flight?(__LOCAL__?122:173.31):11.75))%(Math.PI*2)
      rotate('MainRotor','y',spin);rotate('TailRotor','z',-tail)
      for(const [suffix,s] of [['L',1],['R',-1]]){
        const door=refs['CargoDoor_'+suffix]
        door.position.x=(__LOCAL__?-2.06:-1.81)*open;door.position.z=-s*(__LOCAL__?.084:.047)*Math.min(1,open*5)
        rotate('EngineDoor_'+suffix,'x',s*(__LOCAL__?92:110)*D*service)
        rotate('UH_Stick_'+suffix,'z',-.13*lift);rotate('UH_Stick_'+suffix,'x',bank*.12)
        rotate('UH_Collective_'+suffix,'z',.21*(flight?motion.throttle:engine))
      }
    }else{
      const wing=smooth('wing',!flight&&opts.wing?1:0,dt*.78)
      const gear=flight?1-motion.gear:smooth('gear',opts.gear?1:0,dt*.58)
      for(const s of ['N','L','R'])rotate('F_Wheel_'+s,'z',-(motion.travel||0)/(s==='N'?.223:.337))
      const close=clamp(gear/.74,0,1)
      const door=1-clamp((gear-.74)/.26,0,1)
      rig.children[0].position.y=flight?0:1.36*clamp(gear*3,0,1)
      rotate('F_Canopy','z',38*D*open)
      rotate('F16_Stick','x',.10*(bank+gait));rotate('F16_Stick','z',-.13*lift)
      rotate('F16_Throttle','z',-.28*(flight?motion.throttle:engine))
      rotate('F_Rudder','y',22*D*(bank+gait))
      rotate('F_Door_N','x',-88*D*door);rotate('F_Gear_N','z',-84*D*close)
      refs.F_EngineCover.position.y=service*1.6
      spin+=(paused?0:dt)*engine*9;rotate('F_Fan','x',spin)
      for(const [suffix,s] of [['L',1],['R',-1]]){
        refs['F_WingCover_'+suffix].position.y=wing*1.6
        rotate('F_Stab_'+suffix,'z',D*(lift*13+gait*14))
        rotate('F_Flap_'+suffix,'z',D*(s*(bank+gait)*16+(flight?22*motion.flaps:0)))
        rotate('F_Gear_'+suffix,'z',100*D*clamp((close-.22)/.78,0,1))
        rotate('F_Tuck_'+suffix,'x',-s*38*D*clamp(close/.32,0,1))
        rotate('F_Door_'+suffix,'x',s*86*D*door)
      }
    }
  }
  function reset(flight){
    Object.assign(state,{open:0,service:0,wing:0,gear:flight?1:0,engine:flight?1:0})
  }
  function eye(view){
     if(__LOCAL__){
       if(view==='cabin')return new T.Vector3(1.63,2.222,0)
       if(view==='pilot')return new T.Vector3(2.817,2.071,.565)
       return new T.Vector3(-1.091,2.012,view==='left'?-.736:.736)
     }
     if(view==='cabin')return new T.Vector3(.70,1.93,.06)
     return new T.Vector3(...(u?(view==='pilot'?[1.92,1.86,.545]:[-1.065,1.752,view==='left'?-.73:.73]):[2.53,3.026+model.position.y,0]))
  }
  // Work per renderer draw group, never recolour a shared interior material.
  const skin=[],overlay=new T.MeshBasicMaterial({color:0xb1e7eb,transparent:true,opacity:.067,depthWrite:false,side:T.FrontSide})
  const match=__LOCAL__?/^(ZSkin_|CargoDoor|EngineDoor)/:u?/^(UH1_|CargoDoor|Cabin_sliding|Service_cowling|EngineDoor)/:/^(F01_|F02_|F03_|F04_|F05_|F06_|F10_|F_EngineCover|F_WingCover|F20_|F21_|F22_)/
  for(const o of Object.values(refs))if(match.test(o.name))o.traverse(m=>{
    if(m.isMesh&&!skin.some(v=>v[0]===m))skin.push([m,m.material,m.castShadow])
  })
  function cut(enabled){
    for(const [m,mat,shadow] of skin){
       m.material=enabled?overlay:mat
       m.castShadow=enabled?false:shadow
       m.renderOrder=enabled?2:0
    }
  }
  return {rig,refs,reset,update,eye,cut}
}
