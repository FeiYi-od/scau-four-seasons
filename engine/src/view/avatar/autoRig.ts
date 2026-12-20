// SPDX-License-Identifier: MIT
import {Float32BufferAttribute,Matrix4,Mesh,SkinnedMesh,Uint8BufferAttribute,Vector3,type BufferGeometry} from 'three'
import {parts,type Part} from './model'

const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v))
const ramp=(x:number,a:number,b:number)=>{
  const t=clamp((x-a)/(b-a),0,1)
  return t*t*(3-2*t)
}
const id=Object.fromEntries(parts.map((name,i)=>[name,i])) as Record<Part,number>

// An arm can touch the ribs in projection. A separate sleeve, glove or
// palm island should not borrow vertices from the adjacent belt or thigh.
// Connected full-body meshes continue through the smooth field below.
function islands(g:BufferGeometry,shoulder:number){
  const p=g.getAttribute('position'),ix=g.index
  if(!ix||p.count>250000)return
  const parent=new Int32Array(p.count),weight=new Int32Array(p.count)
  for(let i=0;i<p.count;i++){parent[i]=i;weight[i]=1}
  function root(i:number){
    while(i!==parent[i]){parent[i]=parent[parent[i]];i=parent[i]}
    return i
  }
  for(let i=0;i+2<ix.count;i+=3){
    const a=ix.getX(i),b=ix.getX(i+1),c=ix.getX(i+2)
    if(!Number.isInteger(a)||!Number.isInteger(b)||!Number.isInteger(c)||
      a<0||b<0||c<0||a>=p.count||b>=p.count||c>=p.count)return
    for(const v of [b,c]){
      let x=root(a),y=root(v)
      if(x===y)continue
      if(weight[x]<weight[y])[x,y]=[y,x]
      parent[y]=x;weight[x]+=weight[y]
    }
  }
  const bounds=new Map<number,number[]>()
  for(let i=0;i<p.count;i++){
    const k=parent[i]=root(i)
    if(weight[k]<12)continue
    const b=bounds.get(k)??[2,-2,2,-2,2,-2]
    for(let j=0;j<3;j++){
      const v=p.getComponent(i,j)
      b[2*j]=Math.min(b[2*j],v);b[2*j+1]=Math.max(b[2*j+1],v)
    }
    bounds.set(k,b)
  }
  const types=new Int8Array(p.count)
  for(const [k,[l,r,b,t,back,front]] of bounds){
    if(l*r>0&&b>.57&&t<1.54&&Math.abs(l+r)*.5>shoulder*.84&&Math.abs(back+front)<.22&&
      (r-l<.25||Math.min(Math.abs(l),Math.abs(r))>.115)&&front-back<.245)types[k]=1
    else if(l<0&&r>0&&l>-.224&&r<.224&&b>.65&&t<1.51)types[k]=-1
  }
  return (i:number)=>types[parent[i]]
}

/** A bind-pose fit for a single upright, symmetrical biped. Unit and origin
 * normalization have already happened in frame. Use the entire model, so
 * separate jacket, skin and trouser meshes get identical weights on a seam.
 * Never guess over an existing skin, or put knees in a prop or a bust. */
export function fitBiped(meshes:Mesh[],frame:Matrix4){
  const point=new Vector3(),matrix=new Matrix4()
  const span=[0,0],tipY=[0,0],feet=[0,0],calf=[0,0]
  let crown=0,middle=0,depth=0,n=0,hip=0,stem=0
  for(const m of meshes){
    if(m instanceof SkinnedMesh||m.geometry.hasAttribute('skinWeight'))return
    const p=m.geometry.getAttribute('position')
    matrix.multiplyMatrices(frame,m.matrixWorld)
    n+=p.count
    for(let i=0;i<p.count;i++){
      const {x,y,z}=point.fromBufferAttribute(p,i).applyMatrix4(matrix)
      const u=Math.abs(x),side=+(x>=0)
      depth=Math.max(depth,Math.abs(z))
      if(y>1.525)crown=Math.max(crown,u)
      if(y<.18)feet[side]=Math.max(feet[side],u)
      if(y>.20&&y<.62)calf[side]=Math.max(calf[side],u)
      if(y>.83&&y<1.23&&u<.14)middle++
      if(y>.74&&y<.945)hip=Math.max(hip,Math.min(.24,u))
      if(y>1.245&&y<1.43&&u<.23)stem=Math.max(stem,u)
      if(y>.62&&y<1.51&&u>span[side]){
        span[side]=u
        tipY[side]=y
      }
    }
  }
  const reach=(span[0]+span[1])*.5
  if(n<60||!middle||!hip||!stem||crown<.032||crown>Math.min(.305,.84*reach)
    ||Math.abs(span[0]-span[1])>.19*reach||reach<.191||reach>1.205||depth>.44
    ||feet.some(v=>v<.056||v>.35)||calf.some(v=>v<.053||v>.355))return
  const shoulder=clamp(stem*.9,.153,.213),leg=clamp((calf[0]+calf[1])*.26,.068,.144)
  const out=clamp((reach-shoulder)/.682,.025,1)
  const angle=reach<.315?0:reach>.5?Math.atan2(reach-shoulder,Math.max(0,1.365-(tipY[0]+tipY[1])*.5)):Math.asin(out)
  const dx=Math.sin(angle),down=Math.cos(angle)
  const points=new Map<Part,Vector3>()
  for(const name of ['hip','spine','thorax','neck','head'] as const)
    points.set(name,new Vector3(0,{hip:.90,spine:.90,thorax:1.154,neck:1.456,head:1.55}[name],0))
  for(const k of ['L','R'] as const){
    const s=k==='L'?-1:1
    const arm=(at:number)=>new Vector3(s*(shoulder+at*dx),1.365-at*down,0)
    points.set('arm'+k as Part,arm(0))
    points.set('sleeve'+k as Part,arm(.279))
    points.set('hand'+k as Part,arm(.525))
    points.set('thigh'+k as Part,new Vector3(s*leg,.9,0))
    points.set('shin'+k as Part,new Vector3(s*leg,.485,0))
    points.set('foot'+k as Part,new Vector3(s*leg,.105,0))
  }
  function weights(g:BufferGeometry){
    const p=g.getAttribute('position'),count=p.count,covered=new Uint8Array(count)
    const island=islands(g,shoulder)
    const indices=new Uint8Array(count*4),weights=new Float32Array(count*4)
    const armId=[id.armL,id.armR],elbowId=[id.sleeveL,id.sleeveR],palmId=[id.handL,id.handR]
    const legId=[id.thighL,id.thighR],kneeId=[id.shinL,id.shinR],soleId=[id.footL,id.footR]
    function blend(i:number,a:number,b:number,t:number,gain:number){
      indices[i]=a;indices[i+1]=b
      weights[i]=(1-t)*gain;weights[i+1]=t*gain
    }
    for(let i=0;i<count;i++){
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i),u=Math.abs(x),j=i*4,s=+(x>=0)
      const at=(u-shoulder)*dx+(1.365-y)*down
      const axisDistance=Math.hypot((u-shoulder)*down-(1.365-y)*dx,z*.86)
      const separate=island?.(i)
      const limb=separate===1?1:separate===-1?0:ramp(u,shoulder-.043,shoulder+.022)*ramp(at,-.058,.05)
        *(1-ramp(axisDistance,.09,.154))*(1-ramp(y,1.42,1.495))
      const trunk=1-limb
      if(y>1.445)covered[i]=1
      if(y>1.457)blend(j,id.neck,id.head,ramp(y,1.465,1.524),trunk)
      else if(y>1.36)blend(j,id.thorax,id.neck,ramp(y,1.393,1.455),trunk)
      else if(y>1.018)blend(j,id.spine,id.thorax,ramp(y,1.027,1.226),trunk)
      else if(y>.886)blend(j,id.hip,id.spine,ramp(y,.89,1.011),trunk)
      else if(y>.64)blend(j,legId[s],id.hip,ramp(y,.677,.879),trunk)
      else if(y>.31)blend(j,kneeId[s],legId[s],ramp(y,.409,.565),trunk)
      else blend(j,soleId[s],kneeId[s],ramp(y,.099,.182),trunk)
      if(!limb)continue
      if(at<.41)blend(j+2,armId[s],elbowId[s],ramp(at,.214,.34),limb)
      else blend(j+2,elbowId[s],palmId[s],ramp(at,.473,.561),limb)
    }
    g.setAttribute('skinIndex',new Uint8BufferAttribute(indices,4))
    g.setAttribute('skinWeight',new Float32BufferAttribute(weights,4))
    return covered
  }
  return {points,weights}
}
