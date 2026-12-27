// SPDX-License-Identifier: MIT
// V11 Xiyuan, lake facade. Rack centrelines and tangents follow the 48
// original AC instances in models/xiyuan/cache/v11/instances.json.
// The original WSP still supplies all 24 rack decks and wall brackets.
import type {Lot} from './xiyuanWest'
type P=[number,number,number]
type Frame=(u:number,h:number,d:number)=>P
const banks=[
  [
    [-1172.408546, 1.436000, -426.683244, 0.588627, 0.808405],
    [-1171.711915, 1.436000, -425.813371, 0.663076, 0.748552],
    [-1170.960698, 1.436000, -425.053724, 0.743441, 0.668802],
  ],
  [
    [-1165.392066, 6.236000, -422.758207, 0.984490, 0.175442],
    [-1164.435524, 6.236000, -422.588825, 0.984959, 0.172788],
    [-1163.389348, 6.236000, -422.408322, 0.985984, 0.166841],
    [-1162.337726, 6.236000, -422.234562, 0.987282, 0.158981],
  ],
  [
    [-1155.159796, 1.436000, -421.284417, 0.994234, 0.107236],
    [-1154.106101, 1.436000, -421.174459, 0.994975, 0.100120],
    [-1153.042518, 1.436000, -421.072136, 0.995853, 0.090978],
  ],
  [
    [-1140.322540, 1.436000, -421.495039, 0.983148, -0.182813],
    [-1139.274141, 1.436000, -421.705792, 0.977392, -0.211433],
  ],
  [
    [-1136.583308, 1.436000, -422.398783, 0.957799, -0.287438],
    [-1135.563438, 1.436000, -422.722007, 0.948511, -0.316744],
    [-1134.553982, 1.436000, -423.076479, 0.938303, -0.345814],
    [-1133.555932, 1.436000, -423.461863, 0.927220, -0.374518],
  ],
  [
    [-1139.039754, 6.236000, -421.757312, 0.975965, -0.217928],
    [-1137.999512, 6.236000, -422.005975, 0.968992, -0.247092],
    [-1136.967123, 6.236000, -422.285992, 0.961028, -0.276451],
  ],
  [
    [-1127.818821, 6.236000, -426.417190, 0.843807, -0.536646],
    [-1126.924982, 6.236000, -427.004514, 0.827471, -0.561508],
    [-1126.049004, 6.236000, -427.618151, 0.810412, -0.585861],
    [-1125.191657, 6.236000, -428.257587, 0.792605, -0.609736],
    [-1124.353739, 6.236000, -428.922342, 0.774018, -0.633164],
  ],
] as const

// Paired scrolls behind a brushed aluminium fan guard. All annular strips
// are actual faces. The cabinet plane is at d=.216 and the guard at .258.
function fan(m:Lot,p:Frame,h:number,phase:number){
  const turn=Math.PI*2,n=20
  const at=(a:number,r:number,d:number)=>p(-.071+r*Math.cos(a),h+r*Math.sin(a),d)
  const mid=at(0,0,.222)
  for(let i=0;i<n;i++){
    const a=i*turn/n,b=(i+1)*turn/n
    m.tri(mid,at(a,.285,.222),at(b,.285,.222),0x3a4141,0)
    m.quad(at(a,.282,.229),at(a,.298,.223),at(b,.298,.223),at(b,.282,.229),
      i<n/2?0x969d97:0xd5d7cb)
    for(const r of [.09,.153,.214,.274]){
      m.quad(at(a,r-.005,.258),at(a,r+.005,.258),at(b,r+.005,.258),at(b,r-.005,.258),0xbac0b9)
    }
  }
  for(let j=0;j<4;j++){
    const a=phase+turn*j/4
    m.quad(at(a,.036,.23),at(a+.18,.196,.23),at(a+.47,.262,.23),at(a+1.04,.196,.23),0x73807e,0)
    m.tri(at(a,.036,.23),at(a+1.04,.196,.23),at(a+.94,.053,.23),0x6a7373,0)
  }
  for(let i=0;i<8;i++){
    const a=i*turn/8
    m.quad(at(a-.081,.051,.249),at(a-.018,.279,.249),at(a+.018,.279,.249),at(a+.081,.051,.249),0x9fa9a5)
    m.tri(at(0,0,.266),at(a,.063,.266),at(a+turn/8,.063,.266),0xe0e2d8)
  }
}

function pair(m:Lot,p:Frame,index:number,last:boolean){
  const enamel=[0xe2e1d8,0xe7e6de,0xd8d8ce,0xe2e3dc,0xe9e8dc][index%5]
  const face=(u:number,v:number,a:number,b:number,d:number,c:number)=>
    m.quad(p(u,a,d),p(v,a,d),p(v,b,d),p(u,b,d),c)
  const side=(q:number,front:number,back:number,a:number,b:number,c:number)=>{
    if(q<0)m.quad(p(q,a,back),p(q,a,front),p(q,b,front),p(q,b,back),c)
    else m.quad(p(q,a,front),p(q,a,back),p(q,b,back),p(q,b,front),c)
  }
  // The existing steel rack sits 65 mm below the instance origin.
  for(const sign of [-1,1]){
    const x=sign*.353
    m.beam(p(x,-.048,-.165),p(x,-.048,.176),.074,.041,0x444e4f)
    m.beam(p(x,-.321,-.305),p(x,-.162,.262),.034,.036,0x747f82)
    m.beam(p(x,-.336,-.316),p(x,-.336,-.25),.061,.047,0x535e61)
  }
  for(let j=0;j<2;j++){
    const lo=-.028+j*.663,hi=lo+.648,mid=lo+.324
    face(-.438,.438,lo,hi,.216,enamel)
    face(.45,-.45,lo,hi,-.204,0x999d99)
    m.quad(p(-.45,hi,-.204),p(-.45,hi,.204),p(.45,hi,.204),p(.45,hi,-.204),0xebeae1)
    m.quad(p(-.45,lo,-.204),p(.45,lo,-.204),p(.45,lo,.204),p(-.45,lo,.204),0x91958d)
    for(const dir of [-1,1]){
      const x=dir*.45
      side(x,.204,-.204,lo,hi,0xc8ccc3)
      const a=dir<0?x:.438,b=dir<0?-.438:x
      const e=dir<0?.204:.216,f=dir<0?.216:.204
      m.quad(p(a,lo,e),p(b,lo,f),p(b,hi,f),p(a,hi,e),0xd4d6cf)
      side(x+dir*.006,.085,-.159,lo+.065,hi-.065,0x657270)
      for(let k=0;k<8;k++){
        const d=-.155+k*.031
        side(x+dir*.013,d+.012,d,lo+.06,hi-.06,0xb7bcb2)
      }
    }
    face(.259,.269,lo+.012,hi-.014,.222,0xa2aaa2)
    face(.297,.416,hi-.124,hi-.067,.222,0x658799)
    face(.299,.388,hi-.136,hi-.125,.224,0xb5bdb8)
    for(let k=0;k<4;k++)face(.303,.396,lo+.083+k*.021,lo+.092+k*.021,.222,0x99a19d)
    fan(m,p,mid,.28+index*.812+j*.451)
  }
  face(-.427,.427,.634,.649,.207,0x676e6a)
  // Insulated lines turn into the wall behind the last compressor of each
  // bank. Do not span the open sign bay or drop below the shop fascia.
  if(last){
    for(const direction of [-1,1]){
      const lead=direction>0,dh=lead?.03:0,k=lead?0xc2bca8:0x616764
      const d=lead?-.075:-.145
      const route=[p(.446,1.064+dh,d),p(.51,1.064+dh,d),p(.551,.99+dh,d),
        p(.551,.179+dh,d),p(.587,.079+dh,d),p(.681,.031+dh,-.145),p(.70,.028+dh,-.374)]
      for(let j=1;j<route.length;j++)m.pipe(route[j-1],route[j],lead?.017:.013,k,6)
      m.pipe(p(.446,.294+dh,d),p(.551,.294+dh,d),lead?.017:.013,k,6)
    }
    for(const h of [.444,.879])m.beam(p(.547,h,-.171),p(.547,h,-.052),.044,.031,0x858d8b)
  }
}

export function arcadeFittings(m:Lot){
  const prior=m.finishKind
  m.finishKind=105
  let i=0
  for(const bank of banks){
    for(let j=0;j<bank.length;j++){
      const [x,y,z,c,s]=bank[j]
      const p:Frame=(u,h,d)=>[x+c*u-s*d,y+h,z+s*u+c*d]
      pair(m,p,i++,j===bank.length-1)
    }
  }
  m.finishKind=prior
}
