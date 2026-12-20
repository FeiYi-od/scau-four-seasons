// SPDX-License-Identifier: MIT
// A listener-local estimate of early reflection and water exposure. Read
// already mounted colliders only. Never stream a tile to ask an audio question.
import type {Vec} from '../content/schema'
import {clamp,dist,right} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import type {World} from '../kernel/world'
import {solar} from './solar'

export type Surroundings={
  room:number;early:number;side:number;close:number;bank:number;bankSide:number
  flow:number;day:number;wildlife:number;rolling:number
}

const spokes=Array.from({length:8},(_,i)=>[Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4)])
const rings=[1.45,3.7,7.6,13.5]
const ignore=['player']
function sample(w:World,at:Vec){
  const [x,y,z]=at,p=w.physics,water=p.water
  const roof=p.roof(w.actor.p)
  let rx=0,rz=0,wx=0,wz=0,echo=0,near=0,wet=0,flow=0,closest=0,walls=0
  for(const [dx,dz] of spokes){
    const h=p.cast(at,[x+dx*22,y+.28,z+dz*22],.023,ignore,true)
    const d=h?.distance??23
    if(h){
      const m=w.defs.get(h.id)?.body?.surface
      const hard=m==='cloth'||m==='grass'||m==='soil'?.3:m==='wood'||m==='rubber'?.69:1
      // Short paths make hard, local reflections. The diffuse tail
      // requires substantial coverage around the listener as well.
      const strength=hard/(1+.098*d)
      rx+=dx*strength;rz+=dz*strength
      echo+=strength;near+=strength*clamp(1-d/8);walls+=hard
    }
    if(!water.bodies.length)continue
    for(const radius of rings){
      if(radius>d+.25)break
      const hit=water.at(x+dx*radius,z+dz*radius)
      if(!hit)continue
      const offset=y-hit.level
      if(offset<-.25||offset>10)continue
      const strength=1/(1+.023*radius*radius+.043*(offset-1.2)**2)
      wx+=dx*strength;wz+=dz*strength;wet+=strength
      flow+=strength*clamp(Math.hypot(...hit.body.flow)*.85)
      closest=Math.max(closest,strength)
      break
    }
  }
  const top=roof?clamp(1-(roof.height-2)/32):w.state.weather.covered?.49:0
  const roofed=!!roof||w.state.weather.covered
  const room=clamp((walls/8)*(.24+(roofed?.57:0))+.19*top)
  const early=clamp(echo/5+.19*top)
  const trees=p.stream?.data
  let plants=0
  if(trees?.trees.length){
    // The visible canopy can cross a tile boundary. Only inspect the
    // nearest rings of the existing spatial index, never walk all trees.
    const tile=trees.cell(x,z),list=trees.trees
    plants=.14
    for(let i=-1;i<=1&&plants<1;i++)for(let j=-1;j<=1&&plants<1;j++){
      const roots=trees.forest.get(tile+i*65536+j)
      if(roots)for(const k of roots){
        const squared=(list[k]-x)**2+(list[k+2]-z)**2
        if(squared<484)plants+=.149*(1-squared/484)
        if(plants>=1)break
      }
    }
  }
  // Custom maps with neither water nor trees stay quiet. Insects are
  // quieter in cold seasons even at the same solar elevation.
  const winter=w.state.weather.season==='winter'
  const wildlife=clamp(plants*.93+closest*.75)*(1-.82*room)*(winter?.48:1)
  let rolling=1
  if(w.actor.riding){
    const floor=p.support(w.actor.p,.32,.43,['player',w.actor.riding])
    const kind=floor&&w.defs.get(floor.id)?.body?.surface
    if(kind==='grass'||kind==='soil')rolling=.48
    if(kind==='wood'||kind==='metal')rolling=1.24
  }
  return {room,early,close:echo?near/echo:.22,rx,rz,wx,wz,wet,rolling,wildlife,
    bank:clamp(.4*closest+.17*wet),flow:wet?flow/wet:0}
}

/** Eight horizontal paths and one overhead observation per probe. Moving
 * listeners are sampled at most 6 Hz; a stationary listener once a second.
 * Camera bearing is projected onto the cached world-space directions only.
 * Save restoration, a distant move and a change of shelter invalidate them. */
export class Hearing{
  private last=-Infinity
  private epoch=-1
  private covered=false
  private ride:string|null=null
  private at:Vec=[0,0,0]
  private result?:ReturnType<typeof sample>
  private day=0
  private season?:string
  private hour=-1
  probes=0
  read(w:World):Surroundings{
    const {state:s,actor:a}=w,m=s.weather,ticks=s.tick-this.last
    const at=w.eye
    const travel=dist(this.at,at)
    if(!this.result||ticks<0||w.events.epoch!==this.epoch||travel>8||
        ticks>=HZ||this.ride!==a.riding||this.covered!==m.covered||this.season!==m.season||
        (ticks>=HZ/6&&travel>.31)){
      this.result=sample(w,at)
      this.last=s.tick;this.at=at;this.epoch=w.events.epoch
      this.covered=m.covered;this.ride=a.riding;this.probes++
    }
    if(Math.abs(this.hour-s.hour)>.0125||this.season!==m.season){
      this.hour=s.hour;this.season=m.season
      this.day=clamp((solar(s.hour,m.season,w.def.sky).elevation+6)/19)
    }
    const r=this.result,[x,,z]=right(a.yaw)
    return {room:r.room,early:r.early,close:r.close,side:clamp((r.rx*x+r.rz*z)*.43,-1,1),
      bank:r.bank,flow:r.flow,bankSide:clamp((r.wx*x+r.wz*z)/Math.max(1,r.wet),-1,1),
      day:this.day,wildlife:r.wildlife,rolling:r.rolling}
  }
}
