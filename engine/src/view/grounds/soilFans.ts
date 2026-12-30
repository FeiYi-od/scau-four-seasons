// SPDX-License-Identifier: MIT
import type {SurfaceData} from '../../content/surface'
import {assembleEntrance} from './entrance'
import {joinGroundEdges} from './groundEdges'
import {zhumingTurf} from './zhuming'
import {courtApron} from '../../content/courtBeds'
import type {Fragment} from '../pageGeometry'
import {signedPaving,edgeWeights} from '../../content/pavingBed'
import {qilinPaint} from './qilinPaint'

/** Reconstruct just the signed split decisions. Commands address the active
 * triangles after old tree, verge and track edits. Each split adds pairs,
 * so every pick still resolves to its original Blender triangle. */
export function soilFans(s:SurfaceData,key:string,chunk:number,fragment:number,part:Fragment,
    p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
  const soil=bakeSoil(s,key,chunk,fragment,part,p,ink,parents)
  const entry=assembleEntrance(s,key,chunk,fragment,part,soil?.position??p,soil?.ink??ink,soil?.parents??parents)
  if(entry)entry.extra+=soil?.extra??0
  const base=entry??soil
  const edges=joinGroundEdges(s,key,chunk,fragment,part,base?.position??p,base?.ink??ink,base?.parents??parents)
  if(edges)edges.extra+=base?.extra??0
  const active=edges??base
  if(edges&&chunk===5&&poolWalkReserve(s,key))return poolWalk(s,part,edges)
  const skin=zhumingTurf(s,key,part,active?.position??p,active?.ink??ink)
  return skin?{...skin,parents:active?.parents??parents,extra:active?.extra??0}:active
}

// Four long edges cross the two breaks in the lawn below the stone
// walk. Each receives two new corners on each of its incident faces.
const poolExtra=16
// Only the installed edge batch has the child of face 106 at slot 1867.
// Earlier surveys and unmounted grounds retain their own face counts.
export function poolWalkReserve(s:SurfaceData,page:string){
  return page==='63a978b7546dacd5'&&s.layers?.relief?.groundEdges?.get(page,5)?.[5]===3404384820?poolExtra:0
}

function poolWalk(s:SurfaceData,part:Fragment,base:{position:Int16Array;ink:Uint8Array;parents?:Uint32Array;extra:number}){
  const [n,x,y,z,q]=part
  const {position:p,ink,parents}=base
  const out=new Int16Array(p.length+poolExtra*9),colour=new Uint8Array(ink.length+poolExtra*12)
  const ids=new Uint32Array((out.length/9-n)/2)
  out.set(p);colour.set(ink)
  if(parents)ids.set(parents)
  let end=p.length/9
  // The old turf spans both breaks of the 2 m grid. Keep its ends,
  // the original stone and the parent used for each pick. Split the
  // grass only, before sportsWsp drapes it on the finished ground.
  const grass=[153,183,97,4]
  const split=(i:number,start:number,both:boolean)=>{
    const parent=i<n?i:ids[(i-n)>>1]
    const vertex=(j:number)=>out.slice(9*i+3*j,9*i+3*j+3)
    const a=vertex(start),b=vertex((start+1)%3),c=vertex((start+2)%3)
    if(i>=n&&parent!==106||!colour.subarray(12*i,12*i+12).every((v,k)=>v===grass[k%4]))
      throw Error('Stale pool lawn')
    const at=(v:Int16Array,level:number)=>{
      const t=((level-z)/q-a[2])/(v[2]-a[2])
      if(!(t>0&&t<1))throw Error('Stale pool walk edge')
      const u=Math.round(a[0]+(v[0]-a[0])*t)
      return [u,Math.round((s.height(x+q*u,level)-.005-y)/q),Math.round((level-z)/q)]
    }
    const first=a[2]<b[2]?-200:-198,last=first===-200?-198:-200
    const d=at(b,first),e=at(b,last)
    const f=both?at(c,first):c,g=both?at(c,last):c
    const corners=both?[a,d,f,d,e,g,d,g,f,e,b,c,e,c,g]:[a,d,c,d,e,c,e,b,c]
    for(let j=0;j<corners.length;j+=3){
      const target=j?end++:i
      for(let k=0;k<3;k++)out.set(corners[j+k],9*target+3*k)
      if(j){
        ids[(target-n)>>1]=parent
        colour.copyWithin(12*target,12*i,12*i+12)
      }
    }
  }
  split(46,0,true);split(48,0,true);split(63,0,false)
  split(106,1,true);split(1867,2,false)
  if(end*9!==out.length)throw Error('Pool lawn reservation mismatch')
  return {position:out,ink:colour,parents:ids,extra:base.extra+poolExtra}
}

function bakeSoil(s:SurfaceData,key:string,chunk:number,fragment:number,part:Fragment,
    p:Int16Array,ink:Uint8Array,parents?:Uint32Array){
  const data=s.layers?.relief?.fan(key,chunk)
  if(!data)return
  const [,,,original,before,extra,edits,seams]=data,[n,x,y,z,q,kind]=part
  if(n!==original||data[2]!==fragment||q>.002||kind!==0||before*9!==p.length||before*12!==ink.length||
     n+2*(parents?.length??0)!==before)throw Error('Stale relief mesh '+key+'/'+chunk)
  const out=new Int16Array((before+extra)*9),colour=new Uint8Array((before+extra)*12)
  const ids=new Uint32Array((before+extra-n)/2)
  out.set(p);colour.set(ink)
  if(parents)ids.set(parents)
  const fan=new Int16Array(30)
  const sample=(k:number,u:number,v:number)=>{
    // Every page can represent the 2 mm lattice. Resolve a canonical
    // edge in world space, independent of its direction and local origin.
    const east=Math.round((x+u*q)*500)/500,south=Math.round((z+v*q)*500)/500
    const a=Math.round((east-x)/q),b=Math.round((south-z)/q)
    const level=Math.round((s.height(east,south)-.005)*500)/500
    const c=Math.round((level-y)/q)
    if(Math.max(Math.abs(a),Math.abs(b),Math.abs(c))>=32768)throw Error('Relief fan overflow')
    fan[k]=a;fan[k+1]=c;fan[k+2]=b
  }
  let end=before
  for(const v of edits){
    const i=Math.floor(v/8),at=9*i,paint=12*i
    const code=ink[paint+3]
    if(code!==4&&code!==7&&code!==8)throw Error('Non-soil relief fan')
    const parent=i<n?i:parents![Math.floor((i-n)/2)]
    let limit=0
    for(let j=0;j<3;j++){
      const a=at+j*3,b=at+(j===2?0:j*3+3)
      fan[limit++]=p[a];fan[limit++]=p[a+1];fan[limit++]=p[a+2]
      if(v&(1<<j)){
        sample(limit,(2*p[a]+p[b])/3,(2*p[a+2]+p[b+2])/3)
        sample(limit+3,(p[a]+2*p[b])/3,(p[a+2]+2*p[b+2])/3)
        limit+=6
      }
    }
    sample(limit,(p[at]+p[at+3]+p[at+6])/3,(p[at+2]+p[at+5]+p[at+8])/3)
    for(let j=0;j<limit;j+=3){
      const t=j===0?i:end++
      if(t>=before)ids[Math.floor((t-n)/2)]=parent
      const a=t*9,b=(j+3)%limit
      for(let u=0;u<3;u++){
        out[a+u]=fan[j+u];out[a+3+u]=fan[b+u];out[a+6+u]=fan[limit+u]
      }
      colour.set(ink.subarray(paint,paint+12),12*t)
    }
  }
  const approach=signedPaving(data,ink)
  const paintTrim=qilinPaint(key,chunk,part,seams,ink)
  for(const [i,expected,patch,paving]of seams){
    const k=9*i,paint=12*i,code=ink[paint+3]
    // Surveyed shoreline cuts also own their untextured paving and
    // stone coping. Never edit a facade, a water face or a mixed palette.
    const apron=code===0&&((ink[paint]===181&&ink[paint+1]===173&&ink[paint+2]===153)||
      (ink[paint]===179&&ink[paint+1]===171&&ink[paint+2]===146))&&
      ink.subarray(paint+4,paint+12).every((v,j)=>v===ink[paint+j%4])
    const court=code===0&&!apron&&!paving&&s.layers?.relief?.spec?.terraces&&
      courtApron(key,chunk,i,x,y,z,q,expected,patch,ink,paint)
    if(!apron&&!court&&!paintTrim&&!approach?.has(i)&&code!==4&&code!==7&&code!==8||!expected.every((v,j)=>p[k+j]===v))
      throw Error('Stale seam '+key+'/'+chunk+'/'+i)
    const parent=i<n?i:parents![Math.floor((i-n)/2)]
    if(!patch.length){
      // Retain the immutable parent ordinal, but rasterise no obsolete face.
      out.copyWithin(k+3,k,k+3)
      out.copyWithin(k+6,k,k+3)
      continue
    }
    for(let j=0;j<patch.length;j+=9){
      const t=j===0?i:end++
      if(t>=before)ids[Math.floor((t-n)/2)]=parent
      for(let a=0;a<9;a++)out[t*9+a]=patch[j+a]
      if(paving)colour.set([181,173,153,0,181,173,153,0,181,173,153,0],12*t)
      else if(j)colour.set(ink.subarray(paint,paint+12),12*t)
      if(approach?.has(i))edgeWeights(expected,patch,j,ink,paint,colour,t)
      if(apron&&!paving&&ink[paint]===179){
        // Reuse the existing stone slab finish, including rain and light.
        for(let u=3;u<12;u+=4)colour[t*12+u]=88
      }
    }
  }
  if(end!==before+extra)throw Error('Relief fan reservation mismatch')
  // An in-place grade edit may share a chunk with a filtered tree.
  // It creates no child faces. An empty address array would incorrectly
  // claim the whole chunk and prevent the planting index from loading.
  return {position:out,ink:colour,parents:ids.length?ids:undefined,extra}
}
