// SPDX-License-Identifier: MIT
import type {Cage} from './cage'

type Eye={rim:number[];bottom:number[];skin:number[];iris:number[]}
const tables=new WeakMap<Cage,Eye[]>()
function masks(c:Cage){
  const saved=tables.get(c)
  if(saved)return saved
  const sides:Eye[]=[-1,1].map(()=>({rim:[],bottom:[],skin:[],iris:[]}))
  for(let i=0;i<c.tag.length;i++){
    const side=sides[Number(c.forms[0][5*i]>0)]
    const t=c.tag[i]
    if(t===1)side.iris.push(i)
    const x=Math.abs(c.forms[0][i*5]),y=c.forms[0][i*5+1]
    if(t===10)side.rim.push(i)
    if(t===13)side.bottom.push(i)
    if((t===0||t>=10&&t<=15)&&x>=6&&x<68&&Math.abs(y)<32&&c.forms[0][i*5+2]>-21)side.skin.push(i)
  }
  // Both inner and outer corners belong to the upper loop.
  for(const side of sides){
    const compare=(i:number,j:number)=>Math.abs(c.forms[0][i*5])-Math.abs(c.forms[0][j*5])
    side.rim.sort(compare)
    side.bottom.push(side.rim[0],side.rim[side.rim.length-1])
    side.bottom.sort(compare)
  }
  tables.set(c,sides)
  return sides
}

/** Reshape lids in local millimetres. The cornea has its own triangles,
 * so the iris can be circular and stay in place through a blink. */
export function settleEyes(c:Cage,position:Float32Array,chart:Float32Array,blink:Float32Array,size:number,male:number){
  for(const {rim,bottom,skin,iris} of masks(c)){
    if(rim.length<3||!iris.length)continue
    const start=rim[0]*3,end=rim[rim.length-1]*3
    const x0=position[start],span=position[end]-x0
    if(Math.abs(span)<1e-5)continue
    const u=(j:number)=>Math.max(0,Math.min(1,(position[j]-x0)/span))
    const from=position[start+1],to=position[end+1]
    const border=(loop:number[],v:number)=>{
      let i=1
      while(i<loop.length-1&&u(3*loop[i])<v)i++
      const a=loop[i-1]*3,b=loop[i]*3
      const t=Math.max(0,Math.min(1,(v-u(a))/(u(b)-u(a)||1)))
      return position[a+1]+(position[b+1]-position[a+1])*t
    }
    // Fit the covered lid to the actual deformed cornea. A constant z
    // offset can leave two lip-like rims several mm apart in profile.
    const ridge=new Float32Array(25).fill(-Infinity)
    for(const i of iris){
      const j=3*i
      for(let k=0;k<ridge.length;k++){
        const dx=position[j]-x0-span*k/(ridge.length-1)
        ridge[k]=Math.max(ridge[k],position[j+2]-.099*dx*dx/size)
      }
    }
    // A slanted fan can put the innermost side of a column behind
    // the adjacent corneal apex. Build a smooth central envelope before
    // joining the two eyelids, with no hard crease at the iris edge.
    const pole=3*iris[iris.length-1]
    let apex=-Infinity
    for(const i of iris)if(Math.abs(position[3*i]-position[pole])<6.4*size)
      apex=Math.max(apex,position[3*i+2])
    for(const i of skin){
      const j=i*3,v=u(j),s=Math.sin(Math.PI*v)
      const high=border(rim,v),low=border(bottom,v)
      const top=c.tag[i]===0?position[j+1]>(high+low)*.5:c.tag[i]<13
      const y0=top?high:low,dist=Math.max(0,(position[j+1]-y0)*(top?1:-1)/size)
      const reach=top?18:12
      const influence=Math.min(1,Math.max(0,1-dist/reach))
      const f=influence*influence*(3-2*influence)
      const y=from+(to-from)*v-size*s*(2.55+.34*male)
      const seal=Math.min(1,s*3.4)
      const bias=(top?-.14:.14)*seal*size
      blink[j+1]=(y+bias-y0)*f
      const q=v*(ridge.length-1),k=Math.min(ridge.length-2,Math.floor(q))
      const local=ridge[k]+(ridge[k+1]-ridge[k])*(q-k)
      const edge=Math.max(0,Math.abs(position[j]-position[pole])/size-4.95)
      const floor=apex-.082*size*edge*edge
      const crown=Math.max(local,floor)+Math.max(0,.7*size-Math.abs(local-floor))**2/(2.8*size)
      const dy=(position[j+1]+blink[j+1]-y)/size
      const z=crown+size*((top?.87:.63)+.067*dy-.02*dy*dy)
      const w=Math.max(0,1-dist/(top?17:11))
      blink[j+2]=(z-position[j+2])*w*w*(3-2*w)*seal
    }
    // Index the shared centre of the corneal fan by topology. Its axial
    // radius stays independent of the shape of the eyelid opening.
    const axis=iris[iris.length-1]*3
    const center=Math.sign(x0)*(31.59+.44*male)
    for(const i of iris){
      const j=3*i
      // The cornea is stationary. The moving lid sits over its measured
      // profile, never pulling the eye back into the socket.
      blink[j]=blink[j+1]=blink[j+2]=0
      chart[4*i]=center+(position[j]-position[axis])/size
      chart[4*i+1]=-.6+(position[j+1]-position[axis+1])/size
    }
  }
}
