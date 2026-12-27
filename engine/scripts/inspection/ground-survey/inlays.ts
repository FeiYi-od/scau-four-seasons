// SPDX-License-Identifier: MIT
// Compile only measured, authored details. Indices refer to the immutable
// WSP faces, before any drape children are appended. No world boxes or
// material searches are needed when another campus page streams in.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {SpatialPages} from '../../../src/adapters/mapGeometryPages'
import {loadSources} from '../../../src/content/load'
import {compile} from '../../../src/content/compiler'
import {surfaceFor} from '../../../src/content/surface'
import {alignJoints} from '../../../src/view/joints'
import {roadSurfaces} from '../../../src/view/roads'

export function survey(){
  const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,atlas=d.atlas!
  const pages=new SpatialPages(atlas,'.'),roads=roadSurfaces(atlas,true,s)
  const block=(page:string,index:number)=>{
    const ref=pages.locate({page,chunk:index,sourceFace:0})
    const {chunk,fragment,part,position,ink}=pages.blocks(ref)[index]
    const [count,x,y,z,q,material]=part
    assert.ok(material===0&&ink instanceof Uint8Array)
    const p=position.slice(),colour=ink.slice()
    s.layers?.elevation?.adjust(page,fragment,p)
    s.layers?.cuts?.render(page,chunk,fragment,p)
    s.layers?.roadbed?.render(page,chunk,fragment,p)
    alignJoints(s.shape.joins,p,x,y,z,q)
    s.layers?.fit?.render(page,chunk,fragment,p,colour)
    if(ref.level===0){
      roads.stitch(page,chunk,part,p)
      s.alignRoad?.(p,x,y,z,q)
      s.layers?.relief?.render(s,p,colour,x,y,z,q)
    }
    const face=(i:number)=>{
      const at=i*12
      const rgb=colour[at]*65536+colour[at+1]*256+colour[at+2]
      const code=colour[at+3]
      const points=[0,3,6].map(j=>{
        const k=9*i+j
        return [x+q*p[k],y+q*p[k+1],z+q*p[k+2]]
      })
      return {i,code,rgb,points}
    }
    return {chunk,page,part,fragment,count,p,ink:colour,face,frame:[fragment,count]}
  }
  return {atlas,block}
}
type Sample=ReturnType<typeof survey>
type Block=ReturnType<Sample['block']>
type Point=number[]
const distance=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const close=(a:number,b:number)=>Math.abs(a-b)<1e-6
const mm=(x:number)=>Math.round(1000*x)
const west='181bf4c80ada1e4e'
const flights:[string,number[]][]=[
  [west,[8,10]],['dc6b79a77f550a83',[41,42]],['1ecca4385c3d9ad7',[52,66,69,70]],
  ['49d77ae7fee307b5',[13]],['935ae8debb20fb43',[10,12,13,16,18]],['c2b4d1679051a357',[0]]
]
const porch:[string,number,number,number][]=[
  ['dfff048d3d0f1d71',58,1785,1984],['f92904fc2bd4b1c9',45,2033,2152]
]
type Frame={frame:number[];joints?:number[];returns?:number[][];lines?:number[][];cheek?:number[]}

// The lowest of design.py's three granite steps projects beyond the corner
// of the faculty landing. Only its exposed end belongs outside the wall.
function exposedEnd(step:Block,wall:Block){
  const panel=(b:Block,i:number,style:number,paint:number)=>{
    const {points:[a,c,d],code,rgb}=b.face(i),next=b.face(i+1)
    assert.ok(code===style&&next.code===style&&rgb===paint&&next.rgb===paint)
    assert.ok(a[1]===c[1]&&d[1]>c[1]&&distance(c,d)===0)
    assert.deepEqual(next.points,[a,d,[a[0],d[1],a[2]]])
    return [a,c,d]
  }
  const first=199
  const [a,b,top]=panel(step,first,40,0xa19f97)
  const [c,d,high]=panel(wall,2029,41,0x7e776a)
  const [,corner,upper]=panel(wall,2027,41,0x7e776a)
  assert.deepEqual(corner,c)
  assert.deepEqual(upper,[c[0],high[1],c[2]])
  assert.ok(c[1]<a[1]&&high[1]>top[1]&&close(top[1]-a[1],.171)&&Math.abs(distance(a,b)-.32)<.001)
  const length=distance(c,d),dx=(d[0]-c[0])/length,dz=(d[2]-c[2])/length
  const along=(p:Point)=>(p[0]-c[0])*dx+(p[2]-c[2])*dz
  const across=(p:Point)=>(p[0]-c[0])*dz-(p[2]-c[2])*dx
  assert.ok(Math.abs(across(a))<.0005&&Math.abs(across(b))<.0005)
  assert.ok(Math.abs(along(a)+.029)<.001&&along(b)>0&&along(b)<length)
  const [,x,y,z,q]=step.part
  const grid=(value:number)=>{
    const i=Math.round(value/q)
    assert.ok(close(value,q*i)&&i>=-32768&&i<32768)
    return i
  }
  return [first,...[a[0]-x,a[2]-z,b[0]-x,b[2]-z,a[1]-y,top[1]-y,c[0]-x,c[2]-z].map(grid)]
}
export function buildPlan({atlas,block}:Sample){
  const pieces:Record<string,Record<number,Frame>>={}
  const group=(b:Block):Frame=>(pieces[b.page]??={})[b.chunk]??={frame:b.frame}
  // models/xiyuan/architecture.js, 湖侧室外大台阶. The flared front is
  // the widest directed span on each tread. Landing bays are narrower.
  const edge=new Map<number,Point[]>()
  const stairs=flights.flatMap(([page,chunks])=>chunks.map(i=>block(page,i)))
  for(const b of stairs.filter(b=>b.page===west))for(let i=0;i<b.count;i++){
    const {rgb,code,points}=b.face(i),h=points[0][1]
    if(rgb!==0xe1edf2||code!==84||h< -2.9||h>2.2||points.some(p=>!close(p[1],h)))continue
    for(let j=0;j<3;j++){
      const right=points[j],left=points[(j+1)%3],pair=edge.get(mm(h))
      if(right[0]-left[0]>5&&(!pair||distance(pair[0],pair[1])<distance(left,right)))
        edge.set(mm(h),[left,right])
    }
  }
  const fronts=[...edge].sort(([a],[b])=>a-b).map(([h,[a,b]])=>[h,mm(a[0]),mm(a[2]),mm(b[0]),mm(b[2])])
  assert.equal(fronts.length,33)
  const counts=fronts.map(()=>[0,0,0,0])
  for(const b of stairs){
    const joints:number[]=[]
    for(let i=0;i<b.count;i++){
      const {rgb,code,points}=b.face(i)
      const style=[0x918779,0x8c8679,0x675f52,0x837c6f].indexOf(rgb)
      if(code!==0||style<0)continue
      const y=Math.max(...points.map(p=>p[1]))+(style===2?.02:0)
      const j=Math.round((y-fronts[0][0]/1000)*33/5)
      const [h,x,z,u,v]=fronts[j],len=Math.hypot(u-x,v-z)
      assert.ok(Math.abs(y*1000-h)<(style===3?25:3))
      for(const p of points){
        const dx=p[0]*1000-x,dz=p[2]*1000-z
        const across=(dx*(u-x)+dz*(v-z))/len,depth=(dx*(z-v)+dz*(u-x))/len
        assert.ok(across> -500&&across<len+500)
        assert.ok(style===2?Math.abs(depth)<4:depth<5&&depth> -460)
        if(style===3)assert.ok(depth> -55&&Math.min(Math.abs(across),Math.abs(len-across))<60)
      }
      counts[j][style]++
      if(joints.at(-1)===i)joints[joints.length-1]++
      else joints.push(i,i+1)
    }
    assert.ok(joints.length)
    group(b).joints=joints
  }
  // Exactly 3 transverse and 79 longitudinal joints per step, with
  // matching riser strips and one entire 12-face nosing box.
  for(const row of counts)assert.deepEqual(row,[6,158,158,12])

  // dorm_12_13/architecture.py arc_solid: the 22 mm tile starts on the
  // concrete. The underside duplicates the substrate. Reuse its indices
  // for the missing outer return; leave the top and the supports intact.
  type Side={b:Block;i:number;points:Point[]}
  const starts:Side[]=[],ends:Side[]=[],cap:Point[]=[],host:Point[]=[]
  for(const [page,chunk,first,last] of porch){
    const b=block(page,chunk)
    for(let i=0;i<first;i++){
      const {rgb,points}=b.face(i)
      if(rgb===0xaaa79f&&points.every(p=>close(p[1],6.62)))host.push(...points)
    }
    for(let i=first;i<=last;i++){
      const {code,rgb,points}=b.face(i)
      assert.ok(code===86&&rgb===0xd5cfc0)
      if(points.every(p=>close(p[1],6.642))){cap.push(...points);continue}
      assert.ok(points.every(p=>close(p[1],6.62)))
      const a=distance(points[0],points[1]),c=distance(points[1],points[2])
      assert.ok(Math.min(a,c)<.11&&Math.max(a,c)>2.3)
      const sides=a<c?starts:ends
      sides.push({b,i,points})
    }
  }
  assert.equal(cap.length,480)
  assert.equal(host.length,480)
  assert.equal(starts.length,80)
  assert.equal(ends.length,80)
  for(const a of starts){
    const j=ends.findIndex(e=>distance(a.points[0],e.points[0])<.002&&distance(a.points[2],e.points[1])<.002)
    assert.notEqual(j,-1)
    const end=ends.splice(j,1)[0]
    const l=end.points[2],r=end.points[1]
    assert.ok(distance(l,r)>.09&&distance(l,r)<.102)
    for(const p of [...a.points,l]){
      assert.ok(cap.some(q=>distance(p,q)<.002))
      assert.ok(host.some(q=>distance(p,q)<.022))
    }
    // Use the same measured endpoints on both halves across page borders.
    for(const {b,i} of [a,end]){
      const [,x,,z,q]=b.part
      const local=(p:Point)=>[Math.round((p[0]-x)/q),Math.round((p[2]-z)/q)]
      const rows=group(b).returns??=[]
      rows.push([i===a.i?i:-i,...local(l),...local(r)])
    }
  }
  // The two sloping triangles carry the eleven stripes, including one
  // straddling the diagonal. Use the same 6 mm build-up as roadbed/gate.ts.
  const road=block('1b6cd0250ce9248a',8),paint=block('0a59eb1b7d8a6df2',9)
  const panels=[1090,1091].map(i=>road.face(i))
  const [, ,origin,,step]=paint.part
  function stripe(p:Point){
    for(const {points:[a,b,c],rgb,code} of panels){
      assert.ok(rgb===0x777773&&code===5)
      const cross=(u:Point,v:Point)=>(u[0]-a[0])*(v[2]-a[2])-(u[2]-a[2])*(v[0]-a[0])
      const u=cross(p,c)/cross(b,c),v=cross(b,p)/cross(b,c)
      if(Math.min(u,v,1-u-v)< -1e-7)continue
      const base=a[1]*(1-u-v)+b[1]*u+c[1]*v
      assert.ok(Math.abs(base-p[1])<.02)
      return Math.round((base+.006-origin)/step)
    }
    throw Error('Unseated crossing stripe')
  }
  group(paint).lines=Array.from({length:22},(_,j)=>{
    const {i,rgb,code,points}=paint.face(1757+j)
    assert.ok(rgb===0xedece0&&code===0)
    return [i,...points.map(stripe)]
  })
  const granite=block('70333494854c8a61',0)
  group(granite).cheek=exposedEnd(granite,block('9b6281fdb8939ffd',11))
  const layer=(name:string)=>atlas.layers!.find(f=>f.path==='campus/'+name+'.bin.gz')!.sha256
  return {geometry:atlas.geometry.sha256,sitefit:layer('sitefit'),roadbed:layer('roadbed'),fronts,pieces}
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const plan=buildPlan(survey())
  const out=process.argv[2]
  if(!out||out==='--check')assert.deepEqual(plan,JSON.parse(readFileSync('src/view/grounds/inlays.json','utf8')))
  else writeFileSync(out,JSON.stringify(plan)+'\n',{flag:'wx'})
  console.log('Verified',plan.fronts.length,'treads, 80 porch returns, 11 stripes, 1 granite end')
}
