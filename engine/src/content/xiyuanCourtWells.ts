// SPDX-License-Identifier: MIT
// Extra wells in the two staggered rows outside the Xiyuan arcade.
// The original seven WSP wells are left in place. Each row below drives
// the tiled rim, the forest root, and the physical contact of one well.
type P=[number,number,number]
type Tree={p:P;radius:number;h:number;code:number;white:number}
type TileLot={
  finishKind:number
  solid(corners:P[],height:number,ink:number):void
  quad(a:P,b:P,c:P,d:P,ink:number):void
}
type Place=(kind:string,triangles:number[],support?:boolean)=>void

// [x,z,canopy radius,height,whitewash]. Floor is the authored paving
// slab. The terrain grid under the building is not a suitable support.
export const courtWells=[
  [-1145.27,-416.67,4.82,10.68,.32], // east of the two gold letters
  [-1159.39,-417.17,4.18, 9.68,.37], // west shop, back row
  [-1168.29,-415.21,4.12, 9.51,.42], // left end of the scooter rank
  [-1159.27,-413.78,4.31,10.04,.44], // right end of the same rank
  [-1136.03,-413.91,5.17,11.75,1.08], // foreground whitewashed trunk
] as const

// Use as ranks[2] in xiyuanStand.ts. The original rank crosses well 4.
// This is one rigid transform shared by the seven bikes and their boxes.
export const courtReturn=[-1167.51,-412.77,.194] as const

const floor=-2.873,half=.892,inside=.705
const c=.99968263,s=.02519206
function around(x:number,z:number,side:number){
  const u=[c,s,-c,-s][side],v=[-s,c,s,-c][side]
  return (along:number,out:number,h:number):P=>
    [x+along*u-out*v,floor+h,z+along*v+out*u]
}
export function courtWellTrees(trees:Tree[]){
  for(const [x,z,radius,h,white] of courtWells)
    trees.push({p:[x,floor+.021,z],radius,h,white,code:1})
}

export function courtWellTiles(m:TileLot){
  const prior=m.finishKind
  for(const [x,z] of courtWells){
    const a=around(x,z,0),r=inside+.003
    m.finishKind=55
    m.quad(a(-r,-r,.039),a(-r,r,.039),a(r,r,.039),a(r,-r,.039),0x675441)
    m.finishKind=92
    for(let j=0;j<4;j++){
      const p=around(x,z,j)
      m.solid([p(-half,half,-.018),p(-inside,inside,-.018),
        p(inside,inside,-.018),p(half,half,-.018)],.256,0xa49d91)
      const step=2*half/9
      for(let i=0;i<9;i++){
        const a=-half+i*step+.002,b=a+step-.004
        const u=i===0?-inside+.002:a,v=i===8?inside-.002:b
        const ink=[0xd6ccbc,0xcac1b1,0xd4cabb,0xd8d0c3][(i+j*3)%4]
        m.quad(p(u,inside,.242),p(a,half,.242),p(b,half,.242),p(v,inside,.242),ink)
        for(const h of [.012,.122]){
          const y=h+.106,w=half+.004
          m.quad(p(a,w,h),p(b,w,h),p(b,w,y),p(a,w,y),ink)
        }
      }
    }
  }
  m.finishKind=prior
}

export function courtWellContacts(place:Place){
  for(const [i,[x,z]] of courtWells.entries()){
    const faces:number[]=[]
    for(let j=0;j<4;j++){
      const p=around(x,z,j)
      for(const [r,h] of [[half,.242],[.205,2.93]]){
        const a=p(-r,r,-.046),b=p(r,r,-.046),c=p(r,r,h),d=p(-r,r,h)
        faces.push(...a,...b,...c,...a,...c,...d)
      }
    }
    place('xiyuan-court-well-'+i,faces)
  }
}
