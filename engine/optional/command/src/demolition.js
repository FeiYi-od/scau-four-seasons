// Damage is a world-space operation. The streamed page, replacement GLB and
// directional depth pass all use the same centres as the simulation.
import * as T from 'three'
import {precutCount,precutCell} from './precut.js'
const V=T.Vector3, U=12, tau=Math.PI*2, up=new V(0,1,0)
const header=/*glsl*/`
uniform int wsCount;
uniform vec3 wsLow,wsHigh;
uniform vec4 wsCentre[${U}],wsAxis[${U}];
bool wsOutside(vec3 p){
  return wsCount==0 || any(lessThan(p,wsLow)) || any(greaterThan(p,wsHigh));
}
`
const surface=header+/*glsl*/`
float wsHash(vec2 a){
  vec3 b=fract(vec3(a.xyx)*vec3(.173,.149,.127));
  b+=dot(b,b.zxy+27.31);
  return fract((b.x+b.y)*b.z);
}
float wsNoise(vec2 a){
  vec2 i=floor(a),u=fract(a);u=u*u*(3.-2.*u);
  return mix(mix(wsHash(i),wsHash(i+vec2(1.,0.)),u.x),
    mix(wsHash(i+vec2(0.,1.)),wsHash(i+vec2(1.)),u.x),u.y);
}
void wsWound(vec3 p,inout vec3 rgb){
  if(wsOutside(p))return;
  for(int j=0;j<${U};++j){
    if(j>=wsCount)break;
    vec4 c=wsCentre[j],frame=wsAxis[j];
    vec3 q=p-c.xyz;
    float rr=dot(q,q);
    if(rr>33.)continue;
    bool opened=c.w>0.;
    float r=abs(c.w);
    if(rr>r*r*3.95)continue;
    float radial=sqrt(rr);
    bool floorEdge=p.y<=frame.w;
    // The navigation height field survives a facade break.
    if(opened && !floorEdge && radial<r)discard;
    vec3 side=abs(frame.y)<.92?normalize(vec3(frame.z,0.,-frame.x)):vec3(1.,0.,0.);
    vec2 uv=vec2(dot(q,side),dot(q,cross(frame.xyz,side)));
    if(floorEdge)uv=q.xz;
    vec2 st=uv+vec2(c.x,c.z)*.27;
    float broad=wsNoise(st*2.3)-.5;
    float grain=wsNoise(st*28.)-.5;
    float chip=wsNoise(st*7.)-.5;
    float relief=broad*.48+chip*.17+grain*.073;
    // Only the shallow spalled lip extends past the collision surface.
    if(opened && !floorEdge && radial<r+clamp(.07-relief,0.,.225))discard;
    float e=radial-r+relief+grain*.087;
    float recess=abs(dot(q,frame.xyz));
    // Narrow chipped perimeter. Cracks widen and branch after each hit.
    float bend=broad*.31+chip*.078+grain*.031;
    float theta=atan(uv.y,uv.x+.0001);
    float split=abs(fract(theta*2.228169+radial*.44+bend+.27)-.5);
    float branch=abs(fract(theta*3.660564-radial*.52+bend*.86+.14)-.5);
    float fissure=1.-smoothstep(.0,.048,min(split,branch+.015));
    float soot=1.-smoothstep(opened?.12:-.22,opened?1.87:1.01,e);
    float crack=fissure*(1.-smoothstep(.15,1.4,e))*smoothstep(-.55,.1,e);
    float rim=(1.-smoothstep(.06,.31,abs(e)))*(.67+.64*chip)*(1.-smoothstep(.38,1.17,recess));
    vec3 ash=vec3(.031,.026,.022)*(.77+grain*.63+broad*.66);
    vec3 stone=vec3(.215,.172,.139)*(.85+grain*.92+chip*.54);
    if(!opened)rim*=.72;
    if(floorEdge){rim=0.;soot=max(soot*.57,.88*(1.-smoothstep(.6,1.53*r,length(q.xz)+broad*.96+chip*.43)));crack*=.39;}
    rgb=mix(rgb,ash,soot*.94);
    rgb=mix(rgb,stone,rim);
    rgb*=1.-.94*crack;
    if(opened && !floorEdge)rgb*=1.-.61*(1.-smoothstep(.0,1.96,e))*(.65+.35*grain);
  }
}
`
// Respect existing paint, lighting and weather material hooks. A zero count
// bypasses the inner work. No extra draw or texture is needed for cracked paint.
function bind(m,u,seen,renderer,page=false){
  if(!m||seen.has(m))return
  const vertex=m.isShaderMaterial && m.fragmentShader.includes('gl_FragColor=vec4(shade,1.)')
  if(!page&&!vertex&&!m.isMeshStandardMaterial)return
  // Three reuses the program on the next visit without re-running onBeforeCompile.
  // Bind this match to both the material and its last renderer-owned uniform map.
  const props=renderer?.properties?.get(m)
  function attach(table){
    if(table)Object.assign(table,u)
  }
  attach(m.uniforms);attach(props?.uniforms)
  if(props)props.uniformsList=null
  const before=m.onBeforeCompile,key=m.customProgramCacheKey()
  const priorKey=m.customProgramCacheKey
  const program=m.customProgramCacheKey=()=>key+'-ws-cut-r2'
  const hook=m.onBeforeCompile=function(s,r){
    before.call(this,s,r)
    attach(s.uniforms)
    if(page){
      s.fragmentShader=surface+s.fragmentShader.replace('float fog=rangeFog(d);','wsWound(point,lit); float fog=rangeFog(d);')
    }else if(vertex){
      s.vertexShader='varying vec3 wsWorld;\n'+s.vertexShader.replace('vec3 eye=world.xyz','wsWorld=world.xyz; vec3 eye=world.xyz')
      s.fragmentShader=surface+'varying vec3 wsWorld;\n'+s.fragmentShader.replace('gl_FragColor=vec4(shade,1.);',
        'vec3 wsColor=shade*shade; wsWound(wsWorld,wsColor); gl_FragColor=vec4(sqrt(max(wsColor,vec3(0.))),1.);')
    }else{
      s.fragmentShader=surface+s.fragmentShader.replace('#include <opaque_fragment>',
        'wsWound(cameraPosition-vViewPosition*mat3(viewMatrix),outgoingLight);\n#include <opaque_fragment>')
    }
  }
  // Streamed models are released independently of the command view.
  // Do not retain their materials, or remove a later owner's hook.
  function undo(){
    if(m.onBeforeCompile===hook)m.onBeforeCompile=before
    if(m.customProgramCacheKey===program)m.customProgramCacheKey=priorKey
    for(const table of [m.uniforms,props?.uniforms]){
      if(table)for(const k of Object.keys(u))if(table[k]===u[k])delete table[k]
    }
    if(props)props.uniformsList=null
    m.removeEventListener('dispose',undo)
    seen.delete(m)
    m.needsUpdate=true
  }
  seen.set(m,undo)
  m.addEventListener('dispose',undo)
  m.needsUpdate=true
}
function cast(u){
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.customProgramCacheKey=()=>'ws-wall-depth-r2'
  depth.onBeforeCompile=s=>{
    Object.assign(s.uniforms,u)
    s.vertexShader='varying vec3 wsWorld;\n'+s.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n wsWorld=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader=header+'varying vec3 wsWorld;\n'+s.fragmentShader.replace('#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      if(!wsOutside(wsWorld)){
        for(int j=0;j<${U};j++){
          if(j>=wsCount)break;
          vec4 c=wsCentre[j];
          if(c.w>0. && wsWorld.y>wsAxis[j].w && distance(wsWorld,c.xyz)<c.w)discard;
        }
      }`)
  }
  return depth
}
function random(seed){
  let s=seed|0
  return ()=>{s=(Math.imul(s,1664525)+1013904223)|0;return (s>>>0)/4294967296}
}
function aggregate(){
  // Angular, broken slabs with paired faces. Low poly-count allows a dense
  // debris field to be retained after the impact effects have cleared.
  const g=new T.BufferGeometry(),p=[]
  const a=[[-1,-.8,.32],[-.56,-.9,-.85],[.64,-.67,-.96],[1.,-.75,.51],[-.66,-.76,.97]]
  const b=[[-.93,.32,.19],[-.64,.68,-.74],[.75,1.,-.48],[.81,.41,.73],[-.5,.19,1.]]
  for(let i=0;i<5;i++){
    const j=(i+1)%5
    p.push(...a[i],...b[i],...a[j],...b[i],...b[j],...a[j])
    if(i>0&&i<4)p.push(...a[0],...a[i],...a[i+1],...b[0],...b[i+1],...b[i])
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals()
  return g
}
const concrete=[0x655f57,0x979183,0x958775,0x514944,0x7d7467,0x3b3631,0x805a49,0x69574d,0xaaa69d]
const brick=new T.Color(),scratch=new T.Object3D()
function scatter(d,P,rocks,rods,time){
  const c=new V(d.x,d.y,d.z),n=new V(d.nx,d.ny,d.nz).normalize()
  const side=Math.abs(n.y)<.92?new V(n.z,0,-n.x).normalize():new V(1,0,0)
  const vertical=new V().crossVectors(n,side).normalize()
  const seed=Math.round(d.x*799+d.z*1921+d.y*43)
  let rand=random(seed)
  const pick=()=>concrete[Math.floor(rand()*concrete.length)]
  const r=d.r||2.8
  if(!d.hp){
    // Probe the original surface before attaching aggregate. A neighbouring
    // window or an open doorway cannot support a floating edge of masonry.
    for(let i=0;i<90;i++){
      const a=tau*(i+rand())/90,dir=side.clone().multiplyScalar(Math.cos(a)).addScaledVector(vertical,Math.sin(a))
      const edge=c.clone().addScaledVector(dir,r+rand()*.14)
      const start=edge.clone().addScaledVector(n,.75),end=edge.clone().addScaledVector(n,-.71)
      const hit=P.hit(start.x,start.y,start.z,end.x,end.y,end.z)
      if(!hit?.solid || hit.y<P.height(hit.x,hit.z)+.12)continue
      const base=new V(hit.x,hit.y,hit.z)
      if(Math.abs(n.x*hit.nx+n.y*hit.ny+n.z*hit.nz)<.48)continue
      const thick=(.53+.34*Math.sin(7*a)+.13*Math.sin(15*a))
      const k=.03+rand()*.094+thick*.093
      if(thick>.28||rand()>.57){
        base.addScaledVector(n,-.015+rand()*.055).addScaledVector(dir,-k*.09)
        rocks.push({end:base,size:new V(k*(.95+rand()*.67),k*(.48+rand()),k*.81),color:pick(),turn:rand()*6})
        if(thick>.66){
          const mid=base.clone().addScaledVector(dir,-.073).addScaledVector(n,-.17)
          rocks.push({end:mid,size:new V(k*.71,k*1.09,k*.93),color:pick(),turn:rand()*6})
        }
      }
      if(rand()>.17)continue
      const tip=base.clone().addScaledVector(dir,-(.34+rand()*.67)).addScaledVector(n,rand()*.43-.22)
      const elbow=tip.clone().lerp(base,.56).addScaledVector(n,.08*rand())
      tip.y-=.19*rand()
      rods.push([base,elbow],[elbow,tip])
    }
  }
  // Stage-specific chips persist after settling. The same seed and match
  // clock reproduce the pile when a client joins or the player zooms back.
  const h=new V(n.x,0,n.z).normalize()
  if(!h.lengthSq())h.set(0,0,1)
  for(let step=2;step>=d.hp;step--){
    rand=random(seed+step*2109+3)
    const full=!step,count=full?204:22
    for(let i=0;i<count;i++){
      const k=full?.052+.33*Math.pow(rand(),3):.041+rand()*.087
      const length=(full?r:.8)*(.3+rand()*.85)
      const start=c.clone().addScaledVector(side,(rand()*2-1)*length)
        .addScaledVector(vertical,(rand()-.5)*length).addScaledVector(n,.12)
      const end=start.clone().addScaledVector(h,.16+Math.pow(rand(),2)*(full?4.24:2.52))
        .addScaledVector(side,(rand()-.5)*2)
      const pile=full?Math.max(0,1.-Math.hypot(c.x-end.x,c.z-end.z)/2.4):0
      end.y=P.height(end.x,end.z)+k*.36+.013+pile*pile*(.28+.43*rand())
      start.y=Math.max(start.y,end.y+.15)
      const span=.36+Math.sqrt((start.y-end.y)*.18)+.26*rand()
      rocks.push({start,end,support:end.y-k*.36,size:new V(k*(.87+.74*rand()),k*(.31+rand()*.59),k*(.54+.57*rand())),color:pick(),turn:rand()*tau,
        birth:step===d.hp?(d.at??time)-rand()*.041:-100,span,arc:.42+rand()*1.63})
    }
  }
}
// The six meshes are generated offline, packed with 16-bit local coordinates
// and byte indices. Only expand them when a damaged facade comes into focus.
// Hard normals and separate weathered / fresh finishes in one batch per shape.
function shardGeometry(i){
  const {points,indices,skinIndices}=precutCell(i)
  const p=[],colors=[],g=new T.BufferGeometry()
  for(let j=0;j<indices.length;j++){
    const k=indices[j]*3
    const x=points[k],y=points[k+1],z=points[k+2]
    const tint=.94+.06*Math.sin(x*7+y*5+z*29+i)
    p.push(x,y,z)
    if(j<skinIndices)colors.push(tint*.71,tint*.69,tint*.67)
    else colors.push(tint*1.36,tint*1.28,tint*1.21)
  }
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.userData.supportPoints=points
  g.computeVertexNormals()
  return g
}
const perSite=48,closeLimit=2
function prepareChips(rocks,start,d,index){
  const n=new V(d.nx,d.ny,d.nz).normalize()
  const horizontal=Math.abs(n.y)<.92?new V(n.z,0,-n.x).normalize():new V(1,0,0)
  const surface=new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(horizontal,n,horizontal.clone().cross(n)))
  // Prefer silhouette-sized fragments. Use the original low-detail pieces
  // for grit, preserving the scatter seed and the count of moving objects.
  const near=rocks.slice(start)
  near.sort((a,b)=>b.size.lengthSq()-a.size.lengthSq())
  let edges=0,loose=0,total=0
  for(const r of near){
    if(r.start){if(loose++>=perSite-12)continue}
    else if(edges++>=12)continue
    const shape=(total++ + ((d.id??index)>>>0)*5)%precutCount
    r.chip={site:1<<index,shape,surface,
      size:new V(r.size.x*1.12,r.size.y*(shape<3?.65:1.05),r.size.z*1.10)}
  }
}
function flush(a,n){
  if(!a||!n)return
  a.clearUpdateRanges()
  a.addUpdateRange(0,n*a.itemSize)
  a.needsUpdate=true
}
export function makeDemolition(view,P){
  const sc=view.scene,land=view.landscape,seen=new Map(),bound=new WeakSet()
  const enhanced=new URLSearchParams(globalThis.location?.search||'').get('fragments')!=='0'
  const arr=()=>({value:Array.from({length:U},()=>new T.Vector4())})
  const u={wsCount:{value:0},wsLow:{value:new V()},wsHigh:{value:new V()},wsCentre:arr(),wsAxis:arr()}
  const depth=cast(u)
  for(const m of land?.paints??[])bind(m,u,seen,view.renderer,true)
  const rubble=new T.InstancedMesh(aggregate(),new T.MeshStandardMaterial({roughness:.95,flatShading:true}),U*430)
  const bars=new T.InstancedMesh(new T.CylinderGeometry(.017,.016,1,5),new T.MeshStandardMaterial({color:0x442e20,roughness:.68,metalness:.59}),U*180)
  for(const m of [rubble,bars]){
    m.name='WS · '+(m===bars?'rebar':'rubble')
    m.visible=false;m.receiveShadow=true;m.castShadow=!view.software
    m.count=0;sc.add(m)
  }
  rubble.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const batches=[rubble],siteMemory=[]
  let shardMat,clock=-1,until=-1,revision=-1,rocks=[],mask=0,disposed=false
  function loadShards(){
    if(shardMat)return
    shardMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,flatShading:true})
    for(let i=0;i<precutCount;i++){
      const capacity=closeLimit*Math.ceil(perSite/precutCount)
      const mesh=new T.InstancedMesh(shardGeometry(i),shardMat,capacity)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.visible=false;mesh.receiveShadow=true;mesh.castShadow=!view.software
      mesh.name='WS · precut '+i;mesh.count=0
      sc.add(mesh);batches.push(mesh)
    }
  }
  const nearby=new T.Box3(u.wsLow.value,u.wsHigh.value)
  const depthCasters=new Set()
  function restore(){
    for(const m of depthCasters)if(m.customDepthMaterial===depth)m.customDepthMaterial=undefined
    depthCasters.clear()
  }
  function installDepth(mesh){
    if(!mesh.isInstancedMesh&&!mesh.customDepthMaterial){
      mesh.customDepthMaterial=depth;depthCasters.add(mesh)
    }
  }
  function refresh(sites){
    restore()
    for(const m of land?.paints??[])bind(m,u,seen,view.renderer,true)
    for(const e of land?.loaded??[]){
      for(const ch of e.resident??[]){
        if(ch.level===0&&ch.material===0&&nearby.intersectsBox(ch.box))installDepth(ch.mesh)
      }
    }
    for(const slot of land?.models?.slots??[]){
      const root=slot.visible?.root
      if(!root)continue
      const [l,t,r,b]=slot.record.bounds
      if(!sites.some(d=>d.x>=l-6&&d.x<=r+6&&d.z>=t-6&&d.z<=b+6))continue
      if(!bound.has(root)){
        root.traverse(o=>{
          if(o.isMesh)for(const m of Array.isArray(o.material)?o.material:[o.material])bind(m,u,seen,view.renderer)
        })
        bound.add(root)
      }
      root.traverse(o=>{if(o.isMesh&&o.castShadow)installDepth(o)})
    }
  }
  function reset(sites=[],time=0){
    u.wsCount.value=sites.length
    for(const m of batches){m.visible=false;m.count=0}
    bars.visible=false;bars.count=0
    siteMemory.length=0
    rocks=[];until=-1;clock=-1;revision=-1;mask=0
    restore()
    if(!sites.length)return
    nearby.makeEmpty()
    const rods=[]
    sites.forEach((d,i)=>{
      siteMemory.push({...d})
      const v=new V(d.x,d.y,d.z)
      nearby.expandByPoint(v)
      const r=d.r||2.8
      u.wsCentre.value[i].set(d.x,d.y,d.z,!d.hp?r:d.hp===1?-r*.54:-r*.29)
      u.wsAxis.value[i].set(d.nx,d.ny,d.nz,P.height(d.x,d.z)+.09)
      const start=rocks.length
      scatter(d,P,rocks,rods,time)
      if(enhanced)prepareChips(rocks,start,d,i)
    })
    nearby.expandByScalar(5.8)
    rods.forEach(([a,b],i)=>{
      const dir=new V().subVectors(b,a)
      scratch.position.lerpVectors(a,b,.5)
      scratch.scale.set(1,dir.length(),1)
      scratch.quaternion.setFromUnitVectors(up,dir.normalize())
      scratch.updateMatrix();bars.setMatrixAt(i,scratch.matrix)
    })
    bars.count=rods.length;bars.visible=!!bars.count;flush(bars.instanceMatrix,bars.count)
    if(bars.count)bars.computeBoundingSphere()
    for(const v of rocks)if(v.start)until=Math.max(until,v.birth+v.span)
  }
  // At most two nearby openings use pre-cut models. A hysteresis band
  // avoids rebuilding instance buffers every time the camera grazes a limit.
  function selectMask(rig,quality){
    if(!enhanced)return 0
    const eye=view.camera?.position
    const range=quality==='low'||view.software?26:43
    let first=0,last=0,low=Infinity,second=Infinity
    for(let i=0;i<siteMemory.length;i++){
      const d=siteMemory[i],bit=1<<i,wasNear=!!(mask&bit)
      const focus=(rig.x-d.x)**2+(rig.z-d.z)**2+rig.d**2
      const lens=eye?(eye.x-d.x)**2+(eye.y-d.y)**2+(eye.z-d.z)**2:Infinity
      const distance=Math.min(lens,Number.isFinite(focus)?focus:Infinity)
      if(distance>(range+(wasNear?6:0))**2)continue
      const weight=distance*(wasNear?.84:1)
      if(weight<low){second=low;last=first;first=bit;low=weight}
      else if(weight<second){second=weight;last=bit}
    }
    return first|last
  }
  function assign(next){
    if(next)loadShards()
    mask=next;clock=-1
    for(const m of batches)m.count=0
    for(const v of rocks){
      const chip=v.chip&&(mask&v.chip.site)?v.chip:null
      const m=v.batch=batches[chip?chip.shape+1:0]
      v.slot=m.count++
      m.setColorAt(v.slot,brick.setHex(v.color))
      if(chip&&v.start&&chip.restY===undefined){
        // Put the lowest corner of the tilted cell on the settled pile.
        scratch.rotation.set(.28*Math.cos(v.turn),v.turn,.27*Math.sin(v.turn))
        scratch.scale.copy(chip.size);scratch.updateMatrix()
        const e=scratch.matrix.elements,points=m.geometry.userData.supportPoints
        let low=Infinity
        for(let i=0;i<points.length;i+=3){
          low=Math.min(low,e[1]*points[i]+e[5]*points[i+1]+e[9]*points[i+2])
        }
        chip.restY=v.support-low
      }
    }
    for(const m of batches){
      m.visible=!!m.count
      if(!m.visible)continue
      flush(m.instanceColor,m.count)
      m.boundingSphere=nearby.getBoundingSphere(new T.Sphere())
      m.boundingSphere.radius+=6
    }
  }
  function altered(sites){
    if(siteMemory.length!==sites.length)return true
    for(let i=0;i<sites.length;i++){
      const d=sites[i],v=siteMemory[i]
      if(v.id!==d.id||v.x!==d.x||v.y!==d.y||v.z!==d.z||v.hp!==d.hp||v.at!==d.at||
        v.nx!==d.nx||v.ny!==d.ny||v.nz!==d.nz||v.r!==d.r)return true
    }
    return false
  }
  const q=new T.Quaternion()
  function update(rig,game,dt){
    if(disposed)return
    const sites=game.s.damage||[],time=game.s.time
    if(!sites.length&&!siteMemory.length)return
    const active=sites.length>U?sites.slice(-U):sites
    const changed=altered(active)
    if(changed)reset(active,time)
    if(!active.length)return
    const seq=land?.groundRevision??0
    if(seq!==revision){refresh(active);revision=seq}
    const next=selectMask(rig,game.quality)
    if(changed||next!==mask)assign(next)
    if(clock===time||clock>=until&&clock>=0&&time>=until)return
    clock=time
    for(const v of rocks){
      const t=v.start?Math.min(1,Math.max(0,(time-v.birth)/v.span)):1
      const chip=v.batch!==rubble?v.chip:null
      if(t===1)scratch.position.copy(v.end)
      else{
        scratch.position.lerpVectors(v.start,v.end,t)
        scratch.position.y+=4*v.arc*t*(1-t)
      }
      const spin=(1-t)*v.turn
      scratch.rotation.set((v.start ? .28 : 1.14)*Math.cos(v.turn)+spin,v.turn+spin*2,(v.start ? .27 : 1.09)*Math.sin(v.turn)+spin)
      if(chip){
        if(v.start)scratch.position.y+=(chip.restY-v.end.y)*t
        if(!v.start||t<.32){
          q.setFromAxisAngle(up,v.turn).premultiply(chip.surface)
          scratch.quaternion.slerp(q,v.start?1-t/.32:.91)
        }
      }
      scratch.scale.copy(chip?chip.size:v.size)
      scratch.updateMatrix()
      v.batch.setMatrixAt(v.slot,scratch.matrix)
    }
    for(const m of batches)flush(m.instanceMatrix,m.count)
  }
  update.bindSite=m=>bind(m,u,seen,view.renderer)
  update.bindHorizon=m=>bind(m,u,seen,view.renderer,true)
  update.reset=()=>{if(!disposed)reset()}
  update.dispose=()=>{
    if(disposed)return
    reset();disposed=true
    for(const undo of seen.values())undo()
    for(const m of [...batches,bars]){
      m.removeFromParent();m.dispose();m.geometry.dispose()
    }
    rubble.material.dispose();bars.material.dispose();shardMat?.dispose();depth.dispose()
    batches.length=0
  }
  return update
}
