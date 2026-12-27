// SPDX-License-Identifier: MIT
// Xiyuan service side, surveyed along 860508658.0. Relative to the
// original 4.55 m window grid, never relative to the sloping road.
type P=[number,number,number]
type Mesh={
  finishKind:number
  quad(a:P,b:P,c:P,d:P,ink:number,k?:number):void
  solid(p:P[],height:number,ink:number):void
  pipe(a:P,b:P,r:number,ink:number,sides?:number,cap?:boolean):void
  beam(a:P,b:P,width:number,height:number,ink:number):void
}
// Lift the existing retaining crown and its fence together. Zero slope
// at both ends, with the horizontal toe and walking surface unchanged.
export function westStoneLift(s:number){
  const ease=(n:number)=>{const a=Math.max(0,Math.min(1,n));return a*a*(3-2*a)}
  return .544*ease((s-35)/9.5)*(1-ease((s-49)/15.3))+
    .073*ease((s-57.7)/4.7)*(1-ease((s-70.8)/4.7))
}
// B118–122. The drain is on the transverse face between the condenser
// run and the projecting tiled kitchen. Stations are outside the rail.
const stepOut=64.076, shoulder=65.082,back=86.012
const nose=2.573, faceLine=3.173
type SideXY=(s:number,t:number)=>[number,number]
const profile=[[stepOut,4.48],[stepOut,nose],[shoulder,nose],[shoulder,faceLine],[back,faceLine],[back,4.48]]
export function kitchenSideContact(xz:SideXY){
  const a:number[]=[]
  for(let j=1;j<profile.length;j++){
    const [u,v]=profile[j-1],[s,t]=profile[j]
    const [x,z]=xz(u,v),[c,d]=xz(s,t)
    const h=j<4?12.24:8.077
    a.push(x,-2.637,z,c,-2.637,d,c,h,d,x,-2.637,z,c,h,d,x,h,z)
  }
  return a
}
function kitchenStep(m:Mesh,xz:SideXY){
  const q=(s:number,y:number,t:number):P=>{const [x,z]=xz(s,t);return [x,y,z]}
  const box=(a:number,b:number,u:number,v:number,y:number,h:number,c:number)=>
    m.solid([q(a,y,u),q(b,y,u),q(b,y,v),q(a,y,v)],h-y,c)
  const tile=0xe4e1d8,black=0x565454,steel=0x99988d
  m.finishKind=106
  box(stepOut,shoulder,nose,4.477,-2.637,12.244,tile)
  box(stepOut-.027,shoulder+.024,nose-.026,4.49,12.22,12.354,0xc8c6bc)
  box(shoulder,back,faceLine,4.492,-2.637,8.052,0xe8e4db)
  box(shoulder,back,faceLine-.039,4.51,7.923,8.087,0xc3c1b8)
  box(shoulder,back,faceLine-.007,faceLine+.018,1.356,2.284,0xb78676)
  m.finishKind=105
  // Silver leader, flush clips, swan neck, downpipe and drain return.
  const down=(y:number,t=3.415,s=stepOut-.122)=>q(s,y,t)
  const pipe=(a:P,b:P,r:number,c:number)=>m.pipe(a,b,r,c,10,true)
  pipe(down(-.613),down(11.926),.086,0xb9b7ac)
  for(let i=0;i<13;i++){
    const h=-.373+.969*i
    pipe(down(h),down(h+.059),.102,i%3===1?black:steel)
    if(i%3===1)pipe(down(h),q(stepOut+.01,h,3.416),.043,black)
  }
  for(let i=0;i<6;i++){
    const elbow=(j:number)=>down(-.613-.185*Math.sin(j*Math.PI/12),3.415,stepOut-.122+.185*(1-Math.cos(j*Math.PI/12)))
    pipe(elbow(i),elbow(i+1),.086,0x9d9a8e)
  }
  const end=(y:number,t:number)=>q(stepOut-.068,y,t)
  pipe(end(-1.324,3.81),end(-1.324,4.444),.049,0xc1beae)
  pipe(end(-1.324,3.81),end(-2.51,3.81),.049,0xc1beae)
  pipe(end(-2.062,nose),end(-2.062,4.41),.027,0x56768e)
  const slim=(y:number)=>q(shoulder+.12,y,faceLine-.104)
  pipe(slim(-2.436),slim(8.112),.057,0xf2eee4)
  for(let i=0;i<10;i++)pipe(slim(i-2.23),slim(i-2.189),.066,0x9c9a8e)
  // Recessed lights behind the yellow mains. The original window grid
  // remains visible on the lower side of the projecting return.
  for(let i=4;i<9;i++){
    const a=47.032+4.55*i,b=Math.min(back-.052,a+3.81)
    for(const [l,r,y,h] of [[a,b,-1.98,1.312],[Math.max(shoulder+.025,a-.185),Math.min(back-.025,b+.185),2.435,6.315]]){
      for(let j=0;j<4;j++){
        const u=l+(r-l)*j/4,v=l+(r-l)*(j+1)/4
        box(u,v,faceLine-.017,faceLine+.004,y,h,[0x394043,0x44484a,0x505455,0x3d4347][(i+j)%4])
      }
    }
  }
}
// Call after the existing compressors and downpipes. Keep the plaster
// piers and the recessed native glazing, including their original IDs.
export function westService(m:Mesh,start:number,end:number,xz:(s:number,t:number)=>[number,number]){
  if(end<=35||start>=86)return
  const old=m.finishKind
  m.finishKind=105
  const here=(s:number)=>s>=start&&s<end
  if(here(stepOut))kitchenStep(m,xz)
  // d is relief in front of the published glass plane. Positive faces
  // the rail. The deepest bracket still sits well outside the road.
  const p=(s:number,y:number,d:number):P=>{
    const [x,z]=xz(s,(s>=shoulder-.01&&s<=86.32?faceLine:4.169+.00458*(s-33.28))-d)
    return [x,y,z]
  }
  const face=(a:number,b:number,y:number,h:number,d:number,c:number,k=105)=>
    m.quad(p(a,y,d),p(a,h,d),p(b,h,d),p(b,y,d),c,k)
  const band=(a:number,b:number,y:number,h:number,d:number,back:number,c:number)=>
    m.solid([p(a,y,back),p(b,y,back),p(b,y,d),p(a,y,d)],h-y,c)
  const pipe=(a:P,b:P,r:number,c:number,n=8)=>m.pipe(a,b,r,c,n,true)
  const brown=0xb68b79,rose=0xbf9583,cream=0xe5e0d4,ash=0xa49d91,white=0xd6d3ca
  // The two planar blue backing panels in band 0 span 37.8..46.85.
  // Fixed lights sit on a solid tiled plinth, never a door to the lane.
  if(here(41.7)){
    face(37.79,46.76,-2.515,1.349,.011,brown,106)
    face(37.79,46.76,-2.515,-2.01,.023,0xa78372,106)
    for(const [a,b] of [[38.03,42.27],[44.14,46.62]]){
      const count=b-a>3?5:3
      band(a-.06,b+.06,-2.025,-1.887,.122,-.218,cream)
      band(a-.06,b+.06,1.263,1.347,.112,-.218,ash)
      for(let i=0;i<count;i++){
        const x=a+(b-a)*i/count,z=a+(b-a)*(i+1)/count
        face(x,z,-1.89,-.593,.025,[0x393936,0x484744,0x474745,0x444342,0x343533][i])
        face(x,z,-.593,.363,.025,[0x474947,0x373835,0x343733,0x424441,0x393b38][i])
        face(x,z,.363,1.275,.025,i%2?0x484c4a:0x545651)
        if(i%2===0)face(x+.12,x+.20,.392,1.25,.033,0x8d8b7f)
      }
      for(let i=0;i<=count;i++){
        const u=a+(b-a)*i/count
        band(u-.035,u+.035,-1.91,1.29,.102,.017,i===0||i===count?cream:white)
        face(u+.023,u+.035,-1.89,1.268,.107,0x77756d)
      }
      for(const h of [-.597,.373])band(a,b,h-.037,h+.037,.118,.045,0xaca99f)
      face(a,b,-.678,-.64,.042,0x2f322e)
    }
    band(43.73,44,-2.435,1.345,.102,-.268,rose)
    face(43.75,43.98,-2.41,1.33,.109,rose,106)
    face(37.77,46.76,1.509,2.065,.104,0xc7b1a2,106)
  }
  // Existing window bays start at 47.032 and the upper lights start
  // 185 mm earlier. Leave the glass exposed between the mullions.
  for(let i=0;i<9;i++){
    const a=47.032+i*4.55,b=Math.min(a+3.81,back-.052)
    if(!here(a+1.9))continue
    const x=i>=4?Math.max(shoulder+.025,a-.185):a-.185,z=Math.min(back-.025,b+.185)
    for(const [lo,hi,bottom,head] of [[a,b,-1.98,1.312],[x,z,2.435,6.315]]){
      for(let j=0;j<=4;j++){
        const u=lo+(hi-lo)*j/4
        band(u-.03,u+.03,bottom,head,.082,-.022,white)
      }
      for(const h of bottom<0?[-.59,.297]:[3.79,5.30])
        band(lo,hi,h-.031,h+.031,.092,-.012,ash)
      band(lo-.032,hi+.032,bottom-.026,bottom+.065,.134,-.105,cream)
      band(lo-.032,hi+.032,head-.059,head+.014,.087,-.096,0xaea797)
    }
    const tiled=(i===0||i===1||i===5||i===6||i===7)
    if(tiled){
      face(a-.325,b+.33,1.513,2.071,.099,i%2?brown:rose,106)
      face(a-.30,b+.32,2.199,2.386,.095,cream,106)
      face(b+.07,b+.664,-2.316,1.334,.096,i%2?rose:brown,106)
    }
    if(i>=2){
      // Slim external security grilles, each fastened into its own reveal.
      for(const h of [-1.64,-.76,.102,.994])
        band(a+.04,b-.04,h-.014,h+.014,.149,.116,0x716e63)
      for(let j=0;j<23;j++){
        const u=a+.107+(b-a-.214)*j/22
        face(u-.009,u+.009,-1.64,.996,.155,j%3?0x535047:0x646056)
      }
    }
  }
  // Return of the blue supply line at the near pilaster, frame 117.
  if(here(45.44)){
    const blue=0x699bc1,light=0x92b5d3
    const q=(a:number,y:number)=>p(a,y,.233)
    pipe(q(45.44,-2.51),q(45.44,.78),.049,blue)
    pipe(q(45.44,.78),q(46.32,.78),.049,blue)
    pipe(q(46.32,.78),q(46.32,1.073),.049,blue)
    pipe(q(46.32,1.073),q(45.06,1.073),.049,light)
    for(const y of [-2.23,-1.38,-.47,.388]){
      pipe(q(45.44,y),q(45.44,y+.056),.06,0x636e77)
      pipe(q(45.44,y),p(45.44,y,-.224),.021,0x626763)
    }
    pipe(q(45.06,1.073),p(45.06,1.073,-.18),.045,light)
    pipe(q(50.85,-1.91),q(50.85,3.22),.037,blue)
    pipe(q(50.85,3.22),q(51.79,3.22),.037,blue)
  }
  if(here(56.03)){
    for(const s of [55.44,55.73]){
      pipe(p(s,-2.358,.214),p(s,1.029,.214),.056,cream)
      pipe(p(s,1.029,.214),p(s,1.029,-.16),.056,cream)
      for(const y of [-1.91,-.75,.505])pipe(p(s,y,.214),p(s,y+.041,.214),.065,0xaba599)
    }
    for(let i=0;i<8;i++){
      const s=55.85+i*.99
      pipe(p(s-.267,1.632,.355),p(s-.267,1.174,.354),.018,ash)
      pipe(p(s-.267,1.174,.354),p(s+.298,1.101,.203),.018,ash)
    }
    band(55.44,63.19,1.502,1.558,.532,.395,0xa7a294)
  }
  // Yellow supply and two smaller returns. The actual elbow at s=73
  // drops BELOW the handrail. A round bend replaces the crossing AC.
  if(here(73)){
    const gold=0xf3c943,pale=0xe8bd45
    const q=(s:number,y:number,d=.31)=>p(s,y,d)
    const arc=(s:number,y:number,from:number,to:number,r:number)=>{
      const at=(i:number)=>q(s+r*Math.cos(i),y+r*Math.sin(i))
      for(let j=0;j<6;j++)m.pipe(at(from+(to-from)*j/6),at(from+(to-from)*(j+1)/6),.115,gold,12)
    }
    pipe(q(73,.042),q(73,2.039),.115,gold,12)
    arc(73.231,2.039,Math.PI,Math.PI*.5,.231)
    arc(72.769,.042,0,-Math.PI*.5,.231)
    pipe(q(72.769,-.189),q(72.094,-.189),.115,gold,12)
    pipe(q(72.094,-.189),p(72.094,-.189,-.221),.115,gold,12)
    pipe(q(73.231,2.27),q(85.616,2.27),.115,gold,12)
    pipe(q(85.616,2.27),q(85.616,-.174),.115,gold,12)
    pipe(q(85.616,-.174),q(86.034,-.174),.115,gold,12)
    pipe(q(86.034,-.174),p(86.034,-.174,-.166),.115,gold,12)
    for(const y of [.786,1.106]){
      pipe(q(70.26,y,.202),q(86,y,.202),.062,pale)
      pipe(q(86,y,.202),p(86,y,-.975),.062,pale)
    }
    pipe(q(70.26,1.106,.202),q(70.26,-1.015,.202),.063,pale)
    pipe(q(70.26,-1.015,.202),p(70.26,-1.015,-.161),.063,pale)
    pipe(q(86,1.837,.31),p(86,1.837,-.952),.074,pale)
    for(let j=0;j<7;j++){
      const s=73.28+j*1.932
      m.beam(q(s,2.125,-.115),q(s,2.125,.478),.047,.048,0xc7a43b)
      pipe(q(s,1.796,.068),q(s,2.111,.412),.023,0xc2a047)
      pipe(q(s,1.738,.099),q(s,2.148,.099),.036,0xd8b442)
      pipe(q(s,2.27),q(s+.054,2.27),.125,0xd4ae3e,12)
      m.beam(q(s,.694,-.124),q(s,.694,.322),.054,.036,0xaf9541)
      pipe(q(s,.44,.071),q(s,.679,.277),.019,0xceae4b)
    }
  }
  m.finishKind=old
}
