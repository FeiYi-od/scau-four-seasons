// SPDX-License-Identifier: MIT
import {BufferGeometry,DataTexture,ExtrudeGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,
  Quaternion,Shape,Vector2,Vector3} from 'three'

interface Tube {
  kind:'tube';name?:string;points:number[][];radius:number;corner?:number;bends?:number
}
interface Turned {
  kind:'turned';axis:'Y'|'Z';center:number[];profile:number[][]
}
interface Plate {
  kind:'plate';outline:number[][];span:number[];side:boolean
}
type Part={finish:string;closed?:boolean;n:number}&(Tube|Turned|Plate)
const toPoint=(p:number[])=>new Vector3().fromArray(p)

// Quadratic fillets end on the straight portions of each tube. Keep a
// little straight pipe between adjacent bends, even on very short clips.
function centreline(t:Tube&{closed?:boolean}){
  const path:Vector3[]=[],points=t.points.map(toPoint),n=points.length
  const steps=t.bends??1
  for(let i=0;i<n;i++){
    const p=points[i]
    if(!t.corner||!t.closed&&(i===0||i===n-1)){path.push(p);continue}
    const before=points[(i+n-1)%n],after=points[(i+1)%n]
    const a=before.distanceTo(p),b=after.distanceTo(p),cut=Math.min(t.corner,.48*a,.48*b)
    const left=p.clone().lerp(before,cut/a),right=p.clone().lerp(after,cut/b)
    for(let j=0;j<=steps;j++){
      const u=j/steps
      path.push(left.clone().lerp(p,u).lerp(p.clone().lerp(right,u),u))
    }
  }
  return path
}

/** Batch all finishes sharing a rigid transform into one standard PBR mesh.
 * The small data strip stores roughness and metalness at texel centres.
 * Source dimensions are millimetres, X forward and Z up. */
export function pipework(surfaces:Record<string,number[]>){
  const names=Object.keys(surfaces)
  const bytes=new Uint8Array(names.length*4)
  names.forEach((name,i)=>{
    const [,,,roughness,metalness]=surfaces[name]
    bytes.set([255,Math.round(255*roughness),Math.round(255*metalness),255],4*i)
  })
  const finish=new DataTexture(bytes,names.length,1)
  finish.needsUpdate=true
  const material=new MeshStandardMaterial({vertexColors:true,metalness:1,roughness:1,metalnessMap:finish,roughnessMap:finish})
  material.addEventListener('dispose',()=>finish.dispose())
  return (name:string,origin:number[],rows:readonly Part[],joint?:(name:string,mid:Vector3)=>number)=>{
    const xyz:number[]=[],indices:number[]=[],rgb:number[]=[],uv:number[]=[]
    const geometry=new BufferGeometry()
    // Optional moving sections share the original cut rings. Segregate
    // whole strips, never split the triangles on one face of the tube.
    let lastJoint=0,start=0
    function section(id:number){
      if(id===lastJoint)return
      if(indices.length>start)geometry.addGroup(start,indices.length-start,lastJoint)
      lastJoint=id;start=indices.length
    }
    const [ox,oy,oz]=origin
    function vertex(x:number,y:number,z:number){
      xyz.push((oy-y)*.001,(z-oz)*.001,(ox-x)*.001)
    }
    function cap(at:number,n:number,sign:number){
      // Split the rim normal at the flat end of an open circular section.
      const start=xyz.length/3
      for(let i=0;i<n;i++){
        const j=3*(at+(n+i*sign)%n)
        xyz.push(xyz[j],xyz[j+1],xyz[j+2])
        if(i>1)indices.push(start,start+i-1,start+i)
      }
    }
    const tangent=new Vector3(),last=new Vector3(),u=new Vector3(),v=new Vector3()
    const rotate=new Quaternion(),tmp=new Vector3()
    const circles=new Map<number,Vector2[]>()
    for(const part of rows){
      if(joint)section(0)
      const first=xyz.length/3
      if(part.kind==='plate'){
        const [lo,hi]=part.span,r=.65
        const shape=new Shape(part.outline.map(([x,y])=>new Vector2(x,y)))
        const g=new ExtrudeGeometry(shape,{depth:hi-lo-2*r,bevelThickness:r,bevelSize:r,bevelOffset:-r,bevelSegments:3})
        const p=g.attributes.position
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i)+lo+r
          if(part.side)vertex(x,-z,y)
          else vertex(x,y,z)
          indices.push(first+i)
        }
        g.dispose()
      }else{
        const {n,closed}=part
        if(!circles.has(n))circles.set(n,Array.from({length:n},(_,i)=>new Vector2(1,0).rotateAround(new Vector2(),i*2*Math.PI/n)))
        const ring=circles.get(n)!
        let count=0
        let points:Vector3[]|undefined
        if(part.kind==='turned'){
          const [a,b,c]=part.center
          count=part.profile.length
          for(const [height,r] of part.profile)for(const {x,y} of ring){
            if(part.axis==='Z')vertex(a+r*x,b+r*y,c+height)
            else vertex(a+r*x,b+height,c-r*y)
          }
        }else{
          const path=points=centreline(part)
          count=path.length
          for(let i=0;i<count;i++){
            const p=path[i]
            tangent.set(0,0,0)
            if(closed||i)tangent.subVectors(p,path[(i+count-1)%count]).normalize()
            if(closed||i+1<count)tangent.add(tmp.subVectors(path[(i+1)%count],p).normalize())
            tangent.normalize()
            // Parallel-transport the section past a bend. A fixed world
            // normal would flip a vertical upright at its top elbow.
            if(i)u.applyQuaternion(rotate.setFromUnitVectors(last,tangent))
            else u.set(0,Math.abs(tangent.z)>.82?1:0,Math.abs(tangent.z)>.82?0:1).projectOnPlane(tangent).normalize()
            v.crossVectors(tangent,u);last.copy(tangent)
            for(const {x,y} of ring){
              tmp.copy(p).addScaledVector(u,x*part.radius).addScaledVector(v,y*part.radius)
              vertex(tmp.x,tmp.y,tmp.z)
            }
          }
        }
        for(let j=0;j<(closed?count:count-1);j++){
          if(joint&&points&&part.kind==='tube')section(joint(part.name??'',tmp.copy(points[j]).lerp(points[(j+1)%count],.5)))
          const here=first+n*j,next=first+n*((j+1)%count)
          for(let i=0;i<n;i++){
            const k=(i+1)%n
            indices.push(here+i,here+k,next+k,here+i,next+k,next+i)
          }
        }
        if(!closed){
          if(joint&&points&&part.kind==='tube')section(joint(part.name??'',points[0]))
          cap(first,n,-1)
          if(joint&&points&&part.kind==='tube')section(joint(part.name??'',points[count-1]))
          cap(first+(count-1)*n,n,1)
        }
      }
      const [r,g,b]=surfaces[part.finish],texel=(names.indexOf(part.finish)+.5)/names.length
      for(let j=first;j<xyz.length/3;j++){rgb.push(r,g,b);uv.push(texel,.5)}
    }
    if(joint)section(-1)
    geometry.setAttribute('position',new Float32BufferAttribute(xyz,3))
    geometry.setAttribute('color',new Float32BufferAttribute(rgb,3))
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh=new Mesh(geometry,material)
    mesh.name=name;mesh.castShadow=mesh.receiveShadow=true
    return mesh
  }
}
