// SPDX-License-Identifier: MIT
import {ShapeUtils,Vector2} from 'three'

/** The Mint scan welds the distal pads. These six open paths follow existing
 * edges from the back of each web, around the fingertip, to the palm. IDs
 * refer to the original packed vertices, before the socket pass. */
const webs=[
  [12281,12177,12175,12173,12069,12022,11992,11989,12009,12007,12044,12148,12241,12324,12390],
  [12461,12414,12413,12353,12350,12348,12270,12267,12157,12247,12329,12397,12446,12445],
  [12533,12566,12563,12560,12519,12553],
  [1506,1504,1432,1363,1301,1254,1194,1190,1188,1243,1291,1352,1416,1481,1532],
  [1437,1369,1307,1262,1211,1165,1167,1227,1281,1339,1409,1477,1476],
  [1444,1377,1331,1326,1400,1467]
]
type Geometry={pos:Float32Array;normals:Int8Array;uv:Uint16Array;index:Uint16Array}
type Node={root:number;fan:{corner:number;next:number;prev:number}[]}

/** A long diagonal from web to pad cuts through the middle joint as
 * soon as it bends. Of all consistently wound triangulations, choose
 * the shortest internal edges and favour cuts across the finger. */
function closePad(curve:Vector2[]){
  const n=curve.length,clockwise=ShapeUtils.isClockWise(curve)
  const costs=new Float64Array(n*n),split=new Int16Array(n*n)
  for(let span=2;span<n;span++)for(let a=0;a<n-span;a++){
    const c=a+span,A=curve[a],C=curve[c]
    let best=Infinity
    for(let b=a+1;b<c;b++){
      const B=curve[b]
      const area=(B.x-A.x)*(C.y-A.y)-(B.y-A.y)*(C.x-A.x)
      if(clockwise?area>=0:area<=0)continue
      const cost=costs[n*a+b]+costs[n*b+c]
      if(cost<best){best=cost;split[n*a+c]=b}
    }
    costs[n*a+c]=best+(C.x-A.x)**2+3*(C.y-A.y)**2
  }
  if(!Number.isFinite(costs[n-1]))return ShapeUtils.triangulateShape(curve,[])
  const result:number[][]=[]
  function trace(a:number,c:number){
    if(c-a<2)return
    const b=split[n*a+c]
    result.push(clockwise?[a,c,b]:[a,b,c])
    trace(a,b);trace(b,c)
  }
  trace(0,n-1)
  return result
}

/** Split each vertex fan along the intended edge. Seal both new side walls
 * with their own normals and the original UV and skin weights. Each duplicate
 * remains at its original hand's hinge throughout a grip, in either camera. */
export function fingers(raw:Int16Array,body:Geometry,sleeve:Float32Array,joints:Uint8Array,weights:Float32Array){
  const start=body.pos.length/3,max=start+3*webs.flat().length
  const pos=new Float32Array(max*3),norm=new Int8Array(max*3)
  const uv=new Uint16Array(max*2),skin=new Uint8Array(max*4),mass=new Float32Array(max*4)
  const arm=new Float32Array(max)
  const ix=new Uint16Array(body.index.length+webs.reduce((n,list)=>n+6*(list.length-2),0))
  pos.set(body.pos);norm.set(body.normals);uv.set(body.uv);ix.set(body.index)
  skin.set(joints);mass.set(weights);arm.set(sleeve)
  const targets=new Map<number,Node>(),byId=new Map<number,Node>()
  const tag=(j:number)=>raw[3*j]+raw[3*j+1]*65536+raw[3*j+2]*4294967296
  for(const root of webs.flat())targets.set(tag(root),{root,fan:[]})
  const welded=new Map<number,number>()
  for(let i=0;i<raw.length/3;i++)if(sleeve[i]>.95&&pos[3*i+1]<.84){
    const key=tag(i),node=targets.get(key)
    if(!welded.has(key))welded.set(key,node?.root??i)
    if(node)byId.set(i,node)
  }
  const root=(i:number)=>welded.get(tag(i))??i
  for(let i=0;i<body.index.length;i+=3){
    for(let k=0;k<3;k++){
      const node=byId.get(ix[i+k])
      if(node)node.fan.push({corner:i+k,next:root(ix[i+(k+1)%3]),prev:root(ix[i+(k+2)%3])})
    }
  }
  let count=start,faces=body.index.length
  function copy(i:number){
    const j=count++
    pos.copyWithin(3*j,3*i,3*i+3)
    norm.copyWithin(3*j,3*i,3*i+3)
    uv.copyWithin(2*j,2*i,2*i+2)
    skin.copyWithin(4*j,4*i,4*i+4)
    mass.copyWithin(4*j,4*i,4*i+4)
    arm[j]=arm[i]
    return j
  }
  const orient=(i:number,x:number,y:number,z:number)=>{
    const scale=127/Math.hypot(x,y,z)
    norm[3*i]=Math.round(x*scale)
    norm[3*i+1]=Math.round(y*scale)
    norm[3*i+2]=Math.round(z*scale)
  }
  for(const [web,path] of webs.entries()){
    const s=web<3?1:-1,pinky=web%3===2
    const walls=[[path[0]],[path[0]]]
    for(let k=1;k<path.length-1;k++){
      const node=byId.get(path[k])!
      const fan=node.fan
      let dir=path[k+1]
      const following=new Set<number>()
      while(dir!==path[k-1]){
        const f=fan.find(q=>q.next===dir)
        if(!f||following.has(f.corner))throw Error('Broken hand seam at '+path[k])
        following.add(f.corner)
        dir=f.prev
      }
      const seen=new Map<number,number>()
      const wall=[-1,-1]
      const {pos:p,normals:n}=body,i=path[k]
      const y=p[i*3+1]
      const length=Math.min(1,Math.max(0,(.802-y)/(pinky?.032:.043)))
      const z=[.006,.0335,.056][web%3]-.069*(y-.752)
      const bias=Math.max(-.0024,Math.min(.0024,.52*(z-p[i*3+2])))
      for(const f of fan){
        const side=following.has(f.corner)?0:1
        const slot=body.index[f.corner]
        const key=slot*2+side
        let j=seen.get(key)
        if(j===undefined){
          j=seen.has(slot*2+1-side)?copy(slot):slot
          seen.set(key,j)
          const sign=side===0?-s:s
          pos[3*j+2]=p[3*i+2]+length*(bias+sign*(pinky?.00144:.00262))
          orient(j,n[3*slot],n[3*slot+1],n[3*slot+2]-sign*52*length)
          wall[side]=j
        }
        ix[f.corner]=j
      }
      for(let side=0;side<2;side++)walls[side].push(wall[side])
    }
    for(const [side,edge] of walls.entries()){
      edge.push(path[path.length-1])
      const ids=edge.map(copy)
      // Opposite fingertip edges belong to different atlas islands.
      // Sampling across them would paint clothing colours in the gap.
      for(const j of ids){
        uv[2*j]=body.uv[2*path[0]]
        uv[2*j+1]=body.uv[2*path[0]+1]
      }
      const curve=ids.map(j=>new Vector2(pos[3*j],pos[3*j+1]))
      const positive=ShapeUtils.isClockWise(curve)===(side===0)
      const sign=side===0?s:-s
      // At the two web roots, continue the uncut palm's normal across
      // both walls. The normals separate as the gap widens.
      for(const j of ids.slice(1,-1)){
        const rise=Math.min(1,Math.max(0,(.801-pos[j*3+1])/(pinky?.025:.041)))
        const weight=1-.72*rise
        orient(j,norm[3*j]*weight,norm[3*j+1]*weight,norm[3*j+2]*weight+sign*127*rise)
      }
      const faces2=closePad(curve)
      if(faces2.length!==ids.length-2)throw Error('Open finger surface at '+web)
      for(const [a,b,c] of faces2){
        ix[faces++]=ids[a];ix[faces++]=ids[positive?b:c];ix[faces++]=ids[positive?c:b]
      }
    }
  }
  // The source weld runs to the very end of each index. The pad left
  // after the cut tapers into that side of the nail. Bring its centre
  // back onto the distal axis and round both sides of the closing seam.
  for(let j=0;j<count;j++){
    if(arm[j]<.95||pos[3*j+1]>.775)continue
    const i=j*3,s=Math.sign(pos[i]),x=Math.abs(pos[i])-.269,y=pos[i+1]-.742
    const along=.68*x+.733*y,side=.733*x-.68*y
    const ray=pos[i+2]+.069*(pos[i+1]-.752)
    if(along>.012||ray>.0055||x<-.028)continue
    const t=Math.max(0,Math.min(1,(.012-along)/.021))
    const arc=t*t*(3-2*t)
    const change=.0048*arc*Math.max(0,Math.min(1,(.0055-ray)/.0048))
    pos[i+2]-=change
    const h=Math.min(0,along)*.75
    const a=s*(.68*h+.733*side),b=.733*h-.68*side,c=1.36*(ray-change+.0028)
    const u=.73*arc,v=127*u/Math.max(.0001,Math.hypot(a,b,c))
    orient(j,norm[i]*(1-u)+a*v,norm[i+1]*(1-u)+b*v,norm[i+2]*(1-u)+c*v)
  }
  return {pos:pos.subarray(0,count*3),normal:norm.subarray(0,count*3),uv:uv.subarray(0,count*2),
    sleeve:arm.subarray(0,count),joints:skin.subarray(0,count*4),weights:mass.subarray(0,count*4),index:ix}
}
