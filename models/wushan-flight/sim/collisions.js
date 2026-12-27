// SPDX-License-Identifier: MIT
// Continuous contact against the rendered Wushan meshes. Metres; aircraft
// local +X points forward, +Y up and +Z right. No renderer or physics engine.
import * as T from 'three'
const V=T.Vector3,{min,max,abs,sin,cos,floor,PI}=Math
const clamp=T.MathUtils.clamp,EPS=1e-7
const vec=(x,y,z)=>new V(x,y,z)

// Each body section is a convex polygon extruded in its third direction.
// Keep only the distinct directions needed by the separating-axis test.
function airframe(kind){
 const parts=[]
 function prism(name,ring,extrusion,gear=false){
    const verts=[],edges=[],faces=[]
    function unique(list,n){
       if(n.lengthSq()<1e-13)return
       n.normalize()
       if(!list.some(a=>abs(n.dot(a))>.9999999))list.push(n)
    }
    unique(edges,extrusion.clone())
    for(let i=0;i<ring.length;i++){
       const p=ring[i],q=ring[(i+1)%ring.length],d=q.clone().sub(p)
       verts.push(p.clone().sub(extrusion),p.clone().add(extrusion))
       unique(edges,d)
       unique(faces,d.clone().cross(extrusion))
    }
    unique(faces,ring[1].clone().sub(ring[0]).cross(ring[2].clone().sub(ring[0])))
    parts.push({name,gear,verts,edges,faces,start:verts.map(()=>new V()),end:verts.map(()=>new V()),
       normals:faces.map(()=>new V()),directions:edges.map(()=>new V()),box:new T.Box3()})
 }
 function box(name,x,y,z,w,h,d,gear){
    prism(name,[vec(x-w/2,y-h/2,z),vec(x+w/2,y-h/2,z),vec(x+w/2,y+h/2,z),vec(x-w/2,y+h/2,z)],vec(0,0,d/2),gear)
 }
 function body(name,x1,x2,y,ry,rz){
    const ring=[]
    for(let j=0;j<8;j++){
       const a=PI*j/4
       ring.push(vec((x1+x2)/2,y+ry*cos(a),rz*sin(a)))
    }
    prism(name,ring,vec((x2-x1)/2,0,0))
 }
 function side(name,poly,w,z=0,tilt=0){
    prism(name,poly.map(([x,y])=>vec(x,y,z-tilt*(y-2.41))),vec(0,0,w))
 }
 function flat(name,poly,y,h,s=1){
    prism(name,poly.map(([x,z])=>vec(x,y,z*s)),vec(0,h,0))
 }
 function disc(name,x,y,z,r,h,tail=false,cant=0){
    const count=tail?20:32,ring=[]
    for(let j=0;j<count;j++){
       const a=PI*2*j/count,d=r*sin(a)
       ring.push(tail?vec(x+r*cos(a),y+d*cos(cant),z-d*sin(cant)):vec(x+r*cos(a),y,z+d))
    }
    prism(name,ring,tail?vec(0,h*sin(cant),h*cos(cant)):vec(0,h,0))
 }
 if(kind==='f'){
    body('机身',-4.92,2.9,2.01,.99,.91)
    body('后机身',-6.42,-4.92,2.05,.9,.79)
    body('尾喷口',-7.1,-6.42,1.963,.606,.61)
    body('驾驶舱',1.66,3.95,2.78,.47,.511)
    body('进气道',-1.4,3.15,1.38,.435,.69)
    body('机首',2.9,4.6,2.19,.63,.658)
    body('机鼻',4.6,5.89,2.046,.407,.461)
    body('机鼻',5.89,6.95,1.924,.227,.232)
    body('机鼻',6.95,7.53,1.879,.044,.044)
    side('垂尾',[[-7.50,5.09],[-6.09,5.09],[-3.87,2.8],[-6.54,2.80]],.098)
    for(const s of [-1,1]){
       const lr=s===1?'右':'左'
       flat(lr+'翼根',[[3.46,.48],[.52,1.33],[-3.28,1.33],[-3.28,.48]],2.11,.157,s)
       flat(lr+'机翼',[[.86,.89],[-2.24,4.975],[-3.33,4.975],[-3.31,.89]],2.046,.105,s)
       flat(lr+'平尾',[[-4.27,.798],[-5.9,2.83],[-6.88,2.83],[-6.73,.798]],1.91,.112,s)
       // The wheels retract into the airframe. Struts are shortened as gear folds.
       box(lr+'主起落架',-1.94,.334,s*1.19,.667,.668,.29,true)
       box(lr+'起落架支柱',-1.73,.863,s*1.015,.285,.86,.21,true)
    }
    box('前起落架',2.39,.235,0,.449,.47,.226,true)
    box('前起落架支柱',2.43,.75,0,.14,.68,.128,true)
 }else if(kind==='z'){
    body('机舱',-2.58,3.55,1.61,1.065,1.312)
    body('机首',3.55,4.36,1.534,.844,1.05)
    body('机鼻',4.36,4.98,1.305,.509,.729)
    body('后机舱',-3.81,-2.58,1.64,1.07,1.057)
    body('发动机舱',-3.12,1.73,2.904,.626,1.254)
    body('主桨毂',-.35,.35,3.897,.517,.377)
    side('尾梁',[[-3.35,1.19],[-3.35,2.71],[-8.92,2.59],[-9.67,2.05]],.343)
    side('垂尾',[[-8.46,2.39],[-9.79,4.25],[-10.38,4.25],[-9.78,2.22]],.152,0,.297)
    flat('水平尾翼',[[-10.34,-2.05],[-9.51,-2.05],[-8.99,0],[-9.51,2.05],[-10.34,2.05]],2.05,.076)
    disc('主旋翼',0,4.005,0,8.15,.17)
    disc('尾旋翼',-10,4.183,0,1.669,.072,true,PI*.10)
    for(const s of [-1,1]){
       box('主起落架',1.742,.356,s*1.81,.712,.712,.288,true)
       box('起落架支柱',1.8,.95,s*1.467,.26,1.21,.29,true)
    }
    box('尾轮',-7.855,.239,0,.478,.478,.198,true)
    box('尾轮支柱',-7.73,1.12,0,.22,1.54,.23,true)
 }else{
    body('机舱',-1.9,2.61,1.415,.98,1.213)
    body('机鼻',2.61,3.36,1.32,.767,1.032)
    body('机鼻',3.36,3.73,1.14,.459,.67)
    body('后机舱',-3.42,-1.9,1.532,.853,.941)
    body('发动机舱',-2.98,1.27,2.703,.616,.758)
    body('主桨毂',-.33,.33,3.707,.477,.354)
    side('尾梁',[[-3.37,.87],[-3.37,2.03],[-8.36,2.23],[-8.36,1.802]],.326)
    side('垂尾',[[-7.91,1.734],[-8.44,3.45],[-9.19,3.47],[-8.84,1.497]],.153)
    box('水平尾翼',-6.688,1.824,0,.578,.122,2.88)
    disc('主旋翼',0,4,0,7.32,.097)
    disc('尾旋翼',-8.743,3.17,-.413,1.3,.081,true)
    for(const s of [-1,1]){
       box('滑橇',.119,.054,s*1.25,4.233,.108,.112,true)
       box('滑橇前端',2.435,.179,s*1.25,.514,.217,.11,true)
       for(const x of [-1.33,1.486])box('滑橇支架',x,.297,s*1.121,.164,.478,.288,true)
    }
 }
 return parts
}

// Compact row-major buckets store triangle numbers only, sharing positions
// with the renderer. Wide roof polygons can belong to several cells.
function surfaceGrid(points,indices,step,kind){
 const count=indices?indices.length/3:points.length/9
 if(!count)return ()=>{}
 let first=new Int32Array(count*4)
 const seen=new Uint32Array(count)
 let west=Infinity,east=-Infinity,north=Infinity,south=-Infinity,ceiling=-Infinity
 const at=i=>indices?indices[i]*3:i*3
 for(let i=0;i<count;i++){
    const a=at(3*i),b=at(3*i+1),c=at(3*i+2),j=i*4
    const x0=first[j]=floor(min(points[a],points[b],points[c])/step)
    const z0=first[j+1]=floor(min(points[a+2],points[b+2],points[c+2])/step)
    const x1=first[j+2]=floor(max(points[a],points[b],points[c])/step)
    const z1=first[j+3]=floor(max(points[a+2],points[b+2],points[c+2])/step)
    west=min(west,x0);east=max(east,x1);north=min(north,z0);south=max(south,z1)
    ceiling=max(ceiling,points[a+1],points[b+1],points[c+1])
 }
 const cols=east-west+1,size=cols*(south-north+1)
 const offsets=new Uint32Array(size+1),high=new Float32Array(size).fill(-Infinity)
 function fill(dest){
    for(let i=0;i<count;i++){
       const j=i*4,left=first[j]-west,right=first[j+2]-west
       const h=max(points[at(i*3)+1],points[at(i*3+1)+1],points[at(i*3+2)+1])
       for(let z=first[j+1];z<=first[j+3];z++){
          const row=(z-north)*cols
          for(let k=row+left;k<=row+right;k++){
             if(dest)dest[offsets[k]++]=i
             else{offsets[k+1]++;high[k]=max(h,high[k])}
          }
       }
    }
 }
 fill(null)
 for(let i=1;i<=size;i++)offsets[i]+=offsets[i-1]
 const list=new Uint32Array(offsets[size]);fill(list)
 offsets.copyWithin(1,0,size);offsets[0]=0;first=null
 let stamp=0
 return (bounds,visit)=>{
    const lo=bounds.min,hi=bounds.max
    if(lo.y>ceiling)return
    const x0=max(west,floor(lo.x/step)),x1=min(east,floor(hi.x/step))
    const z0=max(north,floor(lo.z/step)),z1=min(south,floor(hi.z/step))
    if(x1<x0||z1<z0)return
    if(++stamp>=0xffffffff){stamp=1;seen.fill(0)}
    for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
       const k=(z-north)*cols+x-west
       if(high[k]<lo.y)continue
       for(let p=offsets[k];p<offsets[k+1];p++){
          const id=list[p]
          if(seen[id]===stamp)continue
          seen[id]=stamp
          const j=id*3,a=at(j),b=at(j+1),c=at(j+2)
          if(max(points[a+1],points[b+1],points[c+1])<lo.y||min(points[a+1],points[b+1],points[c+1])>hi.y)continue
          if(max(points[a],points[b],points[c])<lo.x||min(points[a],points[b],points[c])>hi.x)continue
          if(max(points[a+2],points[b+2],points[c+2])<lo.z||min(points[a+2],points[b+2],points[c+2])>hi.z)continue
          visit(points,a,b,c,kind)
       }
    }
 }
}

// Instanced tree crowns, trunks, lamps and buildings keep their exact source
// geometry. Only instances passing the spatial test are transformed.
function instances(land,field){
 const grid=new Map(),dynamic=[],key=(x,z)=>x*8192+z,step=32
 const matrix=new T.Matrix4()
 let stamp=0,ceiling=-Infinity
 for(const mesh of [...(land.solids?.trees||[]),...(field.solids||[])]){
    const geom=mesh.geometry
    geom.computeBoundingBox()
    const local=geom.attributes.position.array,index=geom.index?.array
    const p=new Float64Array(local.length)
    let kind=mesh.name==='Urban blocks'?'building':'obstacle'
    if(mesh.name==='Avenue crowns'||land.solids?.trees?.includes(mesh))kind='tree'
    const n=mesh.isInstancedMesh?mesh.count:1
    for(let i=0;i<n;i++){
       if(!mesh.isInstancedMesh){dynamic.push({mesh,local,index,p,kind});continue}
       mesh.getMatrixAt(i,matrix)
       const bounds=geom.boundingBox.clone().applyMatrix4(matrix)
       const lo=bounds.min,hi=bounds.max
       let label=kind
       if(mesh.name==='Facilities and fixtures'&&lo.z>2129&&hi.z<2190)label='building'
       if(mesh.name==='Development and avenues'&&hi.x-lo.x<1.5&&hi.z-lo.z<1.5)label='tree'
       const record={mesh,local,index,p,i,bounds,kind:label,stamp:0}
       ceiling=max(ceiling,hi.y)
       for(let x=floor(lo.x/step);x<=floor(hi.x/step);x++)for(let z=floor(lo.z/step);z<=floor(hi.z/step);z++){
          const k=key(x,z)
          if(!grid.has(k))grid.set(k,[])
          grid.get(k).push(record)
       }
    }
 }
 const tmp=new V(),box=new T.Box3()
 function draw(r,visit){
    const {local,index,p,kind}=r
    for(let j=0;j<local.length;j+=3)tmp.fromArray(local,j).applyMatrix4(matrix).toArray(p,j)
    if(index){
       for(let j=0;j<index.length;j+=3)visit(p,index[j]*3,index[j+1]*3,index[j+2]*3,kind)
    }else for(let j=0;j<p.length;j+=9)visit(p,j,j+3,j+6,kind)
 }
 return (bounds,visit)=>{
    const lo=bounds.min,hi=bounds.max
    if(lo.y<49&&hi.z>1700&&lo.z<2160&&hi.x>-1420&&lo.x<1340){
       for(const r of dynamic){
          r.mesh.updateWorldMatrix(true,false)
          matrix.copy(r.mesh.matrixWorld)
          if(box.copy(r.mesh.geometry.boundingBox).applyMatrix4(matrix).intersectsBox(bounds))draw(r,visit)
       }
    }
    if(lo.y>ceiling)return
    stamp++
    for(let x=floor(lo.x/step);x<=floor(hi.x/step);x++)for(let z=floor(lo.z/step);z<=floor(hi.z/step);z++){
       const entries=grid.get(key(x,z))
       if(entries)for(const r of entries){
          if(r.stamp===stamp)continue
          r.stamp=stamp
          if(!bounds.intersectsBox(r.bounds))continue
          r.mesh.getMatrixAt(r.i,matrix)
          draw(r,visit)
       }
    }
 }
}

// The campus ground is a regular 4 m grid, without vegetation or roofs.
// Query its indices directly. Outside campus use the rendered regional grid.
function sceneQueries(land,field){
 const solids=land.solids||{},lawn=solids.lawn?.attributes.position.array
 const blocks=solids.buildings?.length?surfaceGrid(solids.buildings,null,16,'building'):null
 const area=field.ground.geometry
 const slopes=area?surfaceGrid(area.attributes.position.array,area.index.array,1024,'ground'):null
 const river=field.water?surfaceGrid(field.water.points,field.water.indices,128,'water'):null
 const props=instances(land,field)
 const quad=new Float64Array(12)
 function cell(visit,x,z,dx,dz,a,b,c,d){
    quad[0]=quad[6]=x;quad[3]=quad[9]=x+dx
    quad[2]=quad[5]=z;quad[8]=quad[11]=z+dz
    quad[1]=a;quad[4]=b;quad[7]=c;quad[10]=d
    visit(quad,0,6,3,'ground');visit(quad,3,6,9,'ground')
 }
 return (bounds,visit)=>{
    const lo=bounds.min,hi=bounds.max
    blocks?.(bounds,visit)
    props(bounds,visit)
    river?.(bounds,visit)
    if(lawn&&lo.y<20){
       const x0=max(0,floor((lo.x+1600)/4)),x1=min(799,floor((hi.x+1600)/4))
       const z0=max(0,floor((lo.z+1152)/4)),z1=min(495,floor((hi.z+1152)/4))
       for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
          const k=(j*801+i)*3+1
          const a=lawn[k],b=lawn[k+3],c=lawn[k+2403],d=lawn[k+2406]
          if(max(a,b,c,d)>=lo.y&&min(a,b,c,d)<=hi.y)cell(visit,i*4-1600,j*4-1152,4,4,a,b,c,d)
       }
    }
    if(!lawn||lo.x<=-1600||hi.x>=1600||lo.z<=-1152||hi.z>=832){
       if(slopes)slopes(bounds,visit)
       else{
          const x=lo.x-1,z=lo.z-1,X=hi.x+1,Z=hi.z+1,h=field.ground
          cell(visit,x,z,X-x,Z-z,h(x,z),h(X,z),h(x,Z),h(X,Z))
       }
    }
 }
}

export function createCollisions(land,field){
 const ground=field.ground,query=sceneQueries(land,field)
 const shapes={f:airframe('f'),u:airframe('u'),z:airframe('z')}
 const euler=new T.Euler(),q0=new T.Quaternion(),q1=new T.Quaternion(),mid=new T.Quaternion()
 const a0=new V(),a1=new V(),bounds=new T.Box3(),triBounds=new T.Box3()
 const tri=new T.Triangle(),{a,b,c}=tri
 const edges=[new V(),new V(),new V()],axis=new V(),face=new V(),normal=new V(),point=new V(),supportVertex=new V()
 const trace=new T.Ray(),dir=trace.direction
 let current,best,enter,leave,stepLo,stepSpan,legOK,rayLength,asPoint,ignoreTrees
 // Intersect the overlap intervals on each face normal and edge cross axis.
 // The endpoint projections include rotation of the aircraft over this step.
 function test(p,n){
    const l2=n.lengthSq()
    if(l2<1e-14)return true
    const x=a.dot(n),y=b.dot(n),z=c.dot(n)
    const low=min(x,y,z),high=max(x,y,z)
    let lo0=Infinity,hi0=-Infinity,lo1=Infinity,hi1=-Infinity
    for(let i=0;i<p.start.length;i++){
       const u=p.start[i].dot(n),v=p.end[i].dot(n)
       lo0=min(lo0,u);hi0=max(hi0,u);lo1=min(lo1,v);hi1=max(hi1,v)
    }
    if(hi0<low){
       if(hi1<low)return false
       const t=(low-hi0)/(hi1-hi0)
       if(t>enter){enter=t;normal.copy(n).negate()}
    }else if(hi1<low)leave=min(leave,(low-hi0)/(hi1-hi0))
    if(lo0>high){
       if(lo1>high)return false
       const t=(high-lo0)/(lo1-lo0)
       if(t>enter){enter=t;normal.copy(n)}
    }else if(lo1>high)leave=min(leave,(high-lo0)/(lo1-lo0))
    return enter<=leave+EPS
 }
 function record(kind,part,t){
    if(kind==='ground'&&field.isWater?.(point.x,point.z))kind='water'
    normal.normalize()
    if((kind==='ground'||kind==='water')&&normal.y<0)normal.negate()
    best={x:point.x,y:point.y,z:point.z,nx:normal.x,ny:normal.y,nz:normal.z,
       t:clamp(stepLo+stepSpan*t,0,1),part,kind}
 }
 function collide(p,kind){
    enter=0;leave=best?(best.t-stepLo)/stepSpan:1
    normal.copy(face)
    if(!test(p,face))return
    for(const n of p.normals)if(!test(p,n))return
    for(const e of p.directions)for(let j=0;j<3;j++)if(!test(p,axis.crossVectors(edges[j],e)))return
    if(enter>leave||best&&best.t<=stepLo+stepSpan*enter)return
    if(normal.dot(a1)>normal.dot(a0)&&enter===0)normal.negate()
    normal.normalize()
    // Average the leading support feature, then clamp it to the obstacle face.
    let low=Infinity,count=0
    for(let i=0;i<p.start.length;i++){
       supportVertex.lerpVectors(p.start[i],p.end[i],enter)
       const dist=supportVertex.dot(normal)
       if(dist<low-.0001){low=dist;count=1;point.copy(supportVertex)}
       else if(dist<=low+.0001){count++;point.add(supportVertex)}
    }
    supportVertex.copy(point).multiplyScalar(1/count)
    tri.closestPointToPoint(supportVertex,point)
    record(kind,p.name,enter)
 }
 function triangle(array,i,j,k,kind){
    if(ignoreTrees&&kind==='tree'||best&&best.t<=stepLo)return
    a.fromArray(array,i);b.fromArray(array,j);c.fromArray(array,k)
    if(asPoint){
       if(!trace.intersectTriangle(a,b,c,false,point))return
       const t=point.distanceTo(trace.origin)/rayLength
       if(t>1||best&&t>=best.t)return
       tri.getNormal(normal)
       if(normal.dot(dir)>0)normal.negate()
       record(kind,'碎片',t)
       return
    }
    triBounds.makeEmpty().expandByPoint(a).expandByPoint(b).expandByPoint(c)
    if(!bounds.intersectsBox(triBounds))return
    edges[0].subVectors(b,a);edges[1].subVectors(c,b);edges[2].subVectors(a,c)
    face.crossVectors(edges[0],edges[1])
    if(face.lengthSq()<1e-14)return
    for(const p of current){
       if(p.skip||!p.box.intersectsBox(triBounds))continue
       if(kind==='ground'&&p.gear&&legOK)continue
       collide(p,kind)
    }
 }
 function ray(from,to,skipTrees=false){
    asPoint=true;ignoreTrees=skipTrees;stepLo=0;stepSpan=1;best=null
    trace.origin.copy(from);dir.subVectors(to,from)
    rayLength=dir.length()
    if(rayLength<EPS)return null
    dir.multiplyScalar(1/rayLength)
    bounds.makeEmpty().expandByPoint(from).expandByPoint(to).expandByScalar(.0001)
    query(bounds,triangle)
    return best
 }
 const high=new V(),low=new V()
 function support(x,z,yMax=2500){
    if(!Number.isFinite(yMax))yMax=2500
    const y=ground(x,z)
    if(y>=yMax)return y
    const hit=ray(high.set(x,yMax,z),low.set(x,y,z),true)
    return hit?hit.y:y
 }
 const fromQ=new T.Quaternion(),toQ=new T.Quaternion(),fromPos=new V(),toPos=new V()
 const clearance=s=>s.grounded&&s.pitch>0?1.95*sin(s.pitch):0
 function sweep(from,to){
    const jet=to.kind==='f'
    current=shapes[to.kind]
    if(!current)return null
    // The regional terrain and all obstacles are comfortably below this.
    const lowAltitude=min(from.y,to.y)
    if(lowAltitude>1100||lowAltitude>205&&max(abs(from.x),abs(to.x),abs(from.z),abs(to.z))<2350)return null
    asPoint=ignoreTrees=false;best=null
    fromPos.set(from.x,from.y+(jet?clearance(from):0),from.z)
    toPos.set(to.x,to.y+(jet?clearance(to):0),to.z)
    fromQ.setFromEuler(euler.set(from.roll||0,from.yaw||0,from.pitch||0,'YZX'))
    toQ.setFromEuler(euler.set(to.roll||0,to.yaw||0,to.pitch||0,'YZX'))
    const gear=jet?clamp(to.gear??1,0,1):1
    const stable=abs(to.roll||0)<=.24&&(to.pitch||0)>=-.17
    const speed=abs(to.speed||0)
    // The simulation already handles normal wheel/skid contact, runway and
    // landing-site validation. Even during landing, wings and rotors stay live.
    const rolling=speed<=20||abs(to.x)<1697&&abs(to.z-1900)<28&&speed<=125
    legOK=!!to.grounded||!!from.grounded||stable&&(to.vs||0)>=(jet?-7:-4.5)&&
       (jet?gear>=.999&&rolling:speed<=8)
    const steps=max(1,Math.ceil(fromPos.distanceTo(toPos)/24),Math.ceil(fromQ.angleTo(toQ)/.025))
    stepSpan=1/steps
    for(let j=0;j<steps;j++){
       stepLo=j*stepSpan
       q0.slerpQuaternions(fromQ,toQ,stepLo);q1.slerpQuaternions(fromQ,toQ,stepLo+stepSpan)
       mid.slerpQuaternions(q0,q1,.5)
       a0.lerpVectors(fromPos,toPos,stepLo);a1.lerpVectors(fromPos,toPos,stepLo+stepSpan)
       bounds.makeEmpty()
       for(const p of current){
          p.skip=jet&&p.gear&&gear<.05
          if(p.skip)continue
          p.box.makeEmpty()
          for(let i=0;i<p.verts.length;i++){
             const point=p.verts[i],start=p.start[i].copy(point),end=p.end[i].copy(point)
             if(jet&&p.gear){
                const amount=1-gear
                start.y+=amount;end.y+=amount
                start.z*=gear;end.z*=gear
             }
             start.applyQuaternion(q0).add(a0);end.applyQuaternion(q1).add(a1)
             p.box.expandByPoint(start).expandByPoint(end)
          }
          for(let i=0;i<p.faces.length;i++)p.normals[i].copy(p.faces[i]).applyQuaternion(mid)
          for(let i=0;i<p.edges.length;i++)p.directions[i].copy(p.edges[i]).applyQuaternion(mid)
          bounds.union(p.box)
       }
       query(bounds,triangle)
       if(best)break
    }
    return best
 }
 return {sweep,ray,ground,support}
}
