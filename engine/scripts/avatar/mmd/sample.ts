// SPDX-License-Identifier: MIT
// A small, original calibration robot. This writer is independent of the
// converter and the engine, and is never imported by the browser entry.
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

type V=[number,number,number]
const names=['センター','下半身','上半身','上半身２','首','頭','左肩','左腕','左ひじ','左手首','右肩','右腕','右ひじ','右手首',
  '左足','左ひざ','左足首','右足','右ひざ','右足首','飾り','まばたき','にやり','あ']
// Fixed CP932 fields for PMD. Do not depend on a system locale or iconv.
const sjis=['835a8393835e815b','89ba94bc9067','8fe394bc9067','8fe394bc906732','8ef1','93aa',
  '8db68ca8','8db69872','8db682d082b6','8db68ee88ef1','89458ca8','89459872','894582d082b6','89458ee88ef1',
  '8db691ab','8db682d082b4','8db691ab8ef1','894591ab','894582d082b4','894591ab8ef1','8ffc82e8','82dc82ce82bd82ab','82c982e282e8','82a0']
const rig:[number,number,number,number][]=[
  [-1,0,.9,0],[0,0,.9,0],[0,0,.9,0],[2,0,1.154,0],[3,0,1.456,0],[4,0,1.55,0],
  [3,.109,1.367,0],[6,.192,1.367,0],[7,.471,1.367,0],[8,.717,1.367,0],
  [3,-.109,1.367,0],[10,-.192,1.367,0],[11,-.471,1.367,0],[12,-.717,1.367,0],
  [1,.094,.9,0],[14,.094,.485,0],[15,.094,.09,0],[1,-.094,.9,0],[17,-.094,.485,0],[18,-.094,.09,0],
  [5,0,1.697,0]
]
const palette=[
  [.021,.037,.067],[.02,.51,.47],[.96,.79,.51],[1,.29,.07],[.34,.96,.93],[.09,.14,.21]
]
type Vertex={p:V;n:V;uv:number[];bone:number;face?:1|2}
function robot(){
  const mats:Vertex[][]=palette.map(()=>[])
  function box(mat:number,bone:number,c:V,size:V,face?:1|2){
    const g=new RoundedBoxGeometry(...size,1,Math.min(...size)*.31)
    const {position:p,normal:n,uv}=g.attributes
    for(let i=0;i<p.count;i++)mats[mat].push({
      p:[c[0]+p.getX(i),c[1]+p.getY(i),c[2]+p.getZ(i)],
      n:[n.getX(i),n.getY(i),n.getZ(i)],uv:[uv.getX(i),1-uv.getY(i)],bone,face
    })
    g.dispose()
  }
  box(0,1,[0,.894,0],[.308,.119,.17])
  box(5,2,[0,1.008,0],[.242,.169,.15])
  box(1,3,[0,1.24,0],[.391,.382,.224])
  box(2,3,[0,1.232,.112],[.257,.17,.038])
  box(3,3,[0,1.253,.132],[.157,.046,.018])
  box(0,4,[0,1.457,0],[.123,.109,.129])
  box(1,5,[0,1.593,0],[.361,.249,.236])
  box(0,5,[0,1.586,.115],[.304,.177,.047])
  box(3,20,[0,1.729,0],[.132,.051,.071])
  for(const sign of [-1,1]){
    const arm=sign>0?7:11,leg=sign>0?14:17
    box(2,5,[sign*.175,1.583,0],[.049,.129,.128])
    box(4,5,[sign*.067,1.611,.14],[.032,.056,.016],1)
    box(5,arm,[sign*.202,1.367,0],[.154,.129,.135])
    box(2,arm,[sign*.34,1.367,0],[.221,.103,.105])
    box(0,arm+1,[sign*.47,1.367,0],[.088,.112,.114])
    box(1,arm+1,[sign*.593,1.367,0],[.211,.13,.117])
    box(0,arm+2,[sign*.779,1.367,0],[.159,.089,.136])
    box(3,arm+2,[sign*.751,1.395,.058],[.079,.056,.056])
    box(5,leg,[sign*.094,.706,0],[.14,.339,.155])
    box(0,leg+1,[sign*.094,.485,0],[.117,.136,.13])
    box(2,leg+1,[sign*.094,.284,0],[.129,.32,.148])
    box(1,leg+2,[sign*.094,.082,.023],[.156,.137,.251])
    box(0,leg+2,[sign*.094,.021,.023],[.162,.042,.257])
  }
  // A segmented light strip lets the smile lift just the two corners.
  for(let i=0;i<12;i++)for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){
    const t=(i+u)/12
    mats[4].push({p:[.104*(t-.5),1.544+.012*v,.15],n:[0,0,1],uv:[t,1-v],bone:5,face:2})
  }
  return mats
}
class Writer{
  data=Buffer.alloc(2*1024*1024)
  at=0
  u(x:number){this.at=this.data.writeUInt8(x&255,this.at)}
  s(x:number){this.at=this.data.writeUInt16LE(x&65535,this.at)}
  i(x:number){this.at=this.data.writeInt32LE(x,this.at)}
  f(...xs:number[]){for(const x of xs)this.at=this.data.writeFloatLE(x,this.at)}
  txt(name:string,utf16=false){
    const b=Buffer.from(name,utf16?'utf16le':'utf8')
    this.i(b.length);b.copy(this.data,this.at);this.at+=b.length
  }
  fixed(n:number,s:string|number){
    const bytes=typeof s==='number'?Buffer.from(sjis[s],'hex'):Buffer.from(s,'ascii')
    bytes.copy(this.data,this.at,0,n);this.at+=n
  }
  xyz([x,y,z]:V){this.f(12.5*x,12.5*y,-12.5*z)}
}
type Format='pmx20'|'pmx21'|'pmd'
export function sampleMmd(format:Format,texture='',opts:{cycle?:boolean;static?:boolean;extra?:boolean}={}){
  const w=new Writer(),pmd=format==='pmd',v21=format==='pmx21',extra=opts.extra===true
  const mats=robot(),vertices=mats.flat(),total=vertices.length
  function label(name:string){w.txt(name,!v21);w.txt('')}
  if(pmd){
    w.fixed(3,'Pmd');w.f(1);w.fixed(20,'PocketCourier');w.fixed(256,'Original Wushan calibration model')
  }else{
    w.fixed(4,'PMX ');w.f(v21?2.1:2)
    for(const n of [8,+v21,+extra,2,1,1,1,1,1])w.u(n)
    label('PocketCourier');label('Original Wushan calibration model')
  }
  w.i(total)
  for(const [i,a] of vertices.entries()){
    w.xyz(a.p)
    w.f(a.n[0],a.n[1],-a.n[2],...a.uv)
    if(pmd){w.s(a.bone);w.s(65535);w.u(100);w.u(0)}
    else{
      if(extra)w.f(0,0,0,0)
      const kind=extra?i%(v21?5:4):0
      w.u(kind);w.u(a.bone)
      if(kind===1||kind===3){w.u(rig[a.bone][0]);w.f(.97);if(kind===3)w.at+=36}
      if(kind===2||kind===4){w.u(rig[a.bone][0]);w.u(255);w.u(255);w.f(.95,.05,0,0)}
      w.f(1)
    }
  }
  w.i(total)
  for(let i=0;i<total;i+=3){w.s(i);w.s(i+2);w.s(i+1)}
  if(!pmd){w.i(texture?1:0);if(texture)w.txt(texture,!v21)}
  w.i(mats.length)
  for(const [i,m] of mats.entries()){
    if(!pmd)label('Coat-'+i)
    w.f(...palette[i],1,.1,.1,.1,5,.1,.1,.1)
    if(pmd){w.u(255);w.u(0);w.i(m.length);w.fixed(20,i===1?texture:'')}
    else{
      w.u(1);w.f(0,0,0,1,1);w.u(texture&&(i===1||i===3)?0:-1);w.u(-1);w.u(0)
      w.u(0);w.u(-1);w.i(0);w.i(m.length)
    }
  }
  if(pmd)w.s(rig.length);else w.i(rig.length)
  for(const [i,[parent,x,y,z]] of rig.entries()){
    const up=i===0&&opts.cycle?5:parent
    if(pmd){
      w.fixed(20,opts.static?'Pivot':i);w.s(up);w.s(0);w.u(1);w.s(0);w.xyz([x,y,z])
    }else{
      label(opts.static?'Pivot':names[i]);w.xyz([x,y,z]);w.u(up);w.i(0)
      if(i===20&&extra){
        w.s(0x2d21);w.u(-1);w.u(5);w.f(.5);w.f(1,0,0);w.f(1,0,0,0,0,1);w.i(0)
        w.u(5);w.i(8);w.f(.02);w.i(1);w.u(4);w.u(1);w.f(-1,-1,-1,1,1,1)
      }else{w.s(0x1a);w.f(0,1,0)}
    }
  }
  const face=vertices.map((a,i)=>({a,i})).filter(t=>t.a.face).reverse()
  if(pmd){
    w.s(0);w.s(4);w.fixed(20,'base');w.i(face.length);w.u(0)
    for(const {a,i} of face){w.i(i);w.xyz(a.p)}
  }else w.i(3+Number(extra))
  for(const e of [0,1,2]){
    const affected=face.map((t,j)=>({...t,j})).filter(t=>t.a.face===(e?2:1))
    if(pmd){w.fixed(20,21+e);w.i(affected.length);w.u(e?3:2)}
    else{label(names[21+e]);w.u(e?3:2);w.u(1);w.i(affected.length)}
    for(const {a,i,j} of affected){
      if(pmd)w.i(j);else w.s(i)
      const [x,y]=a.p
      w.xyz([0,e===0?(1.611-y)*.935:e===1?.022*(x/.051)**2:(y-1.55)*2.2-.009,0])
    }
  }
  if(pmd){w.u(1);w.s(1);w.u(0);w.i(0);w.u(0);w.at+=1000;w.i(0);w.i(0)}
  else{
    if(extra){label('combined');w.u(4);w.u(0);w.i(1);w.u(0);w.f(1)}
    w.i(0);w.i(0);w.i(0)
    if(v21)w.i(0)
  }
  return Uint8Array.from(w.data.subarray(0,w.at))
}
