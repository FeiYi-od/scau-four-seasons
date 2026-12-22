// SPDX-License-Identifier: MIT
// These are both the physical dimensions used to construct the meshes
// and the underside used to guide a third-person camera.
import {garage as g} from '../../adapters/arenaGarage'
import type {Overhead} from '../overhead'

export const rows=[503,523.4,543.8,564.55]
export const signHeight=.88,signY=-1.67,signDepth=.11
export const lamp={y:-1.278,height:.045,get bottom(){return this.y-this.height/2}}
export const portals=[
  {x:g.stair,z:g.landing+.15,width:3.19,depth:.19,bottom:2.475},
  {x:g.x,z:g.entry+.23,width:6.55,depth:.28,bottom:2.928}
]
type Board=Overhead&{title:string;sub:string;yaw:number;span:number;ink:number;both:boolean}
const teal=0x187c77,navy=0x203747
function board(x:number,z:number,title:string,sub:string,yaw:number,ink:number,span=4.9,both=false):Board{
  const across=Math.abs(Math.cos(yaw))>.5
  return {x,z,title,sub,yaw,span,ink,both,width:across?span:signDepth,depth:across?signDepth:span,bottom:signY-signHeight/2}
}
export const boards=[
  ...[528,548,568].map(z=>board(g.x+6.1,z,'↑   出口    北门','EXIT    /    机动车',0,teal,3.85,true)),
  board(g.stair,513.2,'↑  竞赛馆','步行出口     北门',0,teal,2.72),
  board(161.7,523.7,'北门步梯   →','MAIN HALL',Math.PI/2,teal,3.8),
  board(119,494,'E  非机动车区','自行车   /   电动车',0,teal),
  ...rows.slice(1).map(z=>board(120,z,'非机动车区   →','E  /  BIKE PARKING',Math.PI/2,navy,4.5))
]
