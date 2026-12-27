// SPDX-License-Identifier: MIT
import type {Point as P} from '../content/xiyuanWest'
import {northApron,northEdge,wallEnd,wallStart} from '../content/huashanNorthEdge'
import type {Lot} from './xiyuanWest'
type Rubble=(m:Lot,start:number,end:number,at:(s:number,y:number,d:number)=>P,high:(s:number)=>number)=>void
export function northTurn(m:Lot,rubble:Rubble){
  const data=m.grade.surface,{points,road}=northEdge(data)
  m.finishKind=88
  northApron(data,(a,b,c,d,apron)=>m.quad(a,b,c,d,apron?0xbebbb2:0xbcbab6,107))
  // Keep the four vehicles against the left kerb. A wheel near the
  // outer seam sits on the same .096 course as the main carriageway.
  for(let i=-15;i<96;i++){
    const a=81.5+i*.5,b=a+.5,p=points(a),q=points(b)
    const joint=i%6===0
    if(q.wide>2.083||p.wide>2.083){
      m.quad(p.shoulder(2.051,.001),q.shoulder(2.051,.001),q.shoulder(q.wide,.001),p.shoulder(p.wide,.001),0xbcbab6,107)
      if(joint)m.beam(p.shoulder(2.052,.004),p.shoulder(p.wide,.004),.014,.006,0x87847d)
    }
    m.quad(p.shoulder(p.wide,-.135),q.shoulder(q.wide,-.135),q.deck(0),p.deck(0),0x858578)
    // The planting bed sits below the pavers, and ends before the
    // Hall 19 turn. Give the back of the raised footway a solid face.
    m.quad(q.deck(1,-.34),p.deck(1,-.34),p.deck(1),q.deck(1),0x87877c)
    const trunk=a>=110.5&&a<112
    const top=(u:number,v:number,ink:number)=>m.quad(p.deck(u),q.deck(u),q.deck(v),p.deck(v),ink)
    const tile=joint?0xaba99e:0xb4b1a7
    if(trunk){
      top(0,.21,tile);top(.21,.53,0x82765c);top(.53,1,tile)
      for(const row of [.21,.53])m.beam(p.deck(row,.009),q.deck(row,.009),.081,.026,0xada898)
    }else top(0,1,tile)
    m.beam(p.deck(0,.008),q.deck(0,.008),.148,.038,(i%3)?0xaaa89d:0x989688)
    m.beam(p.deck(0,.002),p.deck(1,.002),.012,.008,joint?0x77736d:0x949289)
    for(const row of trunk?[.64,.82]:[.24,.49,.74])m.beam(p.deck(row,.002),q.deck(row,.002),.009,.006,0x969383)
    if(a<wallStart||a>=126.5)continue
    const turf=(s:number):P=>{
      const v=points(s)
      return v.toe(.045)
    }
    m.quad(p.deck(1,-.037),q.deck(1,-.037),turf(b),turf(a),0x8c9e5a,4)
    if(i%4===0)m.plant(p.toe(.018,.39),.34+.23*m.rand(),3)
  }
  // The historic masonry turns exactly onto the west service wall.
  const n=Math.ceil((wallEnd-wallStart)/.49)
  const at=(s:number,h:number,d:number)=>points(s).toe(h,d)
  const high=(s:number)=>points(s).h
  const top=(s:number,h=0,d=0)=>at(s,high(s)+h,d)
  for(let i=0;i<n;i++){
    const a=wallStart+(wallEnd-wallStart)*i/n,b=wallStart+(wallEnd-wallStart)*(i+1)/n
    const p=points(a),q=points(b)
    m.quad(p.toe(-.38),q.toe(-.38),top(b),top(a),0x60635c,88)
    m.quad(p.toe(-.92,-.75),q.toe(-.92,-.75),top(b,0,-.75),top(a,0,-.75),0x737563,88)
    m.quad(top(a),top(b),top(b,0,-.75),top(a,0,-.75),0x96948a)
    m.beam(top(a,.076,-.28),top(b,.076,-.28),.65,.188,0xbcbbae)
    const y1=top(a,-.08,-.71),y2=top(b,-.08,-.71)
    const fill=(s:number):P=>{
      const [x,,z]=top(s,-.2,-2.79)
      return [x,data.height(x,z)-.038,z]
    }
    m.quad(y1,y2,fill(b),fill(a),0x718344,4)
    // Close the west end visible on the approach from Hall 19,
    // including the cut face beneath the planted bank.
    if(i===0){
      m.quad(p.toe(-.38),top(a),top(a,0,-.75),p.toe(-.92,-.75),0x737563,88)
      m.tri(p.toe(-.92,-.71),y1,fill(a),0x718344,4)
    }
    if(a>96&&i%3===0)m.plant(top(a,-.12,-.79),.73+.41*m.rand(),2)
  }
  m.finishKind=104
  rubble(m,wallStart,wallEnd,(s,h,d)=>at(s,h,.019+d),high)
  m.finishKind=105
  const count=15
  for(let i=0;i<count;i++){
    const a=wallStart+(wallEnd-wallStart)*i/count,b=wallStart+(wallEnd-wallStart)*(i+1)/count
    m.box(top(a,1.03,-.18),.199,1.81,.206,0xbdbbb1)
    m.box(top(a,1.945,-.18),.241,.068,.244,0x919183)
    for(const h of [.32,1.64,1.76])for(let j=0;j<5;j++){
      m.beam(top(a+(b-a)*j/5,h,-.2),top(a+(b-a)*(j+1)/5,h,-.2),.049,.052,0x41453e)
    }
    for(let j=1;j<23;j++)m.box(top(a+(b-a)*j/23,1.019,-.2),.024,1.45,.023,0x393f39)
  }
  // Two light masts stand in the first grass panel west of the bays.
  for(const s of [89.61,94.04]){
    const post=(y:number)=>road.at(s,-4.835,y)
    m.pipe(post(.091),post(7.31),.076,0xd6d6d2,10,true)
    m.pipe(post(.073),post(.47),.139,0x959a98,8,true)
    m.beam(post(7.22),road.at(s,-3.38,7.51),.061,.065,0xbfc3bf)
    m.beam(road.at(s,-3.42,7.502),road.at(s,-2.74,7.606),.18,.103,0xa0a09b)
  }
}
