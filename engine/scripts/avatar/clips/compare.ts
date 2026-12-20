// SPDX-License-Identifier: MIT
import {basename,resolve} from 'node:path'
import {readFileSync,statSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {clipSample,joints,readClip,sampleClip,type MotionClip,type Rotation} from '../../../src/systems/clips'
import {loadTake} from './load'
import {bakeClip} from './bake'

function angle(a:Rotation,b:Rotation){
  const dot=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3]
  return 360/Math.PI*Math.acos(Math.min(1,Math.abs(dot)))
}
const peak=()=>({degrees:0,joint:'',frame:0})
function record(r:ReturnType<typeof peak>,degrees:number,joint:string,frame:number){
  if(degrees>r.degrees)Object.assign(r,{degrees,joint,frame})
}

/** Compare at matched phase including both end frames. Retain both clocks:
 * matching poses alone do not imply that the timing survived conversion. */
export function compareClips(a:MotionClip,b:MotionClip){
  const frames=Math.max(a.frames.length,b.frames.length)
  const rotation=peak(),stepA=peak(),stepB=peak()
  let maxRootMetres=0,maxHipMetres=0,contactDifferences=0
  let x=clipSample(),y=clipSample(),prevX=clipSample(),prevY=clipSample()
  for(let frame=0;frame<frames;frame++){
    const u=frame/(frames-1)
    sampleClip(a,u*a.duration,false,x)
    sampleClip(b,u*b.duration,false,y)
    if(x.contact!==y.contact)contactDifferences++
    maxRootMetres=Math.max(maxRootMetres,Math.hypot(x.root[0]-y.root[0],x.root[1]-y.root[1],x.root[2]-y.root[2]))
    maxHipMetres=Math.max(maxHipMetres,Math.hypot(x.hip[0]-y.hip[0],x.hip[1]-y.hip[1],x.hip[2]-y.hip[2]))
    for(const k of joints){
      record(rotation,angle(x.q[k],y.q[k]),k,frame)
      if(frame){
        record(stepA,angle(prevX.q[k],x.q[k]),k,frame)
        record(stepB,angle(prevY.q[k],y.q[k]),k,frame)
      }
    }
    const first=prevX,second=prevY
    prevX=x
    prevY=y
    x=first
    y=second
  }
  const source=(c:MotionClip)=>({sha256:c.source.sha256,seconds:c.duration,frames:c.frames.length})
  return {a:source(a),b:source(b),frames,maxRootMetres,maxHipMetres,contactDifferences,rotation,stepA,stepB}
}

async function open(path:string){
  if(!/\.json$/i.test(path))return bakeClip(await loadTake(path)).clip
  const stat=statSync(path)
  if(!stat.isFile()||stat.size>32*1024**2)throw Error('需要 32 MiB 内的动作 JSON')
  return readClip(JSON.parse(readFileSync(path,'utf8')))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2)
  if(!args.length||args.length%2)throw Error('compare.ts <first.fbx> <second.glb> [<first.bvh> <second.fbx> ...]')
  const result=[]
  for(let i=0;i<args.length;i+=2){
    const first=args[i],second=args[i+1]
    const comparison=compareClips(await open(first),await open(second))
    result.push({first:basename(first),second:basename(second),...comparison})
  }
  console.log(JSON.stringify(result,null,2))
}
