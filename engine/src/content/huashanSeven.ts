// SPDX-License-Identifier: MIT
// Incoming hslane-streets and the transversal hslane-road_mesh have
// different crossfalls. Share the two fillets with the support surface.
import type {Point as P} from './xiyuanWest'
import type {SurfaceData} from './surface'
// F1384–86 and F1395–98. The two cameras share a post on the island
// facing No. 9. Keep the flange and contact shaft on the same footing.
export const nineCameraBase:P=[-1048.845,-.302,-280.371]
type Quad=(a:P,b:P,c:P,d:P,c0:number,k:number,hit?:'step'|'wall')=>void
export function sevenCorner(g:SurfaceData,put:Quad){
  const move=([x,y,z]:P,h:number):P=>[x,y+h,z]
  const lower=(a:P):P=>[a[0],Math.min(a[1]-.21,g.height(a[0],a[2])-.07),a[2]]
  const turn=(a:P,q:P,b:P,dir:number,land:P,N:number)=>{
    const row=(i:number)=>{
      const t=i/N,u=1-t
      const mix=(j:number)=>u*u*a[j]+2*t*u*q[j]+t*t*b[j]
      const dx=u*(q[0]-a[0])+t*(b[0]-q[0]),dz=u*(q[2]-a[2])+t*(b[2]-q[2])
      const length=Math.hypot(dx,dz),nx=dir*dz/length,nz=-dir*dx/length
      const x=mix(0),z=mix(2),h=mix(1)+.016
      const at=(d:number,r:number):P=>[x+d*nx,h+r,z+d*nz]
      const width=dir===1?1.435:.854
      const p=at(width+.136,.195)
      const rate=Math.sin(Math.PI*t)
      const grass:P=[p[0]+(land[0]-p[0])*.82,p[1]+(land[1]-p[1])*.82,p[2]+(land[2]-p[2])*.82]
      const lip=.101+.012*rate
      return [at(0,0),at(.004,lip-.018),at(.022,lip),at(.162,lip),
        at(width,lip+.017),at(width+.009,.191),p,grass]
    }
    let l=row(0)
    for(let i=1;i<=N;i++){
      const r=row(i)
      const asphalt:P=[q[0],q[1]+.008,q[2]]
      put(l[0],r[0],asphalt,asphalt,0xaca9a3,107,'step')
      put(lower(l[0]),lower(r[0]),r[1],l[1],0xa39d90,104)
      put(l[1],r[1],r[2],l[2],0xe6e2d8,105,'step')
      put(l[2],r[2],r[3],l[3],i%4===1?0xb8b2a5:0xc9c4b9,104,'step')
      put(l[3],r[3],r[4],l[4],dir===1?0xe0d8cc:0xc9c3b5,dir===1?80:106,'step')
      put(l[4],r[4],r[5],l[5],0xc4bfb4,106)
      put(l[5],r[5],r[6],l[6],0xe6e0d8,106,'step')
      put(l[6],r[6],r[7],l[7],0x859958,4,'step')
      put(l[7],r[7],land,land,0x839956,4,'step')
      if(i%2===0){
        const s=row(i-.065)
        put(move(s[1],.003),move(r[1],.003),move(r[3],.003),move(s[3],.003),0x8b877c,105)
      }
      if(i===1||i===N){
        const e=i===1?l:r
        for(const j of [2,3,4,5,6])
          put(e[j],e[j+1],lower(e[j+1]),lower(e[j]),0xa69e88,104)
        put(e[7],land,lower(land),lower(e[7]),0x859552,4)
      }
      l=r
    }
  }
  turn([-1051.342,-.503,-281.832],[-1055.302,-.558,-278.891],
    [-1053.195,-.432,-275.152],1,[-1050.146,-.23,-277.97],40)
  turn([-1051.942,-.438,-290.605],[-1058.517,-.571,-285.724],
    [-1061.451,-.723,-290.138],-1,[-1056.812,-.388,-293.13],48)
  // Carry the island to the straight run without a square soil cut.
  const l:P[]=[[-1050.4,-.309,-280.578],[-1050.146,-.23,-277.97],
    [-1046.475,-.34,-281.894],[-1047.06,-.307,-282.818]]
  put(l[0],l[1],l[2],l[3],0x819657,4,'step')
  for(const [i,j] of [[1,2],[2,3],[3,0]])
    put(l[i],l[j],lower(l[j]),lower(l[i]),0x849857,4)
  const [px,py,pz]=nineCameraBase
  const axis=(j:number,h:number):P=>[px+.075*Math.cos(j*Math.PI/5),py+h,pz+.075*Math.sin(j*Math.PI/5)]
  for(let j=0;j<10;j++)
    put(axis(j,0),axis(j+1,0),axis(j+1,4.12),axis(j,4.12),0xe4e3dc,105,'wall')
  // The inner face ends at the wall and drops to the existing path at
  // its far end. Close the earlier daylight gap along this return.
  const toe:P[]=[[-1065.593,-.700,-286.122],[-1068.37,-.627,-281.222],
    [-1071.224,-.413,-280.522],[-1074.848,-.242,-280.172]]
  const foot:P[]=[[-1065.593,-.700,-286.122],[-1067.126,-.684,-286.724],
    [-1070.598,-.651,-285.101],[-1074.848,-.585,-283.645]]
  for(let j=0;j<3;j++){
    put(toe[j],toe[j+1],foot[j+1],foot[j],0x829651,4,'step')
    put(foot[j],foot[j+1],lower(foot[j+1]),lower(foot[j]),0x748545,4)
  }
  // Ease the kerb down to the old return beyond the crossing.
  const a:P=[-1053.195,-.315,-275.152],b:P=[-1051.011,-.148,-270.343]
  const c:P=[-1051.772,-.298,-275.861],d:P=[-1049.848,-.145,-270.862]
  put(a,b,d,c,0xddd8cd,80,'step')
  put(a,b,lower(b),lower(a),0xb5b1a6,104)
  put(c,d,lower(d),lower(c),0x839758,4)
  put(c,d,l[1],l[1],0x859957,4,'step')
}
