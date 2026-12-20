// SPDX-License-Identifier: MIT
import * as T from 'three'
import {parts,type Corner} from './moulding'
import {tooling,bumper,paddle} from './sport'
import {palmRest,shortInsert} from './sportGrip'

const graphite=0x405164,edge=0x657c8e,night=0x212d3b,alloy=0x90a2af
const chalk=0xe4ece8,apricot=0xff6c1c

// Each side of the short sport shell is read at three distances. The
// outline and thumb bridge carry at arm's length, then the serrations,
// then the small stamped legends. Only the soft slide moves on discharge.
function carriage(color:number,trim:number){
  const kit=parts(true),{box,patch}=kit
  const {slab,cheeks,legend,pin,sights}=tooling(kit)
  const profile:Corner[]=[[-174,22,4],[-174,58,4],[-163,70,4],[-128,70,2],[-123,74,2],
    [108,74,3],[127,66,5],[130,51,4],[130,26,3],[123,22,3]]
  slab(profile,-31,31,4.2,graphite)
  // Broad clipped shoulders and recessed top channel.
  slab([[-167,56,3],[-157,72,3],[-123,77,2],[108,77,2],[126,67,3],[126,55,3]],-23,23,4,edge)
  box([0,75,-20],[35,4,240],1.6,graphite)
  for(const s of [-1,1]){
    box([s*19,76,-18],[1.9,1.7,232],.75,alloy,'metal')
    box([s*30,22.7,-19],[2,2.3,276],.71,night)
  }
  cheeks([[-171,24,2],[-171,54,3],[-156,66,3],[-94,66,2],[-88,70,2],[113,70,4],
    [129,60,3],[129,25,2],[117,24,2]],23,33.5,2.5,color,'gloss')
  // A single dark pocket runs under both rows of rubber slide grooves.
  cheeks([[32,28,3],[45,65,3],[115,65,3],[124,58,3],[124,28,3]],30,34.5,2,night)
  for(let i=0;i<9;i++){
    const z=37+i*8.3
    cheeks([[z,28,1],[z+12,64,1],[z+17,64,1],[z+5,28,1]],33.2,36.5,.93,i===0?trim:edge,'satin')
  }
  const inlay:Corner[]=[[-150,34,3],[-139,61,2],[-87,61,2],[-82,57,2],[-82,34,2]]
  cheeks(inlay,32,34.2,.9,graphite)
  for(let i=0;i<4;i++){
    const z=-143+i*13.2
    cheeks([[z,37,2],[z+7.6,58,2],[z+15,58,1],[z+7.4,37,1]],34,35,.45,night)
    cheeks([[z,37,1],[z+7.6,58,1],[z+9,58,1],[z+1.3,37,1]],34.9,35.4,.18,alloy,'metal')
  }
  cheeks([[-163,28,1],[-160,32,1],[-82,32,1],[-77,28,1]],33.2,34.1,.3,trim)
  legend('ALTO',33.8,42,-37,14,0xffffff)
  legend('06',33.86,42,3,10,trim)
  for(const s of [-1,1]){
    const x=s*33.76
    patch([[x,36,-66],[x,36,18],[x,37,20],[x,37,-66]],[s,0,0],0x16354d)
    box([s*32.3,41,121],[5.2,16,5],1.5,night)
  }
  pin(33.6,44,-160,2.8);pin(33.6,35,24,2.35)
  // Back cap and the actual opening between the sight tabs.
  box([0,44,130],[49,37,6],2.8,night)
  box([0,45,133],[40,28,3],1.4,edge,'tread')
  for(let i=0;i<4;i++)box([0,36+i*5.7,134.7],[30,2.7,1.75],.78,i===3?color:graphite)
  sights(-138,93,77,trim)
  // Recessed deck plates break the long reflection in the player's view.
  box([0,77.1,-67],[26,3.2,73],1.15,night)
  box([0,78.3,-66],[20.5,1.7,60],.78,edge,'metal')
  for(let i=0;i<3;i++)box([0,79.4,-84+i*5],[17,1,2.85],.4,i===0?trim:graphite)
  for(const s of [-1,1])box([s*18,77.1,28],[2.7,2,93],.8,color,'gloss')
  const meter=tooling(kit).gauge(6,34.1,31,-27,79.3,31,7.45)
  const slide=kit.build()
  slide.add(meter)
  slide.name='SoftSlide'
  return slide
}

export function alto(color?:string){
  const tint=new T.Color(color??'#1284ef'),warm=tint.r>tint.b
  const paint=tint.getHex(),trim=warm?0x7cece4:0xdfef54,lower=warm?0x96452b:0x2d5880
  const kit=parts(true),{box,disc}=kit,{slab,cheeks,legend,pin}=tooling(kit)
  bumper(kit,-207,23,24.3)
  // Remains fixed in the frame as the coloured cover returns.
  slab([[-177,4,3],[-177,45,4],[-161,54,5],[-124,54,3],[-124,6,2]],-30,30,3,night)
  slab([[-173,-8,4],[-170,21,4],[118,21,4],[127,5,5],[118,0,3],
    [87,-1,5],[73,-16,5],[38,-15,6],[20,-7,3],[-47,-7,4],[-61,-14,4],[-160,-14,4]],-30.5,30.5,3.9,graphite)
  cheeks([[-172,-4,3],[-165,17,3],[-50,17,2],[-43,5,3],[-59,-8,3],[-160,-8,2]],26,32,2.4,lower)
  // Shallow ribbed lower bumper, with a visible step at the front.
  box([0,-12,-107],[41,10,111],2.8,night)
  for(let i=0;i<9;i++)box([0,-17,-154+i*11.8],[47,7,8.5],1.6,graphite)
  for(const s of [-1,1]){
    box([s*32,9,-105],[1.25,2,92],.58,edge)
    box([s*32,5.1,-117],[1.25,1.18,67],.48,edge)
    disc([s*31,4,11],8,4,night,'satin','x')
    disc([s*33.1,4,11],5.25,1.6,alloy,'metal','x')
    box([s*34,4,11],[1,1.5,6],0,graphite,'satin',[.45,0,0])
    box([s*31,7,70],[5.7,12,35],2.4,night)
    for(let i=0;i<6;i++)box([s*34,7,57+4.8*i],[1.5,8,2.5],.73,edge)
    box([s*31.1,7,43],[2.7,7,10],1.2,apricot,'gloss')
  }
  pin(32.2,3,-156,2.5);pin(30.5,5,100,2.3)
  legend('SPORT',30.95,2,-20,6.1,alloy)
  // Return the lower guard to the front of the palm. The fingers
  // stay clear of it even at the end of the button stroke.
  const guard:Corner[]=[[-59,-5,4],[-36,-5,4],[-30,-16,3],[-30,-33,5],[-20,-46,4],
    [26,-46,6],[44,-28,8],[50,-48,6],[37,-57,5],[-25,-57,6],[-42,-40,4],[-43,-22,3]]
  slab(guard,-14,14,3.6,graphite)
  cheeks([[-37,-17],[-35,-35],[-23,-49],[26,-49],[31,-54],[-25,-54],[-40,-37],[-40,-18]],12.5,14.6,.8,lower)
  palmRest(kit,63,graphite,true)
  cheeks([[36,0,2],[83,0,2],[91,-12,4],[82,-25,3],[72,-38,3],[43,-31,3]],14.5,24.5,3.2,graphite)
  cheeks([[44,-12,2],[74,-13,3],[70,-23,4],[46,-24,4]],21,25,1.9,lower)
  pin(24.7,-18,56,3.4)
  // The fixed mag well embraces the moving heel. The animated insert
  // returns to the authored reload socket, independent of handedness.
  slab([[52,-103,3],[96,-103,2],[104,-108,1],[104,-112,2],[46,-112,2],[46,-108,2]],-21,21,2.4,graphite)
  const grip=shortInsert(paint,trim)
  const body=kit.build()
  body.add(carriage(paint,trim),paddle(18),grip)
  return body
}
