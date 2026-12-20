// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {Vec} from '../../content/schema'

const pi=Math.PI,tau=2*pi
export type Finish='satin'|'metal'|'gloss'|'tread'|'leather'
type Batch={position:number[];normal:number[];color:number[];index:number[];uv:number[]}
const finishes={satin:[.65,.04],metal:[.31,.46],gloss:[.215,.09],tread:[.62,.012],leather:[.55,.03]}

// Indexed fillets. Keep the large flat patch in the middle of each face
// a single quad, regardless of corner subdivision or case dimensions.
export function rounded(span:Vec,r:number,steps=r>=17?3:r>4?2:1){
  if(!r)return new T.BoxGeometry(...span)
  const n=2*steps+1,g=new T.BoxGeometry(1,1,1,n,n,n)
  const {position:p,normal:v,uv}=g.attributes
  const normal=new T.Vector3()
  r=Math.min(r,Math.min(...span)*.495)
  const half=span.map(d=>d*.5-r)
  const edge=(x:number)=>x-Math.sign(x)*.5/n
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
    normal.set(edge(x),edge(y),edge(z)).normalize()
    const a=Math.sign(x)*half[0]+normal.x*r
    const b=Math.sign(y)*half[1]+normal.y*r
    const c=Math.sign(z)*half[2]+normal.z*r
    // Keep the leather grain roughly the same size on every panel.
    uv.setXY(i,(v.getX(i)?c:a)/23,(v.getY(i)?c:b)/23)
    p.setXYZ(i,a,b,c);v.setXYZ(i,normal.x,normal.y,normal.z)
  }
  return g
}

// Seeded, seamless pebbled leather. One tile provides both albedo and
// relief. Mip maps filter the fine grain as the camera recedes.
function pebble(){
  const count=18,n=128,data=new Uint8Array(n*n*4)
  let state=593
  const random=()=>((state=Math.imul(state,1664525)+1013904223|0)>>>0)/4294967296
  const points=Array.from({length:count*count},()=>[.13+.74*random(),.13+.74*random()])
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=count*x/n,v=count*y/n
    let a=9,b=9
    for(let j=Math.floor(v)-1;j<=Math.floor(v)+1;j++)for(let i=Math.floor(u)-1;i<=Math.floor(u)+1;i++){
      const p=points[((j+count)%count)*count+(i+count)%count]
      const d=(i+p[0]-u)**2+(j+p[1]-v)**2
      if(d<a){b=a;a=d}else if(d<b)b=d
    }
    const value=Math.floor(127+104*(1-Math.exp(-6*(b-a)))+23*random())
    const k=(y*n+x)*4
    data[k]=data[k+1]=data[k+2]=value
    data[k+3]=255
  }
  return repeat(data,n)
}

function repeat(data:Uint8Array,n:number){
  const tile=new T.DataTexture(data,n,n)
  tile.wrapS=tile.wrapT=T.RepeatWrapping
  tile.minFilter=T.LinearMipmapLinearFilter;tile.magFilter=T.LinearFilter
  tile.generateMipmaps=true;tile.needsUpdate=true
  return tile
}

// Two scales of moulded surface. A staggered soft pad sits only on
// contact areas. A finer irregular grain breaks up hard case highlights.
function polymer(soft:boolean){
  const n=soft?128:64,data=new Uint8Array(n*n*4)
  let seed=17941
  for(let i=0;i<n*n;i++){
    seed=Math.imul(seed,1664525)+1013904223|0
    const noise=(seed>>>0)/4294967296
    const row=(Math.floor(i/n)+.5)/16,col=(i%n+.5)/16+.5*(Math.floor(row)%2)
    const d=Math.hypot(row%1-.5,col%1-.5)
    const hollow=1/(1+Math.exp(38*(d-.24)))
    const depth=soft?238-95*hollow+16*noise:142+noise*108
    data[4*i]=data[4*i+1]=data[4*i+2]=Math.round(depth)
    data[4*i+3]=255
  }
  return repeat(data,n)
}

/** Tool-local millimetres. Bake small details once into one draw per finish.
 * Keep the LCD separate so the player's last photo can replace its map. */
export function parts(sport=false){
  const batches=new Map<Finish,Batch>()
  function put(g:T.BufferGeometry,rgb:number,finish:Finish='satin'){
    const v=g.getAttribute('position'),n=g.getAttribute('normal'),c=new T.Color(rgb),tint=g.getAttribute('color')
    let b=batches.get(finish)
    if(!b){b={position:[],normal:[],color:[],index:[],uv:[]};batches.set(finish,b)}
    const offset=b.position.length/3
    for(let i=0;i<v.count;i++){
      b.position.push(v.getX(i),v.getY(i),v.getZ(i))
      b.normal.push(Math.round(n.getX(i)*32767),Math.round(n.getY(i)*32767),Math.round(n.getZ(i)*32767))
      if(tint)c.fromBufferAttribute(tint,i)
      b.color.push(Math.round(c.r*65535),Math.round(c.g*65535),Math.round(c.b*65535))
      if(finish==='leather')b.uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i))
      if(finish==='tread'){
        if(g.attributes.uv)b.uv.push(g.attributes.uv.getX(i),g.attributes.uv.getY(i))
        else b.uv.push(v.getZ(i)/24,v.getY(i)/24)
      }else if(sport&&finish==='gloss'){
        b.uv.push((v.getZ(i)+.53*v.getX(i))/13,(v.getY(i)+.7*v.getX(i))/13)
      }
    }
    if(g.index)for(const i of g.index.array)b.index.push(offset+i)
    else for(let i=0;i<v.count;i++)b.index.push(offset+i)
    g.dispose()
  }
  function box(p:Vec,span:Vec,r:number,c:number,f:Finish='satin',rotation:Vec=[0,0,0]){
    const g=rounded(span,r)
    put(g.applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(...rotation))).translate(...p),c,f)
  }
  // Thin rectangular legends and indicator beds don't need a bevel or
  // six hidden sides. Orient the quad towards the outside of its case.
  function patch(points:Vec[],normal:Vec,c:number,f:Finish='satin'){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3))
    const v=points.map(p=>new T.Vector3(...p)),n=new T.Vector3(...normal)
    const outward=v[1].sub(v[0]).cross(v[2].sub(v[0])).dot(n)>0
    g.setIndex(outward?[0,1,2,0,2,3]:[0,2,1,0,3,2])
    g.computeVertexNormals()
    put(g,c,f)
  }
  function disc(p:Vec,r:number,h:number,c:number,f:Finish='metal',axis:'x'|'y'|'z'='z',tip=r){
    const g=new T.CylinderGeometry(tip,r,h,r>=25?48:r>=8?28:16)
    if(axis==='x')g.rotateZ(-pi/2)
    if(axis==='z')g.rotateX(pi/2)
    put(g.translate(...p),c,f)
  }
  function ring(p:Vec,r:number,width:number,c:number,f:Finish='metal',axis:'x'|'y'|'z'='z',start=0,end=tau){
    const g=new T.TorusGeometry(r,width,width>3?10:6,Math.max(8,Math.round((r>20?48:28)*end/tau)),end)
    g.rotateZ(start)
    if(axis==='x')g.rotateY(pi/2)
    if(axis==='y')g.rotateX(pi/2)
    put(g.translate(...p),c,f)
  }
  function bead(p:Vec,r:Vec,c:number,f:Finish='gloss'){
    put(new T.SphereGeometry(1,18,10).scale(...r).translate(...p),c,f)
  }
  function build(){
    const root=new T.Group()
    for(const [key,b] of batches){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(b.position,3))
      g.setAttribute('normal',new T.Int16BufferAttribute(b.normal,3,true))
      g.setAttribute('color',new T.Uint16BufferAttribute(b.color,3,true))
      if(b.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(b.uv,2))
      g.setIndex(b.index)
      const [roughness,metalness]=finishes[key]
      const m=new T.MeshStandardMaterial({roughness,metalness,vertexColors:true})
      if(key==='leather'){
        m.map=m.bumpMap=pebble()
        m.bumpScale=.0008
      }else if(sport&&(key==='tread'||key==='gloss')){
        const soft=key==='tread',tile=polymer(soft)
        m.bumpMap=tile
        if(soft)m.map=tile
        else m.roughness=.265
        m.bumpScale=soft?.00145:.000085
        m.addEventListener('dispose',()=>tile.dispose())
      }
      const mesh=new T.Mesh(g,m)
      mesh.name='Portable.'+key
      mesh.receiveShadow=true;mesh.castShadow=true
      root.add(mesh)
    }
    return root
  }
  return {box,bead,disc,ring,patch,put,build}
}

export type Corner=[z:number,y:number,trim?:number]

/** Every segment has three faces in the same index range. The simulation
 * can turn off one position on both sides and on top with 18 indices. */
export function indicator(n:number,draw:(i:number,lamp:(c:number,r:Vec[])=>void)=>void){
  const positions:number[]=[],index:number[]=[],colors:number[]=[]
  function lamp(c:number,r:Vec[]){
    const base=positions.length/3,color=new T.Color(c)
    for(const p of r){positions.push(...p);colors.push(color.r,color.g,color.b)}
    index.push(base,base+1,base+2,base,base+2,base+3)
  }
  for(let i=0;i<n;i++)draw(i,lamp)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setIndex(index)
  const panel=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:T.DoubleSide}))
  panel.name='ChargeStrip'
  return panel
}

/** Side elevations in local (z,y) space. The fillet and the return around
 * the edge share their tangent, so long studio highlights wrap the seams. */
export function shell(outline:Corner[],lo:number,hi:number,bevel:number){
  const points=outline.map(([z,y])=>new T.Vector2(z,y))
  const perimeter:T.Vector2[]=[],normals:T.Vector2[]=[],inset:number[]=[]
  bevel=Math.min(bevel,.48*(hi-lo))
  const winding=T.ShapeUtils.isClockWise(points)?-1:1
  for(let i=0;i<points.length;i++){
    const p=points[i],n=points.length
    const a=points[(i+n-1)%n].clone().sub(p),b=points[(i+1)%n].clone().sub(p)
    const trim=Math.min(outline[i][2]??bevel*2.4+1,a.length()*.465,b.length()*.465)
    a.normalize();b.normalize()
    // Sample curvature instead of edge length. A tight convex turn has
    // a smaller bend radius than the return on a long side. Limit the
    // local offset there so the innermost ring cannot fold back on itself.
    const sinHalf=Math.sqrt(Math.max(0,(1+a.dot(b))*.5))
    const bend=trim*(1-sinHalf*sinHalf)/Math.max(sinHalf,.001)
    const radius=a.cross(b)*winding<0?Math.min(bevel,.88*bend):bevel
    const divisions=Math.max(1,Math.min(7,Math.ceil(Math.sqrt(trim*sinHalf*1.65))))
    for(let j=0;j<=divisions;j++){
      const t=j/divisions,u=1-t
      perimeter.push(p.clone().addScaledVector(a,trim*u*u).addScaledVector(b,trim*t*t))
      const tangent=b.clone().multiplyScalar(t).addScaledVector(a,-u).normalize()
      normals.push(new T.Vector2(tangent.y,-tangent.x).multiplyScalar(winding))
      inset.push(radius)
    }
  }
  if(winding<0){perimeter.reverse();normals.reverse();inset.reverse()}
  const position:number[]=[],normal:number[]=[],indices:number[]=[]
  const n=perimeter.length,steps=bevel>5?3:bevel>1.65?2:1
  let offset=0
  for(const side of [-1,1])for(let k=0;k<=steps;k++){
    const angle=pi*.5*(side<0?1-k/steps:k/steps)
    const nx=Math.sin(angle),face=Math.cos(angle)
    const x=(side<0?lo:hi)-side*bevel*(1-nx)
    for(let i=0;i<n;i++){
      const v=perimeter[i],unit=normals[i]
      const ret=inset[i]*(1-face)
      position.push(x,v.y-ret*unit.y,v.x-ret*unit.x)
      normal.push(side*nx,face*unit.y,face*unit.x)
      const a=offset+i,b=offset+(i+1)%n
      if(offset)indices.push(a-n,a,b-n,a,b,b-n)
    }
    offset+=n
  }
  const front=perimeter.map((p,i)=>p.clone().addScaledVector(normals[i],-inset[i]))
  const end=offset-n
  for(const [a,b,c] of T.ShapeUtils.triangulateShape(front,[])){
    indices.push(a,b,c,end+a,end+c,end+b)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  g.setIndex(indices)
  return g
}

// A soft squared-off profile for the orange overmould. The front face has
// a much rounder section than the shoulders where it joins the side covers.
export function surround(section:number[][],squareness:number){
  const g=new T.LatheGeometry(section.map(([z,r])=>new T.Vector2(r,z)),48).rotateX(pi/2)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),a=Math.atan2(y,x)
    const shape=Math.pow(Math.abs(Math.cos(a))**squareness+Math.abs(Math.sin(a))**squareness,-1/squareness)
    p.setXYZ(i,x*shape,23+y*shape,p.getZ(i))
  }
  g.computeVertexNormals()
  // Join the duplicate end rings so the highlight crosses the seam.
  const normals=g.attributes.normal
  for(let i=0;i<section.length;i++){
    const j=normals.count-section.length+i
    const n=new T.Vector3().fromBufferAttribute(normals,i)
      .add(new T.Vector3().fromBufferAttribute(normals,j)).normalize()
    normals.setXYZ(i,n.x,n.y,n.z);normals.setXYZ(j,n.x,n.y,n.z)
  }
  return g
}
