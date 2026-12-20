// SPDX-License-Identifier: MIT
// Guides address a 2172 x 724 sheet. The cage's units are millimetres,
// +Z points at the front camera, +X is to the right in the artwork.
export const panel=724
type XY=[number,number]
type XYZ=[number,number,number]
export type Guides={
  centres:[number,number,number,number]
  pixelsPerMm:number
  eye:XY[]
  lid:XY[]
  jaw:[number,number,number,number][]
  profile:[number,number,number][]
  crown:XY
  nape:XY
}
export const round=(x:number)=>{
  if(!Number.isFinite(x))throw Error('测量值无效')
  return Math.round(x*1000)/1000
}
export function framing(g:Guides,angle:number){
  const [front,cy,side,back]=g.centres,s=g.pixelsPerMm,rad=angle*Math.PI/180
  // The fourth angle has no reference. Centre it about the cranial axis
  // 74 mm behind the glabella, keeping the same millimetre scale.
  const cx=angle===0?front:angle===90?side-panel:angle===180?back-2*panel:panel/2-74*s*Math.sin(rad)
  if(!(s>0&&s<10&&cx>0&&cx<panel&&cy>0&&cy<panel))throw Error('三视图标尺或原点无效')
  function project([x,y,z]:XYZ):XY{return [cx+s*(x*Math.cos(rad)-z*Math.sin(rad)),cy-s*y]}
  return {s,cx,cy,rad,project}
}
function stats(values:number[]){
  if(!values.length)throw Error('没有可比较的采样点')
  const sorted=values.slice().sort((a,b)=>a-b)
  return {n:values.length,mean:round(values.reduce((a,b)=>a+b)/values.length),
    p95:round(sorted[Math.ceil(values.length*.95)-1]),max:round(sorted.at(-1)!)}
}

/** Measure fixed vertex correspondences, never a nearest-point fit.
 * The three neck transition points bend into the rig, so keep them
 * apart from the chin. The jaw guide contains right-side anchors only. */
export function anchors(g:Guides,indices:Record<number,number>,get:(i:number)=>XYZ){
  const front=framing(g,0),side=framing(g,90)
  const point=(region:string,id:number,target:XY,project:(p:XYZ)=>XY)=>{
    if(!Number.isInteger(indices[id]))throw Error('标记缺少烘焙编号 '+id)
    const value=project(get(indices[id])),dx=value[0]-target[0],dy=value[1]-target[1]
    return {region,id,vertex:indices[id],target,at:value.map(round),
      dx:round(dx),dy:round(dy),error:round(Math.hypot(dx,dy))}
  }
  const jaw=g.jaw.map(([id,x,y])=>point('jaw',id,[x,y],front.project))
  const profile=g.profile.map(([id,x,y])=>
    point([787,791,797].includes(id)?'neck':'profile',id,[x-panel,y],side.project))
  const chin=profile.find(p=>p.id===5296)!,nose=profile.find(p=>p.id===294)!
  const width=jaw.find(p=>p.id===12038)!
  const section=(region:string)=>stats(profile.filter(p=>p.region===region).map(p=>p.error))
  return {jaw,profile,groups:{jaw:stats(jaw.map(p=>p.error)),profile:section('profile'),neck:section('neck')},
    chinY:chin.dy,noseX:nose.dx,span:round((width.at[0]-front.cx)*2),spanTarget:(width.target[0]-front.cx)*2}
}
function interpolate(curve:XY[],x:number){
  const hi=curve.findIndex(p=>p[0]>=x)
  if(hi<0)return curve.at(-1)![1]
  if(!hi)return curve[0][1]
  const a=curve[hi-1],b=curve[hi]
  return a[1]+(x-a[0])/(b[0]-a[0])*(b[1]-a[1])
}

/** The two canthi are shared by the lid loops but stored in tag 10.
 * Report positive openings and inverted overlap independently. */
export function eyeGap(tags:Uint8Array,get:(i:number)=>XYZ,sign:number){
  const top:XY[]=[],bottom:XY[]=[]
  tags.forEach((t,i)=>{
    if(t!==10&&t!==13)return
    const [x,y]=get(i)
    if(x*sign>0)(t===10?top:bottom).push([x*sign,y])
  })
  top.sort((a,b)=>a[0]-b[0])
  if(top.length<3||bottom.length<1)throw Error('缺少眼帘边环')
  const start=top[0],end=top.at(-1)!
  bottom.push(start,end)
  bottom.sort((a,b)=>a[0]-b[0])
  const gap=[...top,...bottom].map(([x])=>interpolate(top,x)-interpolate(bottom,x))
  return {opening:round(Math.max(...gap)),overlap:round(-Math.min(...gap)),top,bottom}
}
export function eyes(g:Guides,tags:Uint8Array,get:(i:number)=>XYZ){
  const {cx,cy,s}=framing(g,0)
  const right=eyeGap(tags,get,1),left=eyeGap(tags,get,-1)
  const compare=(target:XY[],actual:XY[])=>target.map(([x,y],i)=>{
    // Match by fraction between canthi. This also records shifts in
    // eye spacing, which a nearest vertical sample would hide.
    const f=(x-target[0][0])/(target.at(-1)![0]-target[0][0])
    const u=actual[0][0]+f*(actual.at(-1)![0]-actual[0][0])
    const px=cx+s*u,py=cy-s*interpolate(actual,u)
    return {id:i,rim:target===g.eye?'upper':'lower',target:[x,y],at:[round(px),round(py)],error:round(Math.hypot(px-x,py-y))}
  })
  const markers=[...compare(g.eye,right.top),...compare(g.lid,right.bottom)]
  return {opening:Math.max(right.opening,left.opening),overlap:Math.max(right.overlap,left.overlap),
    markers,error:stats(markers.map(p=>p.error))}
}

// First/last contiguous run of >=3 pixels, rejecting isolated fringe specks.
// No rescaling or recentering. Rows with no valid span stay explicitly null.
export type Span=XY|null
export function outline(rgba:Uint8ClampedArray,art=false,side=panel){
  const bg=[0,0,0]
  if(art)for(let y=0;y<8;y++)for(let x=0;x<8;x++)
    for(let k=0;k<3;k++)bg[k]+=rgba[4*(side*y+x)+k]/64
  const spans:Span[]=[]
  for(let y=0;y<side;y++){
    let l=-1,r=-1,run=0
    for(let x=0;x<side;x++){
      const i=4*(y*side+x)
      const hit=art?(rgba[i]-bg[0])**2+(rgba[i+1]-bg[1])**2+(rgba[i+2]-bg[2])**2>42**2:rgba[i+3]>=128
      run=hit?run+1:0
      if(run>=3){if(l<0)l=x-run+1;r=x}
    }
    spans.push(l<0?null:[l,r])
  }
  return spans
}
export function silhouette(g:Guides,source:Span[],actual:Span[],head:Span[]=actual){
  const band=(a:number,b:number)=>{
    const distances:number[]=[]
    let missing=0,extra=0
    for(let i=a;i<b;i++){
      const ref=source[i],got=actual[i]
      if(!ref&&got)extra++
      if(ref&&!got)missing++
      if(ref&&got)distances.push(Math.abs(got[0]-ref[0]),Math.abs(got[1]-ref[1]))
    }
    return {start:a,end:b,missing,extra,error:distances.length?stats(distances):null}
  }
  const eye=g.centres[1],chin=g.profile.find(([id])=>id===5296)![2]
  const broad=(spans:Span[])=>Math.max(...spans.slice(0,chin).map(row=>row?row[1]-row[0]+1:0))
  return {width:broad(head),target:broad(source),top:actual.findIndex(Boolean),topTarget:source.findIndex(Boolean),
    upper:band(0,eye),middle:band(eye,chin),lower:band(chin,panel)}
}
