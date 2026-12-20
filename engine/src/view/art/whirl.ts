// SPDX-License-Identifier: MIT
import * as T from 'three'
import {parts,shell,type Corner} from './moulding'
import {tooling,bumper,paddle} from './sport'
import {palmRest} from './sportGrip'

const pi=Math.PI,tau=2*pi
const citrus=0xff681b,apricot=0xff9737,ice=0xe5eeeb,ink=0x405362
const midnight=0x202d3a,lime=0xdaee45,turquoise=0x8db4c7,edge=0x647d8f
type Kit=ReturnType<typeof parts>

// A rolled return makes the walls of the eight openings visible from
// both sides. No transparent screen or painted substitutes for the balls.
function lathe(profile:number[][],steps=36){
  return new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),steps).rotateZ(-pi/2)
}
function cassette(tint:number){
  const hub=parts(),wheel=parts()
  // The handle remains steady in the palm while the ring advances.
  hub.disc([-27,26,-3],17.7,86,midnight,'satin','x')
  hub.disc([19,26,-3],12,12,apricot,'gloss','x')
  hub.disc([-46,26,-3],26,33,ink,'gloss','x',20)
  hub.disc([-67,26,-3],33,13,edge,'gloss','x',29)
  hub.disc([-72,26,-3],27,5,ink,'satin','x')
  hub.ring([-73.2,26,-3],22.5,1.55,citrus,'gloss','x')
  hub.disc([-72.79,26,-3],18.6,4.5,midnight,'gloss','x')
  for(let i=0;i<4;i++){
    const a=i*tau/4
    hub.box([-75,26+Math.cos(a)*10,-3+Math.sin(a)*10],[1.7,9,3.3],.4,tint,'satin',[a+.63,0,0])
  }
  hub.ring([-63,26,-3],31,2.3,midnight,'satin','x')
  hub.ring([-58,26,-3],24.8,1.7,tint,'gloss','x')
  for(let i=0;i<18;i++){
    const a=tau*i/18
    hub.box([-68,26+31*Math.cos(a),-3+31*Math.sin(a)],[8,3.7,4.7],1.3,ink,'satin',[a,0,0])
  }
  const insert=hub.build()
  insert.name='Insert'
  // The 37 mm foam balls sit on a 52.82 mm radius. The openings taper
  // only outside the equator. Their rims travel with the rotating index.
  wheel.put(lathe([[-16,29],[-13,31],[13,31],[16,29],[16,18],[-16,18],[-16,29]]),ink)
  wheel.put(lathe([[-19.4,74],[-18,76],[-15,77.7],[15,77.7],[18,76],[19.4,74],
    [18,72.5],[-18,72.5],[-19.4,74]],64),ink,'satin')
  for(const s of [-1,1]){
    wheel.ring([s*16,0,0],28,2,turquoise,'gloss','x')
    wheel.put(lathe([[18.1,75.5],[18.64,75.47],[19.48,74.1],[19.4,73.7]],64)
      .rotateY(s<0?pi:0),edge)
  }
  for(let i=0;i<8;i++){
    const a=i*tau/8,y=Math.cos(a)*52.82,z=Math.sin(a)*52.82
    wheel.put(lathe([[-16,18.6],[-14,20.1],[14,20.1],[16,18.6],[16,15.9],
      [11,16.35],[6,18.7],[0,19.65],[-6,18.7],[-11,16.35],[-16,15.9],[-16,18.6]],20)
      .translate(0,y,z),ink)
    const vane:Corner[]=[[-4.5,29],[4.5,29],[1,47],[1.2,55],[10,74],[-10,74],[-1.2,55],[-1,47]]
    wheel.put(shell(vane,-15,15,.72).rotateX(a+pi/8),midnight,'satin')
    for(const s of [-1,1]){
      wheel.put(lathe([[0,18.9],[.85,18.45],[.85,16],[0,15.55]],20)
        .rotateY(s<0?pi:0).translate(16*s,y,z),i%2?edge:turquoise,'satin')
      const c=Math.cos(a+pi/8),sn=Math.sin(a+pi/8)
      wheel.patch([[62,-2],[62,2],[71,3],[71,-3]].map(([l,w])=>[s*15.32,l*c-w*sn,l*sn+w*c]),
        [s,0,0],i%2?apricot:ice,'gloss')
    }
  }
  // Rolled cartridge face with eight through windows. The coloured
  // segments below are the actual stored rounds, never a painted fill.
  const plate=new T.Shape()
  plate.absarc(0,0,76,0,tau,false)
  const keyway=new T.Path()
  keyway.absarc(0,0,26,0,tau,true)
  plate.holes.push(keyway)
  for(let i=0;i<8;i++){
    const a=tau*i/8
    const p=new T.Path()
    p.absarc(Math.sin(a)*52.82,Math.cos(a)*52.82,13.75,0,tau,true)
    plate.holes.push(p)
  }
  const cover=new T.ExtrudeGeometry(plate,{depth:2.3,bevelSegments:1,bevelSize:1.15,bevelThickness:.88,curveSegments:12})
  wheel.put(cover.rotateY(-pi/2).translate(-20,0,0),ink)
  for(let i=0;i<8;i++){
    const a=tau*(i+.5)/8,y=Math.cos(a),z=Math.sin(a)
    wheel.box([-23.6,59*y,59*z],[2.2,20,3.3],.82,i%2?edge:tint,'satin',[a,0,0])
    wheel.disc([-23.5,41*y,41*z],2.2,1.5,midnight,'satin','x')
  }
  wheel.ring([-22.3,0,0],74.7,1.8,edge,'metal','x')
  const rotor=wheel.build()
  rotor.name='Carousel'
  rotor.position.set(0,26,-3)
  insert.add(rotor)
  return insert
}

// The fixed high bridge clears the moving carrier. Keep the loading
// face at -X free so the other palm can draw the entire insert out.
function bridge(kit:Kit,tint:number){
  const {slab,cheeks,legend,pin,sights}=tooling(kit),{box}=kit
  slab([[-139,76,3],[-139,104,4],[-119,116,4],[135,116,4],[151,97,3],[151,62,4],
    [80,65,6],[61,84,6],[29,105,5],[-35,105,4],[-70,82,4],[-80,68,3]],-34,34,3.4,ink)
  cheeks([[-112,53,3],[-112,107,3],[-101,112,3],[137,112,4],[145,99,2],
    [145,60,2],[65,60,4],[43,75,4],[-43,75,4],[-69,54,4]],30,38.4,2.6,tint,'gloss')
  cheeks([[-102,60,4],[-88,92,4],[-44,96,3],[64,96,3],[91,74,3],[80,60,2],
    [62,63,1],[43,73,2],[-54,73,2],[-69,61,2]],34,39,1.7,midnight)
  legend('WHIRL',39.5,79,0,12.3,ice)
  pin(38.65,101,-65);pin(38.65,101,66)
  for(const s of [-1,1]){
    box([s*38.7,103,0],[1.75,3.5,95],.77,ice)
    box([s*39,103,-51],[2.2,3.6,7],.86,lime)
  }
  // Reinforced opposite cheek. Open the lower half to show the remaining
  // soft rounds and the index ring from the carrying side as well.
  slab([[-79,70,3],[-53,61,3],[55,61,3],[81,68,3],[85,27,3],[57,11,6],
    [-62,11,5],[-84,27,4]],27,35,2.1,ink)
  slab([[-82,68,3],[-59,76,3],[42,76,4],[77,62,3],[77,37,4],[61,22,3],[-59,22,3],[-82,42,3]],33,38,2.3,tint)
  for(let i=-3;i<=3;i++){
    const z=16*i
    slab([[z-9,35,2],[z+1,58,2],[z+9,58,2],[z-1,35,2]],37.5,39,1,midnight)
  }
  box([0,116,-2],[32,5,207],1.85,midnight)
  for(let i=0;i<12;i++)box([0,119,-112+i*12],[37,6,7.5],1.2,edge)
  for(const s of [-1,1])box([s*16,118,60],[3.2,2.5,75],.85,tint,'gloss')
  box([0,117.2,122],[42,7,43],1.9,ink)
  sights(-243,123,120,lime)
}

// A split fore-end with a coloured shell and a lower flexible pad,
// centred on the left-hand socket. The contact lies at the rear step.
function fore(kit:Kit,tint:number){
  const {box,disc,ring}=kit,{slab,cheeks,legend,pin}=tooling(kit)
  bumper(kit,-344,35,20.5)
  disc([0,35,-287],24,56,ink,'satin')
  for(const z of [-303,-294,-285])ring([0,35,z],24.5,2.25,edge,'satin')
  disc([0,35,-273],31,12,citrus,'gloss')
  slab([[-274,6,4],[-274,77,4],[-259,91,3],[-143,91,2],[-124,103,2],[-73,104,3],
    [-66,83,2],[-84,55,3],[-84,4,4],[-113,-5,2],[-257,-5,3]],-34,34,4.8,ink)
  slab([[-273,53,3],[-273,83,2],[-260,88,4],[-229,88,3],[-223,104,4],[-129,104,4],
    [-114,114,3],[-98,114,3],[-107,75,2],[-127,75,2],[-140,59,3]],-28,28,3,edge)
  // Stepped leading bridge and a protected mark on top.
  slab([[-259,83,2],[-256,118,3],[-229,118,3],[-216,92,3],[-217,80,3]],-18,18,3.1,ink)
  cheeks([[-256,94,2],[-254,117,2],[-249,117,2],[-248,91,2]],15,19,1.45,citrus,'gloss')
  box([0,109,-173],[28,13,93],2.1,midnight)
  for(let i=0;i<8;i++)box([0,116,-213+i*11.85],[35,6,7.6],1.4,edge)
  const skin:Corner[]=[[-271,23,3],[-271,78,3],[-257,87,3],[-150,87,3],[-133,102,3],[-99,102,2],
    [-79,78,4],[-93,44,3],[-98,22,3],[-239,22,3],[-247,14,2],[-260,14,2]]
  cheeks(skin,30,39,3.8,tint,'gloss')
  cheeks([[-259,49,2],[-246,78,2],[-152,78,2],[-139,71,3],[-153,49,2]],38,40.5,1.1,ink)
  for(let i=0;i<6;i++){
    const z=-253+i*16.2
    cheeks([[z,52,2],[z+10.5,75,2],[z+20,75,2],[z+9,52,2]],39.8,41.5,.78,midnight)
    cheeks([[z+1,52],[z+11,75],[z+13,75],[z+3,52]],41,41.88,.39,edge,'metal')
  }
  cheeks([[-246,33,2],[-244,38,2],[-154,38,2],[-160,33,2]],38.6,40.4,.56,ice)
  cheeks([[-160,33],[-154,38],[-138,38],[-144,33]],38.7,40.5,.7,lime)
  cheeks([[-153,77,2],[-129,98,2],[-111,98,2],[-133,77,2]],37.9,40,1.1,ice)
  legend('08',39.62,51,-119,16,ice)
  pin(39.3,36,-260,2.8);pin(39.15,34,-110,2.75)
  // Resistive grip. Ribs terminate before the registered contact and
  // lower lip, rather than cutting through the actor's fingers.
  slab([[-240,13,4],[-100,12,4],[-85,3,3],[-85,-35,4],[-95,-44,4],[-125,-43,4],
    [-139,-30,5],[-217,-30,5],[-230,-39,3],[-243,-38,4]],-26,22,5.35,midnight,'tread')
  cheeks([[-244,14,3],[-105,14,3],[-99,-1,3],[-124,-24,2],[-218,-24,3],[-231,-34,3],[-243,-34,4]],20,32,3.2,edge)
  for(let i=0;i<11;i++){
    const z=-227+i*9.3
    cheeks([[z,-21,1],[z-5,10,1],[z+1,10,1],[z+6,-21,1]],30,35,1.25,ink,'tread')
    box([0,-30,z+5],[44,5,6.75],1.9,ink)
  }
  cheeks([[-242,15,1],[-106,15,1],[-109,10,1],[-242,10,1]],31,34,1.1,apricot,'gloss')
}

function butt(kit:Kit,tint:number){
  const {box}=kit,{slab,cheeks,pin}=tooling(kit)
  // Single continuous beam inside an open, low shoulder support.
  slab([[155,44,2],[155,86,3],[315,86,3],[329,80,3],[333,59,4],[323,48,3],
    [274,46,3],[259,37,2],[185,37,3]],-21,21,4,ink)
  slab([[210,75,3],[223,91,4],[303,91,3],[328,77,3],[329,60,3],[235,66,3]],-27,27,4.7,edge,'tread')
  cheeks([[220,54,3],[225,76,3],[311,76,3],[325,63,4],[324,50,4],[274,51,2],[256,42,3],[231,42,3]],19,29,2.2,midnight)
  cheeks([[231,55,1],[243,69,2],[307,69,3],[313,63,1],[252,63,2],[245,55,1]],28,30.4,.83,tint)
  slab([[156,28,5],[174,17,4],[242,-25,4],[301,-25,4],[293,49,4],[324,67,3],[329,-45,5],
    [240,-45,5],[164,1,5]],-19,19,3.68,ink)
  cheeks([[178,8,3],[182,5,2],[245,-34,3],[297,-34,2],[297,-38,2],[241,-38,3]],18.4,21,1.1,edge)
  slab([[312,84,3],[333,81,3],[341,67,4],[339,-43,5],[329,-56,4],[306,-56,3],[301,-43,3]],-26,26,4.8,midnight,'tread')
  for(let i=0;i<11;i++)box([0,66-10.5*i,339+i*.077],[45,5.5,6.1],2.25,edge,'tread')
  cheeks([[311,47,2],[319,47,2],[314,-42,2],[305,-42,2]],24.7,27,1.02,tint)
  pin(28.7,59,224);pin(26,-36,325)
}

function receiver(kit:Kit,tint:number){
  const {slab,cheeks,legend,pin,gauge}=tooling(kit),{box}=kit
  slab([[81,-7,3],[78,48,4],[65,86,3],[95,101,3],[150,100,4],[187,81,4],
    [188,20,4],[163,-2,4],[153,-11,4],[122,-11,4],[113,-6,2]],-34,34,4,ink)
  cheeks([[78,42,3],[87,90,4],[149,91,4],[180,77,4],[180,39,4],[148,29,3],[99,29,4]],28,40,3.1,tint,'gloss')
  cheeks([[90,45,3],[98,79,2],[155,79,2],[174,69,3],[174,45,2]],39,41,1,midnight)
  legend('SPORT',41.25,62,133,10.6,ice)
  cheeks([[85,20,2],[153,20,2],[173,26,3],[169,13,2],[137,5,4],[91,5,4]],31.5,36,2,edge)
  for(const s of [-1,1]){
    box([s*36,12,153],[4,8,27],1.95,midnight)
    box([s*38,11,143],[3.5,6,12],1.72,citrus,'gloss')
    box([s*40,78,137],[2.6,3,50],1.12,lime)
  }
  pin(36,12,102);pin(40,37,154,2.45);pin(38.8,104,103)
  palmRest(kit,135,ink)
  // Finger bow returns to the neck of the grip just below the button.
  slab([[62,-10,3],[78,-4,2],[80,-38,3],[87,-48,3],[112,-48,3],[120,-40,2],
    [131,-43,2],[124,-56,2],[82,-57,5],[69,-45,3],[64,-28,2]],-12,12,3,midnight)
  slab([[106,2,3],[160,2,5],[148,-30,4],[115,-34,3],[108,-21,2]],-23,23,3.4,ink)
  pin(23,-20,131,3.7)
  slab([[122,-111,3],[167,-111,4],[179,-126,3],[174,-134,3],[130,-136,5],[122,-128,4]],
    -22,22,4,ink)
  cheeks([[126,-118,2],[169,-118,2],[174,-125,2],[129,-125,2]],21.5,23.5,.91,tint)
  return gauge(8,41.5,52,133,119,67,8)
}

export function whirl(color?:string){
  const tint=new T.Color(color??'#0ab4ac').getHex(),kit=parts(true)
  fore(kit,tint);bridge(kit,tint);butt(kit,tint)
  const meter=receiver(kit,tint)
  const body=kit.build()
  body.add(paddle(90),meter,cassette(tint))
  return body
}
