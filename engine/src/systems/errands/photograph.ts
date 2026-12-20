// SPDX-License-Identifier: MIT
import type {Quat,Vec} from '../../content/schema'
import type {Basin} from '../../content/water'
import type {Fact} from '../../kernel/events'
import {delta,dist,dot,look,right,vadd} from '../../kernel/math'
import type {World} from '../../kernel/world'
import {rotateBy} from '../handPose'

/** Surveyed axis and widest eaves, in world metres. The origin of the
 * imported model may be on the approach, well outside the pavilion. */
export type PhotoFrame={landmark:string;camera:string;water:string;center:Vec;radius:number;height:number}
export type PhotoResult={
  ok:boolean;reason:'camera'|'near'|'far'|'turn'|'crop'|'blocked'|'water'|'ok';tip:string
  distance:number;coverage:number;water:number
}
function tuple(v:unknown,n:3):v is Vec
function tuple(v:unknown,n:4):v is Quat
function tuple(v:unknown,n:number){return Array.isArray(v)&&v.length===n&&v.every(Number.isFinite)}
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]

// A basin may span several elevations. Intersect the actual triangles,
// factoring out everything shared by rays from the same shutter position.
function lakeAt(lake:Basin,at:Vec){
  const faces=lake.faces.map(([a,b,c])=>{
    const u=delta(b,a),v=delta(c,a),s=delta(at,a),q=cross(s,u)
    return {n:cross(v,u),p:cross(v,s),q,t:dot(v,q)}
  })
  return (ray:Vec)=>{
    let depth=Infinity
    for(const {n,p,q,t} of faces){
      const det=dot(ray,n)
      if(Math.abs(det)<1e-8)continue
      const d=t/det
      if(d<=0||d>=depth)continue
      const u=dot(ray,p)/det,v=dot(ray,q)/det
      if(u>=0&&v>=0&&u+v<=1)depth=d
    }
    return depth
  }
}

/** Judge one exposure, independent of later head turns, view mode and
 * screen size. Coverage is the projected height as a fraction of the
 * frame. Water counts unobstructed lake samples in the common crop. */
export function photograph(w:World,event:Fact,frame:PhotoFrame):PhotoResult{
  let distance=0,coverage=0,water=0
  const result=(reason:PhotoResult['reason'],tip:string):PhotoResult=>({ok:reason==='ok',reason,tip,distance,coverage,water})
  const {camera,center,radius,height}=frame
  const {at,q,fov}=event.data??{}
  const landmark=w.defs.get(frame.landmark),lake=w.physics.water.bodies.find(b=>b.id===frame.water)
  if(event.type!=='camera.captured'||event.origin!=='physics'||event.subject!=='player'||event.target!==camera||
    w.defs.get(camera)?.grip?.tool!=='camera'||!landmark||!lake||
    !tuple(at,3)||!tuple(q,4)||Math.abs(Math.hypot(...q)-1)>.001||
    typeof fov!=='number'||!(fov>=14&&fov<=54.01))return result('camera',`用相机对准${landmark?.name??'亭子'}，按下快门。`)
  const eye=at,axis=rotateBy([0,0,-1],q),across=rotateBy([1,0,0],q),up=rotateBy([0,1,0],q)
  const span=Math.tan(fov*Math.PI/360),offset=delta(center,eye),depth=dot(axis,offset)
  distance=dist(eye,center)
  if(distance<radius*1.9)return result('near','离亭子太近了，退到岸边再拍。')
  if(distance>height*12)return result('far','走到湖边的栈道上，能把亭子看得更清楚。')
  if(depth<=0)return result('turn','亭子在身后，回头看向湖边。')
  const x=dot(offset,across)/(depth*span)
  if(Math.abs(x)>.36)return result('turn',x<0?'镜头往左转，把亭子放到画面中间。':'镜头往右转，把亭子放到画面中间。')
  const roof=vadd(center,[0,height/2,0]),base=vadd(center,[0,-height/2,0])
  const y=(p:Vec)=>dot(delta(p,eye),up)/(dot(delta(p,eye),axis)*span)
  const top=y(roof),bottom=y(base)
  coverage=(top-bottom)/2
  if(coverage<.1)return result('far','亭子太小了，靠近些或把镜头拉近。')
  if(coverage>.81||Math.abs(x)+radius*.56/(depth*span)>.49)
    return result('crop',fov<53?'镜头拉远一点，给两边的飞檐留些位置。':'退后几步，把整座亭子放进画面。')
  if(top>.98)return result('crop','镜头抬高一点，别切掉亭顶。')
  if(bottom<-.98)return result('crop','镜头往下压一点，把亭脚和湖面带进来。')

  const skip=['player',camera],cover=w.physics.stream?.data.cover
  function clear(to:Vec){
    if(w.physics.cast(eye,to,.008,skip))return false
    if(!cover)return true
    // The structural index accepts segments up to 60 metres.
    const n=Math.ceil(dist(eye,to)/60),dir=delta(to,eye)
    for(let i=0;i<n;i++)if(cover.cast(vadd(eye,dir,i/n),vadd(eye,dir,(i+1)/n)))return false
    return true
  }
  // End sightlines on the near side of the posts, not inside a pillar.
  const side=right(look(eye,center)),front=vadd(center,offset,-radius*.72/distance)
  const pair=(p:Vec,r:number)=>[-1,1].map(sign=>vadd(p,side,sign*r*radius))
  const eaves=pair(vadd(center,[0,height*.18,0]),.85)
  const posts=pair(vadd(front,[0,-height*.31,0]),.53)
  // A head or railing can hide the near columns while the roof stays
  // clear. Leave room for one passing silhouette or a single post.
  if(!clear(roof)||!eaves.some(clear)||[front,...posts].filter(clear).length<2)
    return result('blocked','前面挡住了亭子，沿岸挪几步，找个开阔的地方。')

  // Normalise both axes by half the image height. Thirteen columns
  // fit a 9:20 phone. A narrow margin on either side catches shoreline
  // beside a pier on wider devices. No viewport data enters the replay.
  const reach=lakeAt(lake,eye)
  let columns=0
  for(let i=-7;i<=7;i++){
    const ray=vadd(axis,across,i*.075*span),before=water
    for(let j=-19;j<=16;j++){
      const dir=vadd(ray,up,j*.05*span)
      if(dir[1]>=0)continue
      const t=reach(dir)
      if(t>height*12)continue
      const p=vadd(eye,dir,t)
      if(w.physics.water.at(p[0],p[2])?.body===lake&&clear(p))water++
    }
    if(water>before)columns++
  }
  if(water<4||columns<2)return result('water','给湖面多留一点位置，试试拉远镜头或沿岸换个角度。')
  return result('ok','亭顶和湖面都拍进来了。')
}
