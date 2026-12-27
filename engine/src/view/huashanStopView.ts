// SPDX-License-Identifier: MIT
import {stopFrame} from '../content/huashanStop'
import type {Lot} from './xiyuanWest'
import type {Point} from '../content/xiyuanWest'

type Label=(lot:Lot,text:string,p:(i:number,j:number)=>Point,ink:number)=>void

// A100 and A101: double-height stop with the route summary low on its pole.
export function bookshopStop(m:Lot,label:Label){
  const q=stopFrame(m.grade.surface),cream=0xedeade,grape=0x762852
  const kind=m.finishKind
  m.finishKind=105
  const board=(u:number,h:number,w:number,r:number,c:number,k=.064)=>
    m.beam(q(u-w/2,h,k),q(u+w/2,h,k),.039,r,c)
  const film=(u:number,h:number,w:number,r:number,c:number,k=.087)=>
    m.quad(q(u-w/2,h-r/2,k),q(u+w/2,h-r/2,k),q(u+w/2,h+r/2,k),q(u-w/2,h+r/2,k),c,105)
  const text=(s:string,u:number,h:number,w:number,r:number,c=cream)=>
    label(m,s,(i,j)=>q(u+(i-(s.length-1)/2)*w,h+(.5-j)*r,.097),c)
  m.pipe(q(0,-.064),q(0,2.139),.028,0xc3c4bb,10,true)
  m.pipe(q(0,0),q(0,.098),.061,0x92928c,10,true)
  m.beam(q(-.49,1.49),q(.493,1.49),.042,.051,0x393239)
  board(0,2.116,1.238,.396,cream)
  film(0,2.196,1.232,.23,grape)
  text('紫荆小巴',0,2.197,.187,.164,0xfff9ee)
  film(0,2.009,1.013,.014,0x996584)
  board(.339,1.532,.52,.644,grape)
  film(.339,1.532,.481,.613,0x975278)
  film(.339,1.532,.463,.598,grape,.091)
  text('华山',.339,1.664,.129,.129)
  text('运动场',.339,1.499,.133,.125)
  film(.339,1.342,.372,.012,0xb77c94,.093)
  board(-.32,1.63,.488,.202,cream)
  film(-.32,1.63,.322,.018,0x574453)
  m.tri(q(-.574,1.63,.087),q(-.48,1.693,.087),q(-.48,1.567,.087),0x574453)
  board(0,.926,1.383,.536,cream)
  film(0,.704,1.364,.079,0x98c0a1)
  for(const h of [1.037,.91,.808]){
    film(0,h,1.143,.01,0x7a7160)
    for(let i=0;i<9;i++)film(-.557+i*.139,h,.026,.034,0x464842,.091)
  }
  film(-.418,1.133,.392,.034,0x67534c)
  m.finishKind=kind
}
