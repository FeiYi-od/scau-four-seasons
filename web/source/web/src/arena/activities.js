// SPDX-License-Identifier: MIT
import * as T from 'three'
import {Stickman} from '@player'
import {billiards} from './billiards.js'

const clamp=T.MathUtils.clamp
const tau=Math.PI*2
const {sin,cos,abs}=Math
const label={A:'左',D:'右',W:'上',S:'下',J:'起跳',K:'右脚'}
const arrows={A:'←',D:'→',W:'↑',S:'↓',J:'J',K:'K'}
const keyboard={ArrowUp:'W',ArrowDown:'S',ArrowLeft:'A',ArrowRight:'D',Space:'J'}
const axes=['A','W','S','D']
export const program={
  skateboard:{name:'滑板绕标',label:'三轮绕标',keys:'ADJ',help:'A、D 左右滑行，穿过青色标门。橙色横杆前按 J 起跳。每轮四关，共三轮。',make:skate},
  cycle:{name:'单车配速',label:'30 秒节奏训练',keys:'AD',buttons:['减速','加速'],help:'按住 D 加速，按住 A 减速。让踏频保持在屏幕的目标区间内，累计达标时间。',make:cycle},
  climb:{name:'攀岩横移',label:'彩色岩点挑战',keys:'AWSD',help:'跟随亮起的岩点，用 A、W、S、D 或方向键选择下一处。30 秒内走完 18 步，选错会扣时。',make:climb},
  billiards:{name:'台球',label:'三球清台',keys:'ADKJ',buttons:['左转','右转','微调','蓄力'],help:'点按球桌瞄准，或用 A、D 转向。按住 K 可微调角度。按住 J 蓄力，松开击球。12 杆内打进三颗彩球，白球落袋多算一杆。',make:billiards},
  yoga:{name:'瑜伽',label:'平衡练习',keys:'AD',help:'用 A、D 调节重心，让光标保持在绿色区域内。动作会逐渐变化，累计 15 秒平衡即可完成。',make:yoga},
  aerobics:{name:'健美操',label:'节拍练习',keys:'AWSD',help:'在倒计时光标进入绿色区域时，按下高亮方向键。共 24 拍，连击会增加分数。',make:rhythm},
  wushu:{name:'武术',label:'套路记忆',keys:'AWSD',help:'先观察示范，记住动作方向。提示消失后，依次用方向键复现。共五组，每组会多一个动作。',make:memory},
  taekwondo:{name:'跆拳道',label:'步法练习',keys:'AWSD',help:'观察脚下亮起的色块，按对应方向键移步。每次踩中会缩短下一步的等待时间。共 20 步。',make:footwork},
  shuttle:{name:'折返跑',label:'20 米 × 4',keys:'JKA',buttons:['左脚','右脚','转身'],help:'交替按 J 和 K 加速。靠近端线出现转身提示后按 A，跑完四个 20 米。',make:shuttle}
}
function mesh(parent,g,color,x,y,z){
  const m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.49}))
  m.position.set(x,y,z)
  m.castShadow=true
  m.receiveShadow=true
  parent.add(m)
  return m
}
function box(group,col,x,y,z,w,h,d){
  return mesh(group,new T.BoxGeometry(w,h,d),col,x,y,z)
}
function pad(group,col,x,y,z,r){
  return mesh(group,new T.CylinderGeometry(r,r,.025,32),col,x,y,z)
}
function actor(scene){
  const person=new Stickman({body:'#e76b42',accent:'#ffe296',hat:'cap',face:'smile',skin:'#ffd2b0'})
  const shade=mesh(scene,new T.CircleGeometry(.39,28),0x172c31,0,.015,0)
  shade.rotation.x=-Math.PI/2
  shade.material.transparent=true
  shade.material.opacity=.24
  shade.material.depthWrite=false
  shade.scale.y=.68
  scene.add(person.group)
  return {person,shade}
}
const rest={hipL:[-8,0,11],knL:[13,0,0],hipR:[-7,0,-11],knR:[12,0,0],
  shL:[-12,0,25],elL:[-22,0,0],shR:[-12,0,-25],elR:[-22,0,0],lift:-.025}
function action(k,soft=1){
  const v=soft
  if(k==='W')return {...rest,shL:[-47*v,0,151*v],shR:[-47*v,0,-151*v],hipL:[-52*v,0,16],knL:[89*v,0,0],spine:[-5,0,-7]}
  if(k==='S')return {...rest,shL:[-76*v,0,24],shR:[-76*v,0,-24],spine:[24,0,0],hipL:[-58,0,17],hipR:[-58,0,-17],knR:[95,0,0],knL:[95,0,0],ftL:[-38,0,0],ftR:[-38,0,0],lift:-.303}
  const s=k==='A'?1:-1
  return {...rest,spine:[6*v,0,s*16*v],chest:[0,s*15,0],shL:[-30,0,(s===1?45:112)*v],
    shR:[-30,0,(s===1?-112:-45)*v],hipL:[-14,0,(s===1?28:7)*v],hipR:[-14,0,(s===1?-7:-28)*v],lift:-.06}
}
function tint(part,col,glow=.21){
  part.material.color.setHex(col)
  part.material.emissive.setHex(col)
  part.material.emissiveIntensity=glow
}
function timed(game,seconds){return Math.ceil(Math.max(0,seconds-game.state.elapsed))+' s'}

function skate(g){
  const {scene,state,feedback,complete}=g
  const board=new T.Group()
  scene.add(board)
  box(board,0x25423a,0,.103,0,.754,.043,.265)
  for(const s of [-1,1]){
    box(board,0xe8bd58,s*.396,.135,0,.116,.042,.245).rotation.z=s*.41
    for(const t of [-1,1]){
      const wheel=mesh(board,new T.CylinderGeometry(.048,.048,.04,20),0xffbe46,.25*s,.049,t*.11)
      wheel.rotation.x=Math.PI/2
    }
  }
  const order=[[-1,1,0,1],[1,0,-1,0],[-1,0,1,-1]]
  const gates=[]
  for(let i=0;i<4;i++){
    const grp=new T.Group()
    scene.add(grp)
    const bar=box(grp,0xff7b30,0,.135,0,.111,.19,4.02)
    const strip=box(grp,0x37e19c,0,.029,0,.28,.038,1.5)
    const cones=[-1,1].map(s=>mesh(grp,new T.ConeGeometry(.113,.43,12),0x159c7b,0,.234,.79*s))
    gates.push({grp,bar,strip,cones})
  }
  let lap=0,x=-7.48,z=0,vel=0,air=0,next=0,hold=0,success=0,streak=0
  function reset(){
    next=0;x=-7.48;z=0;vel=0;air=0
    for(const [i,{grp,strip,bar,cones}] of gates.entries()){
      const lane=order[lap][i]
      grp.position.set(-3.96+i*3.194,0,lane*1.093)
      bar.visible=!lane
      strip.visible=!!lane
      for(const p of cones)p.visible=!!lane
      grp.visible=true
    }
  }
  reset()
  return {
    down(k){if(k==='J'&&!air&&!hold)air=.774},
    step(dt){
      if(hold>0){hold=Math.max(0,hold-dt);return}
      vel+=((g.axis()*3.75)-vel)*Math.min(1,dt*12)
      z=clamp(z+vel*dt,-1.94,1.94)
      air=Math.max(0,air-dt)
      x+=(2.68+lap*.338)*dt
      if(next<4&&x>=gates[next].grp.position.x){
        const gate=gates[next],lane=order[lap][next]
        const ok=lane?abs(z-gate.grp.position.z)<.756:air>.09&&air<.692
        streak=ok?streak+1:0
        if(ok){success++;state.score+=10+Math.min(6,streak-1)*2}
        feedback(ok?(streak>1?'连过 '+streak+' 关':'通过 +10'):lane?'错过标门':'碰杆',ok)
        gate.grp.visible=false
        next++
      }
      if(x>=6.86){
        if(lap===2)return complete('绕标完成',`通过 ${success} / 12　${state.score} 分`)
        lap++;hold=.82;reset();feedback('第 '+(lap+1)+' 轮')
      }
    },
    render(dt){
      const h=air?.64*sin(Math.PI*air/.774):0
      board.position.set(x,.016+h,z)
      board.rotation.y=-vel*.086
      board.rotation.z=air?-.23*sin(tau*air/.774):.0
      const q=air?1:.25+abs(vel)*.081
      g.pose({...rest,spine:[17,24,vel*-4],head:[-6,31,0],shL:[-15,0,67+q*14],shR:[-22,0,-65-q*11],
        hipL:[-27*q,0,17],hipR:[-34*q,0,-17],knL:[48*q,0,0],knR:[58*q,0,0],lift:-.038-.1*q},
        x,.155+h,z,.27-vel*.08,dt,.022)
      g.camera([x-3.89,2.27,z*.65],[x+1.96,.56,z*.5],53)
      const lane=order[lap][next]
      g.hud(state.score+' 分','第 '+(lap+1)+' / 3 轮',next>=4?'滑向终点':!lane?'橙杆 · J 起跳':lane<0?'← 左侧标门':'右侧标门 →',(lap*4+next)/12)
    }
  }
}

function cycle(g){
  const {state,scene}=g
  let rpm=0,theta=0,time=0
  const crank=new T.Group()
  crank.position.set(-.025,.365,4)
  scene.add(crank)
  for(const s of [-1,1]){
    box(crank,0xb3bfc9,0,.092*s,.131*s,.042,.18,.035)
    box(crank,0xf0ab4e,0,.18*s,.15*s,.144,.037,.089)
  }
  const ranges=[58,83,66,97,76]
  const goal=()=>ranges[Math.min(4,Math.floor(state.elapsed/6))]
  return {
    step(dt){
      rpm=clamp(rpm+(30*g.axis()-.056*rpm)*dt,0,127)
      theta+=rpm*tau*dt/60
      if(abs(rpm-goal())<8)time+=dt
      state.score=Math.round(time*10)
      if(state.elapsed>=30)g.complete('配速结束',`达标 ${time.toFixed(1)} 秒　${state.score} 分`)
    },
    render(dt){
      crank.rotation.z=-theta
      const p=sin(theta),q=cos(theta)
      g.pose({spine:[27,0,0],chest:[12,0,0],neck:[-21,0,0],shL:[-43,0,9],elL:[-22,0,0],shR:[-43,0,-9],elR:[-22,0,0],
        hipL:[-55-27*q-12*p,0,10],hipR:[-55+27*q+12*p,0,-10],knL:[74+34*q,0,0],knR:[74-34*q,0,0],
        ftL:[-27+11*p,0,0],ftR:[-27-11*p,0,0],lift:.104+.008*p},
        -.294,.02,4,Math.PI/2,dt,.051,41)
      g.camera([1.222,1.41,6.17],[-.06,.92,4],54)
      g.hud(Math.round(rpm)+' RPM',timed(g,30),`目标 ${goal()-8} – ${goal()+8} RPM`,rpm/127,[(goal()-8)/127,(goal()+8)/127])
    }
  }
}

function climb(g){
  const {state,scene}=g
  const dirs={W:[0,1],S:[0,-1],A:[-1,0],D:[1,0]}
  const route='WDWDDSDDWWADDDSSDW'.split('')
  let i=0,x=-4.75,h=.324,px=x,py=h,penalty=0,miss=0,last=''
  const beads=[]
  let a=x,b=h
  for(const k of route){
    a+=dirs[k][0]*.99;b+=dirs[k][1]*.64
    const lit=mesh(scene,new T.SphereGeometry(.142,14,9),0xf6e25c,a,b+1.393,-11.301)
    const ring=mesh(scene,new T.TorusGeometry(.236,.036,8,32),0xffc347,a,b+1.393,-11.16)
    beads.push({lit,ring})
  }
  const finish=()=>g.complete(i===route.length?'横移完成':'计时结束',`经过 ${i} / ${route.length} 个岩点　失误 ${miss} 次`,Math.max(0,i*10-miss*3))
  return {
    down(k){
      if(!dirs[k])return
      if(k!==route[i]){miss++;penalty+=1;g.feedback('选错方向  −1 s',false);return}
      last=k;x+=dirs[k][0]*.99;h+=dirs[k][1]*.64;i++
      state.score=i
      g.feedback('+1')
      if(i===route.length)finish()
    },
    step(dt){
      px+=(x-px)*(1-Math.exp(-dt*9.5));py+=(h-py)*(1-Math.exp(-dt*9.5))
      if(state.elapsed+penalty>=30)finish()
    },
    render(dt){
      const k=route[i]||last
      for(const [j,{lit,ring}] of beads.entries()){
        const active=j===i
        lit.visible=j>=i&&j<i+4
        tint(lit,active?0xffbb36:0x589c91,active?.82:.14)
        ring.visible=active
        if(active)ring.scale.setScalar(1+.108*sin(state.elapsed*6))
      }
      const d=i%2===0?1:-1
      g.pose({spine:[9,0,-8*d],hipL:[-55-21*d,0,29],hipR:[-55+21*d,0,-29],
        knL:[89+28*d,0,0],knR:[89-28*d,0,0],shL:[-151+d*26,0,17],shR:[-151-d*26,0,-17],
        elL:[-32,0,0],elR:[-32,0,0],lift:-.06},px,py,-10.876,Math.PI,dt,.247)
      g.camera([clamp(px,-4.2,4.2),2.211,-6.28],[px*.904,clamp(py+1.17,1.56,3.41),-11.49],52)
      g.hud(i+' / '+route.length,timed(g,30-penalty),'下一岩点　'+arrows[k]+'  '+k,i/route.length)
    }
  }
}
function yoga(g){
  const {state}=g
  let tilt=.16,velocity=0,duration=0
  const goal=()=>.49+.257*sin(state.elapsed*.77-1.21)+.079*sin(state.elapsed*1.296)
  return {
    step(dt){
      velocity+=(g.axis()*2.25-velocity*4.5)*dt
      tilt+=velocity*dt
      if(tilt<.01||tilt>.99)velocity=0
      tilt=clamp(tilt,.01,.99)
      if(abs(tilt-goal())<.088)duration+=dt
      state.score=Math.round(duration*10)
      if(duration>=15||state.elapsed>=32)g.complete(duration>=15?'平衡达成':'练习结束',`保持平衡 ${duration.toFixed(1)} 秒`)
    },
    render(dt){
      const a=(tilt-.5)*65,s=goal()>.5?1:-1
      const pose={...rest,spine:[3,0,-a],neck:[0,0,a*.6],shL:[-12,0,92-a*.48],shR:[-12,0,-92-a*.48],
        hipL:[s===1?-39:0,0,s===1?30:0],hipR:[s!==1?-39:0,0,s!==1?-30:0],knL:[s===1?98:0,0,0],knR:[s!==1?98:0,0,0],lift:0}
      g.pose(pose,0,.041,0,0,dt,.045)
      g.camera([.33,1.33,3.21],[0,1.05,0],48)
      g.hud(duration.toFixed(1)+' / 15 s',timed(g,32),abs(tilt-goal())<.088?'保持平衡':tilt<goal()?'重心向右 →':'← 重心向左',tilt,[goal()-.088,goal()+.088])
    }
  }
}

function rhythm(g){
  const {state}=g
  const notes='ADWWADSSDAWSDWAWSDDSAWDA'
  const beat=.82
  let i=0,accepted=false,combo=0,hits=0,move='W',motion=0
  const progress=()=>state.elapsed/beat-i
  return {
    down(k){
      if(accepted||!axes.includes(k))return
      const error=progress()-.74
      accepted=true;move=k;motion=.71
      if(k===notes[i]&&abs(error)<.242){
        combo++;hits++
        state.score+=(abs(error)<.094?15:9)+Math.min(combo,10)
        g.feedback(abs(error)<.094?'正中节拍':'跟上了 × '+combo)
      }else{combo=0;g.feedback(k!==notes[i]?'方向错了':error<0?'稍早':'稍晚',false)}
    },
    step(dt){
      motion=Math.max(0,motion-dt)
      if(progress()>=1){
        if(!accepted){combo=0;g.feedback('漏拍',false)}
        accepted=false;i++
        if(i===notes.length)g.complete('节拍练习完成',`命中 ${hits} / ${notes.length} 拍　${state.score} 分`)
      }
    },
    render(dt){
      const f=progress()
      const pose=motion>.12?action(move):rest
      const z=abs(sin(f*Math.PI))*.094
      g.pose(pose,.48*sin(state.elapsed*2.16),z,0,.19*sin(state.elapsed*3),dt,.018)
      g.camera([0,1.53,3.61],[0,1,0],49)
      g.hud(state.score+' 分',`${i+1} / ${notes.length} 拍`,
        `${arrows[notes[i]]}  ${notes[i]}　　 下一拍 ${arrows[notes[i+1]]||'·'}`,f,[.5,.98])
    }
  }
}

function memory(g){
  const {state}=g
  const patterns=['AWD','DSAW','WSAAD','ASDWDS','DDWASWA']
  let round=0,t=0,step=0,move='',flash=0,correct=0
  const demo=()=>patterns[round].length*.76+.38
  function advance(){
    round++;step=0;t=0;flash=0
    if(round===patterns.length)g.complete('套路练习完成',`正确 ${correct} / 25 个动作　${state.score} 分`)
  }
  return {
    down(k){
      if(t<demo()||!axes.includes(k))return
      move=k;flash=.48
      const ok=k===patterns[round][step]
      if(ok){state.score+=10;correct++}
      g.feedback(ok?'正确  +10':'这一步是 '+arrows[patterns[round][step]],ok)
      if(++step===patterns[round].length)advance()
    },
    step(dt){
      t+=dt;flash=Math.max(0,flash-dt)
      if(t>demo()+patterns[round].length*1.83){g.feedback('进入下一组',false);advance()}
    },
    render(dt){
      const seq=patterns[round]||patterns.at(-1)
      const n=Math.floor(t/.76),show=t<seq.length*.76+.38,code=seq[n]
      const pose=show&&code?action(code):flash?action(move):rest
      g.pose(pose,0,.085,0,0,dt,.089)
      g.camera([0,1.54,3.82],[0,.94,0],47)
      g.hud(state.score+' 分','第 '+Math.min(5,round+1)+' / 5 组',
        show?'记住方向　'+(code?arrows[code]+'  '+code+'　'+(n+1)+' / '+seq.length:'准备'):
          '按顺序复现　'+(step+1)+' / '+seq.length,
          show?t/(seq.length*.76+.38):1-(t-demo())/(seq.length*1.83))
    }
  }
}

function footwork(g){
  const {scene,state}=g
  const pairs={A:[-1.24,0],D:[1.24,0],S:[0,1.12],W:[0,-1.12]}
  const seq='DAWSDWADSSWADASWDWSD'
  let i=0,x=0,z=0,t=0,hits=0,prev='',delay=0
  const tiles=Object.entries(pairs).map(([key,[x,z]])=>[key,pad(scene,0x174750,x,.096,z,.476)])
  const deadline=()=>1.44-hits*.035
  function next(k){
    const good=k===seq[i]
    if(k)prev=k
    if(good){hits++;state.score+=10+Math.max(0,Math.floor((deadline()-t)*10))}
    g.feedback(good?'到位':k?'方向错误':'慢了一步',good)
    t=0;delay=.252
    if(++i===seq.length)g.complete('步法练习完成',`踩中 ${hits} / ${seq.length} 次　${state.score} 分`)
  }
  return {
    down(k){if(!delay&&pairs[k])next(k)},
    step(dt){
      delay=Math.max(0,delay-dt)
      if(!delay)t+=dt
      const dest=(delay||t<.125)&&pairs[prev]||[0,0]
      x+=(dest[0]-x)*(1-Math.exp(-dt*14));z+=(dest[1]-z)*(1-Math.exp(-dt*14))
      if(t>deadline())next('')
    },
    render(dt){
      for(const [k,tile] of tiles)tint(tile,k===seq[i]?0xffc85c:0x3a8079,k===seq[i]?.53:.046)
      const f=delay/.252
      g.pose(delay?action(prev,.7):rest,x,.118+.103*sin(f*Math.PI),z,.12,dt,.12)
      g.camera([.28,4.53,4.15],[0,.52,.03],51)
      g.hud(state.score+' 分',Math.min(20,i+1)+' / 20',delay?'回中':'移步　'+arrows[seq[i]]+'  '+seq[i],1-t/deadline())
    }
  }
}

function shuttle(g){
  const {state}=g
  let leg=0,d=0,speed=0,last='',phase=0,started=false,stamp=-1,dir=-1,turn=false
  const done=()=>g.complete('折返完成',`80 m　${state.elapsed.toFixed(2)} 秒`,Math.max(1,Math.round(1500-state.elapsed*20)))
  return {
    down(k){
      if(k==='A'&&d>18.88&&leg<3){turn=true;return}
      if(!['J','K'].includes(k)||k===last||state.elapsed-stamp<.104)return
      if(d>=20)return
      last=k;stamp=state.elapsed;started=true;speed=Math.min(8.5,speed+1.524)
    },
    step(dt){
      speed=Math.max(0,speed-(1.948+speed*.521)*dt)
      if(started)d=Math.min(20,d+speed*dt)
      phase+=speed*dt*1.93
      state.score=Math.floor(leg*20+d)
      if(d>=20){
        if(leg===3)return done()
        if(turn){
          d=0;speed=2.4;turn=false;dir=-dir;leg++;last=''
          g.feedback('转身  '+(leg+1)+'/4')
        }else speed=0
      }
      if(state.elapsed>=60)g.complete('计时结束',`完成 ${state.score} / 80 m`)
    },
    render(dt){
      const z=dir*(d-10),x=.962,h=sin(phase),v=Math.min(1,speed/3.75)
      const pose={spine:[14*v,0,0],hipL:[(-12-h*46)*v,0,4],hipR:[(-12+h*46)*v,0,-4],
        knL:[(41+33*cos(phase))*v,0,0],knR:[(41-33*cos(phase))*v,0,0],
        shL:[34*h*v,0,11],shR:[-34*h*v,0,-11],elL:[-72*v,0,0],elR:[-72*v,0,0],lift:.068*abs(h)*v}
      g.pose(pose,x,.04,z,dir<0?Math.PI:0,dt,.046,37)
      g.camera([x+4.56,2.61,clamp(z-1.62*dir,-12.51,12.51)],[x,1,z+.88*dir],55)
      g.hud(state.score+' / 80 m',state.elapsed.toFixed(1)+' s',d>18.88&&leg<3?'按 A 转身':'交替按 J / K　'+(leg+1)+' / 4',d/20)
    }
  }
}

// All optional class layouts share input, pause, timer, scoring and cleanup.
// Only simulated time advances the exercise. Background tabs never score.
export function activity({engine,scene,sport,room,ui,audio,showPause,finish}){
  const spec=program[sport]
  const cam=engine.camera
  const state={phase:'ready',tick:0,elapsed:0,score:0}
  const held=new Set(),pointers=new Map(),physical=new Map()
  const player=sport==='billiards'?null:actor(scene)
  let paused=false,ready=2.2,notice=0,disposed=false
  const buttons=Array.from(spec.keys,(key,i)=>`<button type="button" data-train="${key}"><kbd>${key}</kbd>${spec.buttons?.[i]||label[key]}</button>`)
  ui.innerHTML=`<div class="training-card">
    <div class="train-head"><b>${spec.name}</b><span id="trainClock"></span><b id="trainScore"></b></div>
    <div id="meter"><span></span><i></i><b></b></div>
    <div id="coach"></div></div><div id="prompt"></div>
    <div class="train-panel">${buttons.join('')}</div>`
  const score=ui.querySelector('#trainScore'),clock=ui.querySelector('#trainClock'),meter=ui.querySelector('#meter')
  const coach=ui.querySelector('#coach'),prompt=ui.querySelector('#prompt')
  const band=meter.querySelector('i'),marker=meter.querySelector('b'),fill=meter.querySelector('span')
  const btns=new Map([...ui.querySelectorAll('button')].map(b=>[b.dataset.train,b]))
  const stopped=()=>paused||disposed||state.phase==='over'
  function hud(points,time,tip,value,range){
    score.textContent=points
    clock.textContent=time
    coach.textContent=tip
    const x=clamp(value,0,1)*100+'%'
    marker.style.left=x
    fill.style.width=x
    band.hidden=!range
    if(range){
      band.style.left=range[0]*100+'%'
      band.style.width=(range[1]-range[0])*100+'%'
    }
  }
  function camera(pos,target,fov,adaptive=true){
    cam.position.set(...pos)
    cam.lookAt(...target)
    const next=adaptive?clamp(fov+Math.max(0,(1.19-cam.aspect)*34),40,89):fov
    if(cam.fov!==next){cam.fov=next;cam.updateProjectionMatrix()}
  }
  function pose(a,x,h,z,yaw,dt,ground=.02,speed=14){
    player.person.group.position.set(x,h,z)
    player.person.group.rotation.y=yaw
    player.shade.position.set(x,ground,z)
    player.person.apply(a,dt||1,speed)
  }
  function complete(title,detail,points=state.score){
    if(stopped())return
    state.phase='over'
    state.score=points
    audio.play('uiOk')
    const k='ws-record-'+sport
    let record=''
    try{
      const best=Math.max(points,Number(localStorage.getItem(k))||0)
      localStorage.setItem(k,String(best))
      if(points>0&&points===best)record='　个人最佳'
    }catch{}
    finish(title,detail+record)
  }
  function feedback(text,ok=true){
    prompt.textContent=text
    prompt.classList.toggle('off',!ok)
    notice=.56
    audio.play(ok?'ui':'uiBack')
  }
  const game=spec.make({engine,scene,room,sport,state,held,cam,audio,mesh,hud,pose,stopped,feedback,camera,complete,
    axis:()=>Number(held.has('D'))-Number(held.has('A'))})
  function press(k){
    if(stopped()||state.phase!=='active'||!btns.has(k)||held.has(k))return
    held.add(k)
    btns.get(k).classList.add('pressed')
    game.down?.(k)
  }
  function lift(k){
    if([...physical.values(),...pointers.values()].includes(k))return
    if(!held.delete(k))return
    btns.get(k).classList.remove('pressed')
    if(!stopped())game.up?.(k)
  }
  function clear(){
    held.clear();pointers.clear();physical.clear()
    for(const btn of btns.values())btn.classList.remove('pressed')
    game.release?.()
  }
  function down(e){
    if(e.repeat||e.metaKey||e.ctrlKey||e.altKey||disposed)return
    if(e.code==='Escape'&&!stopped()){e.preventDefault();session.setPaused(true);return}
    const k=keyboard[e.code]||e.code.slice(3)
    if(!btns.has(k)||stopped())return
    e.preventDefault()
    physical.set(e.code,k)
    press(k)
  }
  function up(e){
    const k=physical.get(e.code)
    physical.delete(e.code)
    lift(k)
  }
  for(const [k,b] of btns){
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId,k);press(k)
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{
      pointers.delete(e.pointerId)
      lift(k)
    }
    b.oncontextmenu=()=>false
  }
  const session={
    state,opts:{sport},
    get paused(){return paused},
    get ended(){return state.phase==='over'},
    setPaused(on){
      if(disposed||this.ended||paused===on)return
      paused=on;clear();showPause(on)
    },
    dispose(){
      disposed=true;clear()
      window.removeEventListener('keydown',down);window.removeEventListener('keyup',up)
      game.dispose?.()
      if(player){
        player.person.group.removeFromParent()
        player.person.dispose()
      }
      engine.onFrame=null;ui.hidden=true;ui.innerHTML=''
    }
  }
  window.addEventListener('keydown',down)
  window.addEventListener('keyup',up)
  engine.timeScale=1
  const hz=sport==='billiards'?180:60
  engine.onFrame=dt=>{
    if(stopped())return
    ready-=dt
    if(ready>0){prompt.textContent=Math.ceil(ready)}
    else {
      if(state.phase==='ready'){
        state.phase='active'
        for(const k of [...physical.values(),...pointers.values()])press(k)
        feedback('开始')
      }
      notice-=dt
      if(notice<=0)prompt.textContent=''
      const count=Math.max(1,Math.ceil(dt*hz))
      for(let i=0;i<count&&!stopped();i++){
        state.elapsed+=dt/count;state.tick++
        game.step(dt/count)
      }
    }
    if(!stopped())game.render(dt)
  }
  engine.onFrame(0)
  return session
}
