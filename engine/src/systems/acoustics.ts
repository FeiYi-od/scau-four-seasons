// SPDX-License-Identifier: MIT
import {badmintonCue} from './badmintonSound'
import {canDribble} from './dribble'
import {driveTarget,rollingArc,vehicleFoot} from './riding'
import type {Surroundings} from './hearing'
// Acoustic observations contain no Web Audio or rendering objects. The same
// packets can be auditioned live, inspected by an author or mixed offline.
import type {Entity,Vec} from '../content/schema'
import type {Sample} from '../content/audioBank'
import {roundRadius} from '../content/loads'
import type {Surface} from '../content/materials'
import type {Fact} from '../kernel/events'
import {clamp,delta,dist,dot,forward,right,vadd} from '../kernel/math'
import type {World} from '../kernel/world'

export type Pulse={
  kind:'tone'|'noise';hz:number;end:number;level:number;duration:number;delay:number;attack?:number;hold?:number;q?:number
}
export type PointMix={pan:number;gain:number;cutoff:number;distance:number;occluded:boolean}
export type Sole={surface:Surface;style:'heel'|'toe'|'cut'|'run';grain:number;body:number;dull:number;index:number;gain:number;speed:number}
export type Liquid={style:'stroke'|'entry'|'wade';variation:number;gain:number}
export type Cue=PointMix&{tick:number;id:number;label:string;parts:Pulse[];sole?:Sole;liquid?:Liquid;samples?:Sample[]}
// Rates are revolutions/second. A locked freehub back-drives the crank
// while reversing. A freewheeling bike has positive hub and zero crank.
export type Pedals={crank:number;hub:number;rear:boolean;ground:boolean}
export type MotorBed={rpm:number;gear:number;load:number;heavy:boolean;inside:boolean;electric?:true}
export type Rolling={cart?:true;shaft?:MotorBed;turns:number;load:number;retard?:number;wind:number;wet:number;coast:boolean;cutoff?:number;pedals?:Pedals}
export type Bed={
  field?:Surroundings;rolling?:Rolling;bearing?:number;motion?:number
  tick:number;inside:boolean;under:boolean;swimming?:true;flight?:number;wind:number;rain:number;current:number
  rpm:number;speed:number;tyre:number;skid:number;pan:number;vehicle:number
}
type Timbre={body:number;grain:number;ring:number;length:number;dull:number}
// Resonance, noise colour and damping are creative presets, not physical
// measurements. Classification comes only from the shared material tag.
const sounds:Record<Surface,Timbre>={
  solid:{body:117,grain:945,ring:314,length:.105,dull:.37},
  wood:{body:149,grain:1126,ring:428,length:.146,dull:.68},
  stone:{body:102,grain:1820,ring:864,length:.117,dull:.46},
  glass:{body:318,grain:3590,ring:2340,length:.352,dull:.77},
  metal:{body:229,grain:2287,ring:1482,length:.394,dull:.91},
  rubber:{body:93,grain:689,ring:222,length:.084,dull:.3},
  grass:{body:75,grain:2870,ring:485,length:.068,dull:.048},
  soil:{body:83,grain:1490,ring:322,length:.075,dull:.081},
  cloth:{body:82,grain:677,ring:250,length:.066,dull:.058}
}
const material=(s:unknown):Surface=>typeof s==='string'&&Object.hasOwn(sounds,s)?s as Surface:'solid'
const soundFor=(s:unknown)=>sounds[material(s)]
const finite=(n:unknown,otherwise=0)=>typeof n==='number'&&Number.isFinite(n)?n:otherwise
const tone=(hz:number,end:number,level:number,duration:number,delay=0):Pulse=>({kind:'tone',hz,end,level,duration,delay})
const noise=(hz:number,end:number,level:number,duration:number,delay=0):Pulse=>({kind:'noise',hz,end,level,duration,delay})

export function placement(ear:Vec,yaw:number,source:Vec,occluded=false):PointMix{
  const toward=delta(source,ear)
  const range=Math.max(.64,Math.hypot(toward[0],toward[2]))
  const pan=.92*dot(right(yaw),toward)/range
  const behind=clamp(-dot(forward(yaw),toward)/range)
  const distance=dist(ear,source)
  const gain=(occluded?.33:1)*(1-.16*behind)/(1+Math.max(0,distance-1.65)*.43)
  const cutoff=occluded?880:Math.max(1950,(16600-7100*behind)/(1+.055*distance))
  return {pan,gain,cutoff,distance,occluded}
}
/** Short body transient with a softer cloth tail. Only the isolated fall
 * simulation knows the landing impulse. It never creates gameplay facts. */
export function fallContact(w:World,tick:number,at:Vec,impulse:number):Cue{
  const weight=clamp(Math.sqrt(impulse/63),.42,1.35)
  return {tick,id:tick,label:'ragdoll.landed',...placement(w.eye,w.actor.yaw,at),
    parts:[tone(126,46,.29*weight,.152),noise(571,124,.26*weight,.131),
      {...noise(1712,446,.09*weight,.209,.015),attack:.012}]}
}
function point(w:World,e:Fact):Vec{
  // Reel transients originate at the wrist, even if the catch was
  // outside the audible radius of a normal point source.
  if(e.type.startsWith('tether.'))return vadd(w.eye,right(w.actor.yaw),e.data?.hand==='left'?-.276:.276)
  if(e.type==='scrimmage.reloading')return vadd(w.position(e.subject),[0,1.08,0])
  const at=e.data?.at
  if(Array.isArray(at)&&at.length===3&&at.every(Number.isFinite))return at as Vec
  // A held insert, handoff and release use the live body, including a
  // left-hand partner. Launch and impact facts own their recorded point.
  if(e.subject==='player'&&e.target&&(e.type.startsWith('toy.')||e.type.startsWith('grip.'))&&
    w.defs.get(e.target)?.grip)return w.position(e.target)
  return w.defs.has(e.subject)?w.position(e.subject):w.actor.p
}
function mix(w:World,e:Fact){
  const source=point(w,e),ear=w.eye,meters=dist(ear,source)
  if(meters>39)return
  let blocked=false
  const remote=e.type==='vehicle.bell'&&e.data?.remote===true
  if(meters>2.05&&(e.subject!=='player'||remote)){
    // A parking locator receives the authored vehicle origin, often
    // at the bottom of the tyres. Cast to the horn, clear of the ground.
    const end=vadd(source,[0,remote?.59:.073,0])
    const ignore=['player',e.subject,...(w.actor.riding?[w.actor.riding]:[])]
    if((remote||e.type==='scrimmage.tagged'||e.type.startsWith('football.'))&&e.target)ignore.push(e.target)
    if(e.type.startsWith('scrimmage.')||e.type==='resident.footstep'){
      if(w.actor.held)ignore.push(w.actor.held)
      if(e.type==='scrimmage.launched'&&e.target)ignore.push(e.target)
    }
    const obstacle=w.physics.cast(ear,end,.012,ignore)
    blocked=!!obstacle&&obstacle.distance<dist(end,ear)-.14
  }
  return placement(ear,w.actor.yaw,source,blocked)
}
// A flexible air cup, a vent and the moulded shell. Long housings
// resonate lower. Only a rotating insert indexes after the release.
function toyParts(e:Fact,item:Entity|undefined,k:number):Pulse[]{
  const grip=item?.grip,f=grip?.feed,long=grip?.handling?.stance==='long',spin=f?.pattern==='carousel'
  const shell=k*(long?.76:1),slide=clamp((f?.seconds??1.06)*.157,.07,.27)
  switch(e.type){
    case 'toy.launched':case 'scrimmage.launched':{
      const air=clamp(Math.sqrt((f?.speed??10.8)/10.8),.74,1.24)
      const parts:Pulse[]=[
        {...tone(432*shell,157*shell,.139,long?.116:.083),attack:.003,hold:.006},
        {...noise(2240*k,566,.182*air,long?.151:.108,.003),attack:.006,hold:.012,q:.86},
        tone(896*shell,684*shell,.041,.064,.005),
        {...noise(4410,1860,.084,.039,.037),attack:.002},
        tone(621*shell,595*shell,.029,.066,.039)]
      if(spin)parts.push(
        {...noise(1280*k,2510,.073,.108,.039),attack:.025,hold:.028,q:1.78},
        {...noise(3530*k,1500,.079,.038,.137),attack:.0017},tone(768*shell,705*shell,.032,.055,.138))
      return parts
    }
    // No scheduled latch on a request. Each phase owns its onset, so an
    // interrupted exchange or a resumed save cannot produce a ghost click.
    case 'toy.reloading':case 'scrimmage.reloading':return [{...noise(826*k,1370,.086,.193),attack:.028},noise(2510,922,.057,.118,.023)]
    case 'toy.ejected':return [
      {...noise(3520,1540,.134,.038),attack:.002},tone(682*shell,503*shell,.058,.062),
      {...noise(1870*k,535,.129,slide,.008),attack:slide*.19,hold:slide*.21,q:spin?1.66:.95}]
    case 'toy.seating':return [
      {...noise(643,2230*k,.126,slide),attack:slide*.28,hold:slide*.24,q:spin?1.55:.86},
      noise(2590,1410,.089,.055,.012),tone(441*shell,383*shell,.034,.051,.015)]
    default:return [
      {...noise(3810,1210,.171,.041),attack:.0014},tone(335*shell,213*shell,.096,.095),
      tone((spin?948:793)*shell,652*shell,.042,.072,.003),
      {...noise(2892,1400,.087,.048,spin?.041:.024),attack:.003}]
  }
}

function gripParts(e:Fact,item:Entity|undefined,k:number):Pulse[]{
  const body=item?.body,s=soundFor(body?.surface),toy=item?.grip?.tool==='blaster'
  const weight=clamp(Math.pow((body?.mass??.5)/.5,.14),.67,1.36)
  const grain=(toy?1820:s.grain)*k,ring=(toy?743:s.ring)*k/weight
  if(e.type==='grip.passing')return [
    {...noise(784*k,1550,.089,.217),attack:.036,hold:.036},noise(grain,614,.061,.106,.019)]
  if(e.type==='grip.thrown'||e.type==='grip.released'){
    const effort=e.type==='grip.thrown'?.6+.4*clamp(finite(e.data?.charge)):.37
    return [noise(grain,493,.103*effort,.097),
      {...noise(782,1759*k,.134*effort,.169,.009),attack:.026,hold:.01}]
  }
  // The incoming hand meets the object at the middle of a handoff.
  const palm=(e.type==='grip.swapped'?.71:1)*weight
  return [noise(718*k,358,.148*palm,.135),noise(grain*1.4,grain*.74,.105*palm,.064,.006),
    tone((toy?255:s.body)*k,(toy?197:s.body*.8)*k,.057*palm,.087,.004),
    tone(ring,ring*.968,.035*palm*(toy?.73:s.dull),.09,.009)]
}

function softBody(e?:Entity){
  return e?.body?.shape==='ball'&&e.tags?.includes('softRound')?e.body:undefined
}

export function cueFor(w:World,e:Fact):Cue|undefined{
  if(e.type.startsWith('badminton.')||e.type.startsWith('racket.')){
    const strike=badmintonCue(w,e)
    if(!strike)return
    const p=e.data?.p as Vec
    if(strike.distance>2.05){
      const ignore=['player',e.subject,...(e.target?[e.target]:[])]
      const blocker=w.physics.cast(w.eye,p,.012,ignore)
      if(blocker&&blocker.distance<strike.distance-.14)Object.assign(strike,placement(w.eye,w.actor.yaw,p,true))
    }
    return strike
  }
  const d=e.data??{},speed=Math.abs(finite(d.speed))
  const seed=(Math.imul(e.id^e.tick,2654435761)>>>0)/4294967296
  const range=.952+seed*.096
  let parts:Pulse[],sole:Sole|undefined,liquid:Liquid|undefined,samples:Sample[]|undefined
  switch(e.type){
    case 'melee.swing':{
      const kick=d.kind==='kick'
      // Cloth and air start before contact. An empty swing ends here.
      parts=[{...noise(kick?910:1510,kick?295:480,kick?.079:.062,kick?.149:.094,kick?.051:.021),attack:kick?.069:.037}]
      break
    }
    case 'melee.blocked':{
      const kick=d.kind==='kick',pitch=range*(kick?.72:1)
      parts=[noise(2260*pitch,540,.108,.035),tone(199*pitch,72,kick?.143:.102,kick?.103:.073)]
      samples=[{group:'palm',gain:kick?.18:.21,speed:pitch}]
      break
    }
    case 'melee.hit':{
      const target=e.target?w.defs.get(e.target):undefined
      const soft=target?.resident||d.response==='recoil',ball=target?.body?.shape==='ball'
      const force=clamp(Math.sqrt(speed/6),.55,1.23)
      if(soft){
        // Differentiate the sharp palm contact, a low body impact and
        // the jacket moving afterwards. Misses get only the air cue.
        const kick=d.kind==='kick',heavy=d.response==='fall'
        const mass=force*(heavy?1.14:d.response==='flinch'?.82:1)
        const pitch=(kick?.78:1)*range
        parts=[noise(1840*pitch,410,.138*force,.037),
          tone(149*pitch,54*pitch,.235*mass,kick?.128:.083,.003),
          noise(401*pitch,119,.115*mass,kick?.118:.074,.009)]
        samples=[{group:'palm',gain:mass*(kick?.34:.41),speed:pitch*.90},
          {group:'cloth',gain:.14*mass,speed:pitch*1.24,delay:.021}]
        break
      }
      const kick=d.kind==='kick',grain=ball?2380:kick?2190:3340
      parts=[noise(grain*range,grain*.27,.134*force,.042),
        tone((ball?189:kick?155:228)*range,kick?57:77,(kick?.23:.19)*force,ball||kick?.122:.089,.004)]
      if(!ball)samples=[{group:'palm',gain:.26*force,speed:range*(kick?.76:1.08)}]
      if(d.response==='topple')parts.push(noise(2650,742,.108,.109,.029))
      break
    }
    case 'ragdoll.started':parts=[{...noise(1110,287,.109,.206),attack:.035}];break
    case 'football.kick':{
      // The ball owns the air resonance, the boot (or glove) the first slap.
      // Saves also emit a scoring fact; only the physical contact is played.
      const trap=d.kind==='stop',glove=d.kind==='save',touch=d.kind==='touch'
      const force=clamp(Math.sqrt(speed/25),.18,1.11)*(trap?.52:touch?.56:1)
      if(!speed||!e.target||!Array.isArray(d.at))return
      const pitch=range*(trap?1.15:glove?.91:1.05-.16*force)
      parts=[tone(176*pitch,84*pitch,.28*force,.096),
        noise((glove?1020:1570)*pitch,340,.16*force,.044,.001)]
      samples=[{group:glove?'palm':'bounce',gain:force*(glove?.35:.31),speed:pitch*.82},
        {group:'cloth',gain:.083*force,speed:range*1.35,delay:.012}]
      break
    }
    case 'football.goal':
      // Short net rustle at the actual crossing. The goal frame and ground
      // impacts have their own independent material sounds.
      parts=[noise(2620,670,.125,.167),noise(1480,420,.074,.136,.092)]
      samples=[{group:'cloth',gain:.19,speed:range*1.145}]
      break
    case 'football.restart':case 'football.whistle':case 'football.finished':{
      // A restart after a sideline/goal kick has already been whistled.
      if(e.type==='football.restart'&&d.kind!=='kickoff')return
      const full=e.type==='football.finished'
      parts=[]
      for(const [delay,len] of full?[[0,.1],[.19,.108],[.41,.345]]:[[0,.16]]){
        parts.push({...tone(2170*range,2010*range,.045,len,delay),attack:.012},
          {...tone(2257*range,2136*range,.029,len,delay),attack:.008},
          noise(3600,2160,.058,len+.034,delay))
      }
      // A refereeing signal must reach both ends of the same pitch.
      return {tick:e.tick,id:e.id,label:e.type,parts,pan:0,distance:9,gain:.6,cutoff:6400,occluded:false}
    }
    case 'tether.fired':case 'tether.missed':{
      if(e.type==='tether.missed'&&Array.isArray(d.at)){
        parts=[noise(2280,689,.075,.156)]
        break
      }
      const flight=clamp(finite(d.ticks,21)/90,.095,.48)
      parts=[tone(299,89,.096,.081),noise(2770,895,.164,.069),noise(1870,4670,.105,flight,.036),
        tone(912*range,2187*range,.016,flight,.039)]
      if(e.type==='tether.missed')parts.push(noise(2950,724,.067,.17,flight))
      break
    }
    case 'tether.attached':parts=[noise(1890,559,.187,.095),tone(226,74,.138,.128),tone(788,504,.032,.19,.008)];break
    case 'tether.released':parts=[tone(269,146,.054,.046),noise(4153,1018,.102,.145),noise(1312,679,.067,.069,.142)];break
    case 'actor.crouched':case 'actor.stood':case 'actor.jumped':{
      if(w.actor.water?.swimming)return
      samples=[{group:'cloth',speed:range*(e.type==='actor.jumped'?1.31:1.04),gain:e.type==='actor.jumped'?.072:.052}]
      parts=[{...noise(1470,477,.044,.224),attack:.032}]
      break
    }
    case 'resident.footstep':case 'actor.footstep':case 'actor.landed':{
      const guest=e.type==='resident.footstep'
      if(guest&&dist(w.eye,point(w,e))>22)return
      if(!guest&&(w.actor.water?.swimming||w.actor.water?.submerged))return
      const surface=material(d.surface),s=sounds[surface],jump=e.type==='actor.landed'
      const gait=clamp(speed/(jump?5:3.25),.13,1.56)
      const k=range*(d.foot==='left'?.987:1.013)
      const wet=clamp(Math.max(finite(d.wet),w.state.weather.covered?0:.4*w.state.weather.wet))
      const depth=finite(d.depth),sport=guest||w.actor.dribble||w.state.badminton
      const weight=(jump?.875:sport?.416:.578)*Math.sqrt(gait)*(depth>.19?.39:1)
      const tap=.016+.028*(1-clamp(speed/5))
      const side=Math.abs(finite(d.lateral)),cut=side>speed*.41||Math.abs(finite(d.turnRate))>2.7
      const style=jump?'run':cut?'cut':finite(d.longitudinal)<-.44?'toe':speed>3.55?'run':'heel'
      // Vary impact and release independently of the evenly spaced strides.
      const hash=Math.imul(e.tick+937,e.id+1597334677)
      const variant=Math.imul(hash^(hash>>>15),0x45d9f3b)>>>29
      sole={style,surface,body:s.body,grain:s.grain,dull:s.dull,index:variant,
        speed:k*clamp(.814+.069*speed,.849,1.182),gain:weight}
      parts=[tone(s.ring*k,s.ring*.982*k,weight*s.dull*.033,s.length,tap)]
      if(depth>0||wet>.03)parts.push(noise(2940,925,wet*(depth>0?.106:.078),.108+clamp(depth)*.13,tap))
      if(depth>.04){
        parts.push(tone(289*k,503,.021,.078,.09))
        liquid={style:'wade',variation:e.id%4,gain:.105+.16*clamp(depth)}
      }
      if(jump)parts.push(noise(294,162,.225*weight,.16,.009))
      const soft=surface==='grass'||surface==='soil'
      const group=surface==='wood'?'boards':soft?surface==='grass'?'grass':'earth':
        surface==='solid'||surface==='stone'||surface==='rubber'||surface==='cloth'?
          jump?'land':style==='run'?'run':'pavement':undefined
      if(group){
        const rate=clamp(.85+.15*sole.speed+(style==='toe'?.064:0)+(range-1),.91,1.139)
        samples=[{group,speed:rate,gain:weight*(soft?.355:jump?.49:surface==='cloth'?.16:surface==='stone'?.512:.44)}]
        if(surface==='wood'&&style==='cut'&&speed>1.3&&variant%3!==0)
          samples.push({group:'pivot',speed:k,gain:weight*.26})
        if(depth>.04||wet>.32)samples.push({group:'splash',speed:1.14*k,gain:depth>.04?.14+.18*clamp(depth):wet*.077})
      }
      break
    }
    case 'actor.turned':parts=[noise(1476*range,620,.116,.182),noise(2660*range,1094,.058,.122,.06)];break
    case 'dribble.released':{
      // Just the palm sliding off the cover. The actual collision below
      // owns the bounce, even if the release never reaches a floor.
      parts=[{...noise(1640*range,642,.061,.104),attack:.014},noise(3310,1370,.034,.07,.013)]
      break
    }
    case 'dribble.caught':{
      const power=clamp(.35+.116*speed,.4,1)
      samples=[{group:'palm',gain:.249*power,speed:range}]
      parts=[noise(1460*range,536,.204*power,.093),tone(186*range,145,.078*power,.09),
        noise(2805,990,.068*power,.076,.011)]
      break
    }
    // A return of the upward velocity is observed one tick after the
    // Rapier contact. Never synthesize a second hit for that state change.
    case 'dribble.bounced':return
    case 'body.impact':{
      const subject=w.defs.get(e.subject),target=e.target?w.defs.get(e.target):undefined
      const rim=target?.ring,ball=subject?.body?.shape==='ball'
      // Rapier can report either dynamic body first. A small rubber ball
      // excites the other surface once, driven by closing speed, not slide.
      const first=softBody(subject),round=first??softBody(target)
      if(round){
        const normal=Math.abs(finite(d.normalSpeed,speed))
        if(normal<.32)return
        const s=soundFor(first?d.otherSurface??target?.body?.surface:d.surface??subject?.body?.surface)
        const hit=clamp(Math.sqrt((normal-.29)/10)*Math.pow((round.mass??.021)/.021,.23),0,1.2)
        const k=range*clamp(roundRadius/round.radius,.73,1.34),touch=hit*(.45+.65*s.dull)
        parts=[
          {...tone(549*k,271*k,.126*touch,.082),attack:.002,hold:.003},
          {...noise(2450*k,848,.136*touch,.048),attack:.0021},
          noise(s.grain*1.37,s.grain*.61,.132*hit,.069,.002),
          tone(s.body*range,s.body*.91,.071*touch,s.length*.74,.004),
          tone(s.ring,s.ring*.973,.066*s.dull*hit,s.length*.69,.003)]
        break
      }
      const floor=material(d.otherSurface),struck=sounds[floor],object=soundFor(d.surface)
      const loose=floor==='soil'||floor==='grass',wood=floor==='wood',stone=floor==='stone'
      const coupling=loose?.54:floor==='cloth'?.41:floor==='rubber'?.74:1
      const power=clamp(.12+Math.sqrt(finite(d.normalSpeed,speed))*.24+.058*Math.log1p(Math.max(0,finite(d.impulse))),.09,1.24)
      if(!rim&&ball&&canDribble(subject)){
        const hard=(.46+.54*struck.dull)*coupling
        if(wood||stone||floor==='solid'||floor==='rubber')
          samples=[{group:wood?'gymball':'bounce',speed:range*(.935+.076*power),gain:power*coupling*.573}]
        // Low cavity pressure, a short skin snap, then the floor's own
        // response. Slightly stagger the onset, keeping a single contact.
        parts=[
          tone(134*range,79*range,(.096+.146*coupling)*power,.207*coupling),
          {...tone(203*range,169*range,.175*power*coupling,.148*coupling,.002),attack:.0014},
          {...noise(1770*range,615,.36*power*coupling,.082),attack:.0016},
          {...noise(4860,1740,(stone?.36:.218)*hard*power,.049),attack:.001},
          tone(struck.body*range,struck.body*.88,(wood?.18:.13)*power*coupling,struck.length,.008),
          tone(struck.ring,struck.ring*.974,.088*struck.dull*power,struck.length,.004)]
        if(loose)parts.push({...noise(struck.grain,struck.grain*.61,.176*power,.179),attack:.015})
        if(wood)parts.push(tone(274*range,262,.083*power,.145,.011))
        break
      }
      const hit=(ball?189:object.body)*range
      parts=[tone(hit,ball?75:hit*.61,.345*power,ball?.152:object.length),
        noise(struck.grain*1.28,struck.grain*.55,.324*power*coupling,.111),
        tone(struck.body*range,struck.body*.89,.146*power*coupling,struck.length,.005),
        tone(object.ring*range,object.ring*.989,object.dull*.126*power,object.length,.007)]
      if(rim)parts.push(tone(591,534,.175*power,.17),tone(970,965,.13*power,.27))
      else parts.push(tone(struck.ring,struck.ring*.987,.119*struck.dull*power,struck.length,.003))
      break
    }
    case 'swim.stroke':{
      const power=clamp(finite(d.power),0,1.21)
      const under=d.mode==='dive',kick=d.mode==='kick',scull=d.mode==='scull'
      const level=power*(under?.143:kick?.092:scull?.139:.257)
      samples=[{group:under?'bubbles':scull||kick?'splash':'pull',gain:level,
        speed:under?range*1.37:kick?1.08*range:scull?.86*range:range,delay:kick?.19:undefined}]
      liquid={style:'stroke',gain:level,variation:e.id%4}
      parts=[{...noise(722,344,level*.46,.48,.012),attack:.046}]
      break
    }
    case 'water.entered':case 'water.exited':{
      const unit=w.defs.get(e.subject),shape=unit?.body
      // Water displacement follows the physical cross-section. A small
      // prop cannot make a rider-sized plunge at the same normal speed.
      const span=shape?.mode==='dynamic'?shape.shape==='ball'?shape.radius*2:Math.min(shape.size[0],shape.size[2]):.62
      const scale=clamp(Math.sqrt(span/.62),.14,1.18)
      const impact=clamp(.11+.024*speed+.038*Math.abs(finite(d.vertical)),.14,.48)*scale
      const plunge=span>.31&&e.type==='water.entered'&&(d.vertical!==undefined&&finite(d.vertical)<-1.32||speed>4.9)
      samples=[{group:plunge?'plunge':'splash',gain:impact*(plunge?1.22:.89),
        speed:range*(e.type==='water.exited'?1.21:1)*(1+.63*(1-scale))}]
      liquid={style:'entry',gain:impact*1.77,variation:e.id%4}
      parts=[{...noise(823,254,impact*.56,.363),attack:.031},
        tone(141,54,impact*.56,.193),tone(418*range,636,impact*.092,.106,.16)]
      break
    }
    case 'dive.started':samples=[{group:'bubbles',speed:range,gain:.256}];parts=[noise(1450,126,.27,.42),tone(319,542,.079,.107,.048),tone(230,472,.052,.17,.136)];break
    case 'dive.ended':samples=[{group:'emerge',speed:range,gain:.252+.032*clamp(finite(d.vertical))}];parts=[noise(374,3810,.235,.36),noise(2860,1120,.147,.277,.124)];break
    case 'ring.scored':parts=[noise(3820,1641,.241,.38),tone(796,789,.058,.17,.09),tone(1056,1056,.062,.28,.18)];break
    case 'camera.captured':parts=shutterParts();break
    case 'scrimmage.launched':case 'scrimmage.reloading':
      // A padded spring and the insert sound at the resident's end of
      // the lane. The shared toy is never played again at the listener.
      parts=toyParts(e,w.society.kit(e.subject),range)
      samples=[{group:'cloth',speed:range*1.24,gain:.075}]
      break
    case 'scrimmage.tagged':{
      // Fabric contact and the short response from the vest. The event
      // is emitted only once when a real active round scores.
      const note=e.target==='player'?647:884
      samples=[{group:'palm',gain:.213,speed:range*1.26},{group:'cloth',gain:.14,speed:range*1.08,delay:.012}]
      parts=[noise(1500,394,.143,.081),tone(169,80,.093,.074),
        tone(note,note,.072,.112,.046),tone(note*1.495,note*1.495,.037,.117,.085)]
      break
    }
    case 'toy.launched':case 'toy.reloading':case 'toy.ejected':case 'toy.seating':case 'toy.reloaded':
      parts=toyParts(e,w.defs.get(e.type==='toy.launched'?e.subject:e.target??''),range);break
    case 'grip.taken':case 'grip.passing':case 'grip.swapped':case 'grip.thrown':case 'grip.released':
      parts=gripParts(e,w.defs.get(e.type==='grip.thrown'?e.subject:e.target??''),range);break
    case 'seat.occupied':case 'seat.vacated':
      samples=[{group:'chair',gain:.093,speed:range,index:e.type==='seat.occupied'?0:1}]
      parts=[noise(1214,539,.112,.24),tone(173,137,.047,.121,.03)];break
    case 'gate.opening':case 'gate.closing':{
      const slide=w.defs.get(e.subject)?.slide
      const duration=clamp(slide?.seconds??.77,.08,3)
      if(slide&&'hinge'in slide){
        samples=[{group:'unlatch',gain:.123,speed:range*clamp(.66/duration,.87,1.38)}]
      }
      parts=[noise(543,407,.159,duration),tone(135,154,.037,duration*.86)]
      break
    }
    case 'gate.opened':case 'gate.closed':parts=[tone(125,59,.164,.127),noise(911,633,.171,.082,.004)];break
    case 'vehicle.bell':{
      // The parked locator chirps on the two indicator flashes. The
      // rider's handlebar bell has one strike and a longer metal decay.
      if(w.defs.get(e.subject)?.ride?.cabin){
        const remote=d.remote===true,heavy=w.defs.get(e.subject)!.ride!.wheelbase>3.45
        // Independent beating reeds. A parked locator has a short,
        // double chirp. A seated driver hears one sustained horn.
        const fundamental=heavy?323:402
        parts=(remote?[0,.33]:[0]).flatMap(delay=>[fundamental,fundamental*1.254].flatMap((f,i)=>
          [1,2,3,4,5].map(h=>({...tone(f*h*.986,f*h,[0,.081,.049,.034,.012,.008][h]*(remote?.6:1),
            remote?.129:.356,delay+i*.012),attack:.019,hold:remote?.05:.205}))))
      }else if(d.remote===true){
        parts=[0,.367].flatMap(delay=>[
          {...tone(1432,1418,.147,.151,delay),hold:.042},
          {...tone(2148,2112,.049,.139,delay+.002),hold:.032},
          noise(2157,552,.055,.064,delay)])
      }else if(w.defs.get(e.subject)?.ride?.pedals){
        // Mechanical thumb striker. Inharmonic modes and a soft beat from
        // the two close fundamentals let the brass decay after one attack.
        samples=[{group:'bell',gain:.322,speed:range}]
        const f=1567*(1+(range-1)*.076)
        parts=[{...noise(2840,970,.169,.052),attack:.001},
          {...tone(f,f-.8,.119,1.34,.002),attack:.0014,hold:.012},
          {...tone(f+5.4,f+4.7,.072,1.07,.0032),attack:.0019},
          {...tone(3047,3045,.052,.65,.002),attack:.0018},
          {...tone(4168,4160,.027,.36,.004),attack:.0012},
          tone(697,422,.037,.059)]
      }else parts=[tone(1262,1251,.209,.71),tone(1886,1876,.082,.53,.006),
        tone(2543,2529,.043,.38,.003),noise(2260,710,.089,.096)]
      break
    }
    case 'vehicle.door.opening':{
      const large=(w.defs.get(e.subject)?.ride?.wheelbase??0)>3.45
      if(!large)samples=[{group:'unlatch',gain:.255,speed:range}]
      parts=[tone(213,115,.083,.084),noise(1212,424,.142,.059),tone(78,63,.077,.173,.02)]
      if(large)parts.push(noise(2150,1034,.097,.34,.021),{...tone(337,465,.016,.237,.025),attack:.053})
      else parts.push(noise(360,220,.067,.17,.033))
      break
    }
    case 'vehicle.door.latched':
      samples=[{group:'close',gain:.423,speed:(w.defs.get(e.subject)?.ride?.wheelbase??0)>3.45?.86:range}]
      parts=[tone(118,59,.148,.153),noise(374,224,.265,.226),tone(75,53,.106,.214,.009),noise(1622,1194,.14,.041,.031)]
      break
    case 'vehicle.shifted':
      if(!d.from||!d.gear||w.defs.get(e.subject)?.ride?.cabin?.electricReduction)return
      parts=[noise(206,127,.102,.179),tone(106,55,.049,.144)]
      break
    case 'vehicle.clattered':{
      const m=clamp(finite(d.mass,42),10,146),hit=clamp(Math.sqrt(finite(d.impulse)/m)*.83)
      const k=range*Math.pow(46/m,.16),s=sounds[material(d.surface)]
      const metal=hit*(d.surface==='grass'||d.surface==='soil'?.41:.96)
      parts=[noise(s.grain*1.22,s.grain*.42,.267*hit,.165),tone(155*k,83*k,.18*hit,.175,.003),
        tone(628*k,621*k,.05*metal,.234,.01),noise(4305*k,1798*k,.123*metal,.095,.028),
        noise(2928*k,954*k,.086*metal,.089,.078),tone(1382*k,1347*k,.023*metal,.14,.109)]
      break
    }
    case 'vehicle.righting':
      parts=[noise(734,529,.029,.208,.015),noise(526,216,.024,.27,.13)]
      break
    case 'vehicle.righted':
      samples=[{group:'stand',index:2,speed:range,gain:.243}]
      parts=[tone(208,134,.067,.082),noise(1536,826,.122,.086,.02),tone(778,723,.017,.175,.046)]
      break
    case 'vehicle.impact':case 'vehicle.scraped':{
      // The closing velocity excites the panel. Travel along the obstacle
      // drives the roughness. Keep one event per onset, not one per tick.
      const hit=e.type==='vehicle.impact',normal=Math.abs(finite(d.normalSpeed,hit?speed:speed*.24))
      const slide=Math.sqrt(Math.max(0,speed*speed-normal*normal))
      const surface=material(d.otherSurface),other=sounds[surface]
      const tyre=d.surface==='rubber',soft=surface==='grass'||surface==='soil'||surface==='cloth'
      const unit=w.defs.get(e.subject),shell=!!unit?.ride?.cabin
      const mass=clamp(finite(unit?.body?.mass,shell?900:44),12,13500)
      const note=(tyre?97:shell?94:152)*range*(shell?Math.pow(900/mass,.16):Math.pow(44/mass,.12))
      const coupling=(tyre?.67:1)*(soft?.57:surface==='rubber'?.72:1)
      const power=clamp(Math.sqrt(normal*.119),0,1.14)*coupling
      const grain=other.grain*range*(tyre?.68:1)
      const speedFactor=clamp(.68+slide*.075,.68,1.54)
      const scrape=clamp(Math.sqrt(slide*.127))*clamp(.18+power*.94)*coupling
      parts=[]
      if(hit){
        // A shallow grounding is dull. Do not turn an unknown support
        // or a missing witness into a sharp metallic strike.
        const thump=Math.max(power,.20*clamp(speed/5))
        parts.push(
          {...noise(grain*1.28,grain*.34,.346*thump,.135),attack:.0023},
          tone(note*1.12,note*.69,.26*thump,tyre?.122:.207,.003),
          tone(other.body*range,other.body*.89,.138*power,.039+other.length*.68,.005),
          {...noise(551,186,.209*thump,.226,.012),attack:.009},
          tone(other.ring*range,other.ring*.98,.127*power*other.dull,other.length,.007))
        if(shell&&!tyre)parts.push(noise(1725*range,792,.081*power,.117,.049))
      }else{
        const life=.125+.151*clamp(slide/8)+.045*seed
        parts.push(
          {...noise(grain*speedFactor*1.42,grain*.71,.206*scrape,life),attack:.005,hold:.019},
          {...noise(grain*.58,grain*.32,.187*scrape,life*.82,.018),attack:.018},
          tone(note*1.31,note*.87,.112*power,.132,.002),
          {...noise(grain*speedFactor*.88,grain*.51,.169*scrape,life*.74,life*.31),attack:.013,q:1.08},
          tone(other.ring*range,other.ring*.96,.083*other.dull*power,other.length,.014))
        if(tyre)parts.push({...noise(830*speedFactor,625,.168*scrape,life*.78,.012),attack:.016,q:3.8})
      }
      break
    }
    case 'vehicle.mounted':case 'vehicle.dismounted':
      if(e.target&&w.defs.get(e.target)?.ride?.cart){
        parts=[tone(425,245,.066,.042),tone(790,565,.039,.015)]
      }else if(e.target&&w.defs.get(e.target)?.ride?.cabin){
        if(e.type==='vehicle.dismounted')return
        parts=[noise(421,157,.102,.303),tone(83,117,.044,.24),tone(133,83,.05,.28,.13)]
      }else{
        samples=[{group:'stand',gain:.172,speed:range,index:e.type==='vehicle.mounted'?0:1}]
        parts=[noise(575,160,.176,.164),tone(117,78,.105,.156,.028)]
      }
      break
    case 'activity.completed':parts=[523,659,784,1046].map((f,i)=>tone(f,f,.136,.36,i*.1));break
    default:return
  }
  const scene=mix(w,e)
  if(!scene)return
  if(e.type==='grip.swapped'&&(d.hand==='left'||d.hand==='right'))scene.pan=scene.pan*.84+(d.hand==='left'?-.09:.09)
  if(e.type==='actor.footstep')scene.pan=clamp(scene.pan*(scene.distance<2?.57:1)+(d.foot==='left'?-.022:.022),-.94,.94)
  return {tick:e.tick,id:e.id,label:e.type,...scene,parts,...(sole?{sole}:{}),...(liquid?{liquid}:{}),...(samples?{samples}:{})}
}

export function ambience(w:World,field?:Surroundings):Bed{
  const a=w.actor,s=w.state,m=s.weather
  const wet=a.water,inside=m.covered,under=!!wet?.submerged
  const dusk=.5+.5*Math.cos((s.hour-1)*Math.PI/12)
  const wind=(.028+.021*m.cloud+.012*(field?.day??1-dusk))*(inside?.22:1)
  const current=wet?clamp(.18+Math.hypot(...a.v)*.24):0
  // A released vehicle continues to roll and recede on its own. A rider's
  // motor remains centred even if the camera is glancing over a shoulder.
  const aboard=a.seated&&s.vehicles[a.seated.host]?.service?a.seated.host:null
  let active=a.riding??aboard,nearest=20
  if(!active)for(const id in s.vehicles)if(s.vehicles[id].coast){
    const distance=dist(a.p,w.position(id))
    if(distance<nearest){nearest=distance;active=id}
  }
  const v=active?s.vehicles[active]:null
  const speed=v?Math.abs(v.speed):0
  const spec=active?w.defs.get(active)?.ride:undefined,air=v?.axles?.air??0
  let scene:PointMix|null=null,surfaceWet=wet?1:inside?0:m.wet
  if(active&&v&&spec&&active!==a.riding&&!aboard){
    const at=w.position(active),base=vehicleFoot(at,spec,v.yaw,v.pitch,v.roll)
    const ear=w.eye,source=vadd(base,[0,Math.max(.45,spec.wheelRadius),0])
    const obstacle=nearest>1.6?w.physics.cast(ear,source,.01,['player',active]):null
    scene=placement(ear,a.yaw,source,!!obstacle&&obstacle.distance<dist(ear,source)-.16)
    surfaceWet=w.physics.waterAt(base)?1:m.wet&&!w.physics.roof(base)?m.wet:0
  }
  const tyre=clamp(speed*.108)*(air===3?0:air?.62:1)
  // Vehicle.side is the mounting side (+/-1), not a slip velocity. Estimate
  // tyre scrub only from steering demand and speed, or explicit braking.
  const lateral=spec&&v?speed*speed*Math.abs(rollingArc(spec,v.steer,v.roll).curvature):0
  const scrub=!spec?.cabin&&(air&1)?0:clamp((lateral-2.6)*.23)*.39+clamp(Math.abs(v?.steerRate??0)*speed*.044)*.22
  const turns=speed/(2*Math.PI*Math.max(.025,spec?.wheelRadius??.19))
  const rear=(air&2)===0
  let load=v?.service?v.service.brake?0:Math.abs(v.service.throttle):a.riding&&!a.motion.brake?clamp(Math.abs(a.motion.forward)):0,retard=0
  if(a.riding&&v&&spec&&!spec.cabin&&!spec.cart&&!spec.pedals){
    // Reverse input first retards the hub, then drives backwards. The
    // wheel keeps turning when airborne but does no work on the road.
    const target=driveTarget(spec,a.motion)
    if(!rear||!speed||!target)load=0
    else if(v.speed*target<0||Math.abs(target)<speed){
      load=0
      retard=clamp((speed-Math.sign(v.speed)*target)/.8)
    }
  }
  // Rolling off a thumb throttle unloads the motor without engaging the
  // friction brakes. Only a counter-command uses the hard stop response.
  const opposing=v&&v.speed*a.motion.forward<-.035
  const skid=tyre*(a.riding&&a.motion.brake?1:Math.max(scrub,opposing?.34*retard:0))
  const driving=a.riding&&v&&v.speed>0&&a.motion.forward>0&&!a.motion.brake&&rear
  const direction=v&&v.speed<0?-1:driving?1:0
  const pedals=spec?.pedals?{crank:direction*turns/spec.pedals.ratio,
    hub:direction?0:turns,rear,ground:air===0}:undefined
  const rpm=pedals||spec?.cart?0:clamp(speed/16)
  const shaft:MotorBed|undefined=spec?.cabin&&v?.engine?{rpm:v.engine.rpm,gear:v.engine.gear,load:v.engine.load,
    heavy:spec.wheelbase>3.45,inside:a.riding===active||!!aboard,...(spec.cabin.electricReduction?{electric:true}:{})}:undefined
  const rolling:Rolling|undefined=active?{
    turns,load,...spec?.cart&&{cart:true as const},coast:!a.riding&&!aboard,...(retard?{retard}:{}),...(pedals?{pedals}:{}),...(shaft?{shaft}:{}),
    wind:a.riding&&!spec?.cabin?clamp((speed-1.2)/11)**1.43:0,
    wet:surfaceWet,...(scene?{cutoff:scene.cutoff}:{})}:undefined
  const motion=clamp((a.riding?speed:Math.hypot(a.v[0],a.v[2]))/6)
  const flight=a.flight&&!under?clamp((Math.hypot(...a.v)-4)/18)**1.34:0
  return {tick:s.tick,inside,under,...(wet?.swimming?{swimming:true as const}:{}),wind,...(flight?{flight}:{}),rain:m.rain,current,rpm,speed,tyre,skid,field,rolling,
    bearing:a.yaw,motion,
    pan:scene?.pan??0,vehicle:scene?.gain??1}
}

const shutterParts=()=>[noise(6400,2340,.14,.032),tone(373,189,.057,.023),noise(3610,2100,.13,.039,.069),tone(534,228,.05,.049,.082)]
// A personal print must not trigger an in-world camera mission.
export function portraitShutter():Cue{
  return {...click(),label:'studio',gain:.76,parts:shutterParts()}
}

export function click():Cue{
  return {tick:0,id:0,label:'ui',distance:0,gain:1,cutoff:13500,pan:0,occluded:false,
    parts:[tone(668,452,.067,.065)]}
}
