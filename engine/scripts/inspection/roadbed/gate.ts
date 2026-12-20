// SPDX-License-Identifier: MIT
// The southwest forecourt is part of the life mesh. Its first paving bay
// ends abruptly above the roadway, including both white edges and one
// yellow dash. Match the two end corners to the measured approach.
import assert from 'node:assert/strict'
import type {Vec} from '../../../src/content/schema'
import type {SurfaceData} from '../../../src/content/surface'
import type {RoadCorrection} from '../../../src/content/roadbed'
import {avenue,approach,profile,sidewalk,type survey} from './source'

export function gate(s:SurfaceData,source:ReturnType<typeof survey>){
  const end=source.src.find(f=>f.sourceFace===152462&&f.colour===avenue)!
  assert.equal(end.group,2)
  const [back,right,left]=end.p,zone={x:(right[0]+left[0])/2,z:(right[2]+left[2])/2,r:12}
  const mesh=profile(source,zone)
  const a=right[0]-left[0],b=right[2]-left[2],c=back[0]-left[0],d=back[2]-left[2],det=a*d-b*c
  const uv=([x,,z]:Vec)=>[((x-left[0])*d-(z-left[2])*c)/det,((z-left[2])*a-(x-left[0])*b)/det]
  function support([x,y,z]:Vec){
    const surfaces=mesh.column(x,z).filter(f=>[approach,sidewalk].includes(f.colour))
    const base=Math.max(s.height(x,z),...surfaces.map(v=>v.top))
    assert.ok(y-base>.13&&y-base<.31)
    return {x,z,original:y,target:base+.016,witness:surfaces[0]?.stamp}
  }
  const L=support(left),R=support(right)
  const patches:RoadCorrection[]=[]
  const touched=new Set<number>(),paint=new Set<string>()
  for(const ref of source.pages.near(zone.x,zone.z,zone.r))for(const block of source.pages.blocks(ref)){
    const {part:[n,bx,by,bz,h,m],ink,position:p,chunk,fragment}=block
    if(m!==0)continue
    const lower:RoadCorrection['lower']=[]
    for(let face=0;face<n;face++){
      const j=9*face,i=12*face,rgb=ink[i]*65536+ink[i+1]*256+ink[i+2],kind=ink[i+3]
      const asphalt=kind===5&&rgb===avenue,mark=kind===0&&(rgb===0xdfdcd3||rgb===0xe0bd66)
      if(!asphalt&&!mark)continue
      for(let k=j;k<j+9;k+=3){
        const x=bx+h*p[k],y=by+h*p[k+1],z=bz+h*p[k+2],[u,v]=uv([x,y,z])
        if(u<-.001||u>1.001||v<-.001||v>.999)continue
        let target:number
        if(asphalt){
          const match=mesh.column(x,z).find(f=>f.stamp.page===ref.page&&f.stamp.chunk===chunk&&f.stamp.face===face)
          assert.ok(match?.stamp.sourceFace===152461||match?.stamp.sourceFace===152462)
          assert.ok(Math.abs(v)<.001&&(Math.abs(u)<.001||Math.abs(u-1)<.001))
          touched.add(match.stamp.sourceFace)
          target=u<.5?L.target:R.target
        }else{
          // First triangle spans the back edge, second spans the front.
          const epsilon=Math.max(0,.001-v)
          const top=mesh.column(x+epsilon*c,z+epsilon*d).find(f=>f.colour===avenue)
          if(!top||Math.abs(top.top-y)>.045)continue
          assert.ok(top.stamp.sourceFace===152461||top.stamp.sourceFace===152462)
          const edge=Math.max(0,Math.min(1-v,u))
          target=top.top-edge*(R.original-R.target)-(1-v-edge)*(L.original-L.target)+.006
          paint.add(ref.page+'/'+chunk+'/'+face)
        }
        const value=Math.round((target-by)/h)
        assert.ok(value>=-32768&&!s.layers?.elevation?.component(ref.page,fragment+face))
        if(value<p[k+1])lower.push([k/3,p[k+1],value])
      }
    }
    if(lower.length)patches.push({page:ref.page,chunk,fragment,faces:n,lower})
  }
  assert.equal(touched.size,2)
  assert.equal(paint.size,6)
  return {patches,proof:{L,R,paint:[...paint]}}
}
