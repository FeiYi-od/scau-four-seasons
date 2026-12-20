// SPDX-License-Identifier: MIT
import type {Sole} from '../../systems/acoustics'

export const soleRate=24000
const length=Math.round(soleRate*.34),tau=Math.PI*2

/** The contact event is the single timing source. Give the sole two contact
 * patches and a lift, not another step. A few short modes represent the shoe
 * and floor. The material determines how far their vibration carries. */
export function makeSole(sole:Sole){
  const {style,grain,body,dull,index,surface}=sole
  let seed=(index+1)*31479+59731
  const rand=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return (seed>>>0)/4294967296}
  const data=new Float32Array(length)
  const grass=surface==='grass',loose=grass||surface==='soil'
  const textile=surface==='cloth',soft=textile||surface==='rubber'
  const board=surface==='wood',tile=surface==='stone'
  const plate=surface==='metal'||surface==='glass',hard=!loose&&!soft
  const toe=style==='toe',cut=style==='cut',heel=style==='heel'
  const spacing=(heel?.054:toe?.066:cut?.042:.034)*(.83+.31*rand())
  const bias=.87+.26*rand()
  // Damped normal modes. Bound each tail independently to avoid a long
  // inner loop through the silence at the end of the stored buffer.
  function mode(at:number,hz:number,decay:number,peak:number){
    const offset=Math.round(at*soleRate),end=Math.min(length,offset+Math.ceil(7*decay*soleRate))
    const k=Math.exp(-1/(soleRate*decay)),a=2*k*Math.cos(tau*hz/soleRate)
    let one=peak*Math.sin(tau*hz/soleRate),two=0
    for(let i=offset;i<end;i++){
      data[i]+=one
      const next=a*one-k*k*two
      two=one;one=next
    }
  }
  // Short, asymmetrical grains. A sharp attack at the leading edge and a
  // separate, later scrape are more useful cues than a wide cloud of noise.
  function grainAt(at:number,hz:number,width:number,rise:number,gain:number,band=.8){
    const offset=Math.round(at*soleRate),end=Math.min(length,offset+Math.round(width*soleRate))
    const r=Math.exp(-Math.PI*hz*band/soleRate),a=2*r*Math.cos(tau*hz/soleRate),b=r*r
    const scale=gain*(1-r),span=end-offset
    let x=0,y=0,last=0
    for(let i=offset;i<end;i++){
      const noise=rand()-.5,next=a*x-b*y+noise-last
      const u=(i-offset)/span,v=Math.min(1,u/rise)
      data[i]+=scale*next*v*(2-v)*(1-u)**2
      y=x;x=next;last=noise
    }
  }
  function patch(at:number,force:number,front:boolean){
    const thump=(front?147:112)*(.89+.29*rand())
    const shoe=force*(loose?.49:textile?.43:soft?.86:1)
    mode(at+.002,thump,.013,shoe*.155)
    mode(at+.004,thump*1.83,.009,shoe*.054)
    grainAt(at+.001,340*bias,.041,.073,shoe*.39)
    if(hard){
      const ring=body*(.95+.1*rand())
      mode(at+.001,ring,board?.031:.018,force*(board?.147:.082))
      mode(at+.002,ring*2.71,plate?.023:.010,force*dull*.087)
      mode(at+.002,ring*4.35,plate?.029:.008,force*dull*.071)
      if(board)mode(at+.003,ring*1.71,.018,.078*force)
      if(tile){
        mode(at+.0007,804*bias,.008,.065*force)
        grainAt(at+.001,3247*bias,.013,.061,shoe*.58,.46)
      }
      if(plate)mode(at+.002,ring*6.17,.026,force*.042)
      // Rubber edge striking stone, timber or a hard unknown support.
      grainAt(at,grain*bias,.034,.074,shoe*(front?.398:.64)*(board?.71:1),.58)
      grainAt(at+.001,2930*bias,.017,.081,shoe*(front?.26:.32))
      grainAt(at+.006,1164*bias,.044,.108,shoe*.299)
    }else{
      grainAt(at+.003,grain*bias,.043,.144,shoe*(loose?.33:.22))
      grainAt(at+.009,483*bias,.076,.174,shoe*.41)
      if(textile)grainAt(at+.003,1410*bias,.154,.21,force*.223)
      else if(!loose)mode(at+.003,182*bias,.011,shoe*.078)
    }
  }
  // Weight shifts toward the toes when running or backing up.
  patch(.004,(heel?.95:cut?.61:toe?.37:.78)*(.89+.19*rand()),false)
  patch(.004+spacing,(heel?.52:cut?.65:toe?.91:.78)*(.88+.22*rand()),true)
  const slide=(cut?.154:toe?.111:heel?.106:.079)*bias
  const brush=cut?.326:toe?.234:heel?.198:.151
  grainAt(spacing*.44,682*bias,.117,.26,brush*(hard?1:.6))
  grainAt(spacing*.73,grain*1.41,slide,.17,brush*(hard?1:.6))
  grainAt(spacing+.015,764*bias,.071,.31,brush*.88)
  grainAt(spacing+.046,3012*bias,.103,.35,brush*.38)
  // Ground texture. Loose earth breaks up into individual particles. Grass
  // has a longer rustle with softer low impact than the hard supports.
  if(loose){
    const leaves=grass?32:27
    for(let i=0;i<leaves;i++){
      const t=.002+rand()*(grass?.168:.109),f=(.37+1.08*rand())*grain
      grainAt(t,f,grass?.017+rand()*.039:.005+rand()*.015,.12,.15+rand()*(grass?.19:.44))
      if(!grass&&i%4===0)mode(t,897+rand()*1862,.0014,.051)
    }
    grainAt(.001,grass?2670:1180,.168,.24,grass?.129:.33)
    if(grass)grainAt(.097,3590*bias,.13,.26,.172)
  }else if(hard){
    for(let i=0;i<5;i++){
      const t=.019+rand()*(spacing+.054)
      grainAt(t,grain*(.91+rand()*1.63),.006+rand()*.013,.088,rand()*.077)
    }
    if(cut&&rand()>.36){
      // A brief, sliding rubber resonance only when changing direction.
      const start=Math.round((spacing+.007)*soleRate),period=.022+.068*rand(),pitch=767+530*rand()
      let phase=0
      for(let i=start;i<start+period*soleRate;i++){
        const u=(i-start)/(period*soleRate)
        phase+=tau*pitch*(1+.19*Math.sin(4.18*u)+.08*rand())/soleRate
        data[i]+=.055*Math.sin(phase)*Math.sin(Math.PI*u)**2
      }
    }
  }
  for(let i=length-240;i<length;i++)data[i]*=(length-i)/240
  return data
}

export class SoleBank{
  private bank=new Map<string,AudioBuffer>()
  constructor(private c:BaseAudioContext){}
  read(sole:Sole){
    const key=sole.surface+'-'+sole.style+'-'+sole.index
    let buffer=this.bank.get(key)
    if(!buffer){
      if(this.bank.size>=40)this.bank.delete(this.bank.keys().next().value!)
      buffer=this.c.createBuffer(1,length,soleRate)
      buffer.getChannelData(0).set(makeSole(sole))
      this.bank.set(key,buffer)
    }
    return buffer
  }
}
