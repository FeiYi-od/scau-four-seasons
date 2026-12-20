// SPDX-License-Identifier: MIT
// Guides are registered to the two orthographic plates in art/atelier.
// A knot contains the frontal abscissa, common height, side abscissa,
// then the two radii of the lock in pixels. Endpoints taper to the tip.
// The section follows the scalp; it is a closed volume, not a view card.
import {Vector3} from 'three'
export type Pin=[number,number,number,number,number]
export type Stamp=(q:[number,number,number],uv:[number,number,number],tag:number)=>number
export type Zip=(a:number[],b:number[])=>void
export type Trace=(pins:Pin[],seed?:number,bias?:number)=>void

function cubic(path:Pin[],u:number,j:number){
  const end=path.length-1,i=Math.min(end-1,Math.max(0,Math.floor(u))),t=u-i
  const a=path[Math.max(i-1,0)][j],b=path[i][j],c=path[i+1][j],d=path[Math.min(i+2,end)][j]
  return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
}
export function groomPath(form:number,fine:boolean,stamp:Stamp,zip:Zip,wave=0,loose=0):Trace{
  const [cx,cy,cz,scale]=[[412,329,954,2.17],[397,310,965,2.11],[382,339,948,2.22],[370,310,962,2.07]][form]
  const P=new Vector3(),T=new Vector3(),B=new Vector3(),U=new Vector3()
  const A=new Vector3(),old=new Vector3(),q=new Vector3()
  let order=0
  return (path,seed=++order*.347,bias=0)=>{
    const maxWidth=Math.max(...path.map(a=>a[3]))
    const fineEdge=maxWidth<5.8
    if(!fine&&fineEdge)return
    const sides=fineEdge?4:fine?10:maxWidth<24?5:7
    const count=(path.length-1)*(fineEdge?4:fine?3:2)
    let prev:number[]=[]
    // Bend the centreline, not the cross-section. Keep the first and last
    // knots seated. Give the parent and the fine fibres a common rhythm.
    const phase=Math.sin(seed*1.73)*1.4+seed*.39
    const span=Math.min(1,Math.hypot(...[0,1,2].map(j=>path[path.length-1][j]-path[0][j]))/(scale*157))
    const bend=(.79+2.67*wave)*span
    const drift=span*(fineEdge?1.29+1.23*loose:.72+.67*loose)
    const at=(v:Vector3,t:number)=>v.set(cubic(path,t,0)-cx,cy-cubic(path,t,1),cz-cubic(path,t,2)).multiplyScalar(1/scale)
    for(let i=0;i<=count;i++){
      const f=i/count,t=f*(path.length-1)
      at(P,t)
      at(T,Math.min(path.length-1,t+.003)).sub(at(A,Math.max(t-.003,0))).normalize()
      // Parallel transport, mildly attracted to the scalp normal. Suppress
      // the 180-degree roll near the tip of a comma-shaped forelock.
      A.set(P.x*(1-Math.abs(bias)),(P.y-8)*.83*(1-Math.abs(bias)),P.z+69+105*bias)
      A.addScaledVector(T,-T.dot(A))
      if(!i){
        if(A.lengthSq()<1e-4)A.set(0,0,1)
        B.copy(A).normalize()
      }else{
        B.addScaledVector(T,-B.dot(T)).normalize()
        if(A.dot(B)>0)B.lerp(A.normalize(),fine?.15:.21).normalize()
      }
      U.crossVectors(T,B).normalize();B.crossVectors(U,T).normalize()
      if(i>0&&old.dot(B)<-.5){B.negate();U.negate()}
      old.copy(B)
      const ease=Math.sin(f*Math.PI),twist=ease*(.13+wave*.18)*Math.sin(phase+f*5.1)
      const splay=drift*f*f*Math.sin(phase*5.1)
      P.addScaledVector(U,bend*ease*Math.sin(phase+f*8.1)+splay)
      P.addScaledVector(B,ease*(.5*bend*Math.cos(phase+7.8*f)+drift*(.64+.36*Math.sin(2*phase))))
      const row:number[]=[]
      const w=Math.max(.19,cubic(path,t,3))/scale,d=Math.max(.17,cubic(path,t,4))/scale
      for(let j=0;j<=sides;j++){
        const a=2*Math.PI*j/sides
        const groove=1+.034*Math.sin(3*a+1.1*f+seed)+.015*Math.sin(4*a-.8*f)
        q.copy(P).addScaledVector(U,Math.sin(a+twist)*w*groove).addScaledVector(B,Math.cos(a+twist)*d*groove*(fineEdge?1:.93))
        row.push(stamp([q.x,q.y,q.z],[j/sides,f,seed],fineEdge?5:4))
      }
      if(i)zip(prev,row)
      prev=row
    }
  }
}
