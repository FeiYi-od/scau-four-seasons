// SPDX-License-Identifier: MIT
// Secondary simulation for an arcade crash. Nothing is detached from the
// imported asset. Only the short-lived transforms and scorched finishes are new.
import * as T from 'three'
const V=T.Vector3, clamp=T.MathUtils.clamp
const up=new V(0,1,0),axis=new V(),spin=new T.Quaternion()
function groupOf(node,jet){
 for(let p=node;p;p=p.parent){
   const n=p.name
   if(!jet){
     if(n==='MainRotor')return 'rotor'
     if(/TailRotor|UH1_tailboom|UHFrame_Boom|ZSkin_Aft|ZDrive_(Long|Canted|Tail)|UHFrame_Tail/.test(n))return 'tail'
     if(/^(CargoDoor|EngineDoor)_/.test(n))return n
   }else{
     if(/^F(10_|11_|_Flap_|_WingCover_)/.test(n))return /_L($|_)/.test(n)?'left':'right'
     if(/^F21_|^F_Rudder/.test(n))return 'fin'
     if(/^F_Stab/.test(n))return n.slice(0,8)
   }
 }
 return 'core'
}
// Radial opacity with a scalloped contour; reused for turbulent smoke, flash,
// and the translucent dust at the foot of the plume.
function cloudTexture(rand,soft){
 const N=128,c=document.createElement('canvas');c.width=c.height=N
 const g=c.getContext('2d'),pixels=g.createImageData(N,N)
 const seeds=Array.from({length:32},()=>[.50*(rand()-.5),.50*(rand()-.5),.21+rand()*.57])
 const sq=a=>a*a
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const u=x/64-1,v=y/64-1,off=(y*N+x)*4,d=Math.hypot(u,v)
   let a=0
   if(soft)a=Math.pow(Math.max(0,1-d),2)
   else{
     for(const [i,j,r] of seeds)a+=Math.max(0,1-(sq(u-i)+sq(v-j))/(r*r))
     a=Math.min(1,a*.28)*Math.max(0,1-d*d)*(.89+.11*rand())
   }
   pixels.data.set([255,255,255,Math.round(255*a)],off)
 }
 g.putImageData(pixels,0,0)
 return new T.CanvasTexture(c)
}
export function createWreck(scene,collision){
 let seed=6500
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const plume=cloudTexture(rand,false),flare=cloudTexture(rand,true)
 const chips=new T.BoxGeometry(1,1,1),rim=new T.RingGeometry(.91,1,64)
 const root=new T.Group(),sun=new T.PointLight(0xff8228,0,40)
 root.name='Impact';scene.add(root)
 let active=null
 function clear(){
   if(!active)return
   active.aircraft.rig.visible=true
   for(const mat of active.materials)mat.dispose()
   root.clear();active=null
 }
 function start(aircraft,s){
   clear()
   const hit=s.crash,jet=s.kind==='f',water=hit.kind==='water'
   const rig=aircraft.rig,origin=new V(hit.x,hit.y,hit.z)
   const normal=new V(hit.nx,hit.ny,hit.nz).normalize()
   const velocity=new V(hit.vx,hit.vy,hit.vz)
   if(normal.dot(velocity)>0)normal.negate()
   const energy=clamp(.34+Math.sqrt(hit.speed/240)*.78,.36,1.25)
   const blast=!water&&hit.speed>18
   const bodies=[],clouds=[],materials=new Set(),byPart=new Map()
   const state=active={aircraft,bodies,clouds,materials,water,origin,normal,energy,blast,time:0,centre:new V(),velocity}
   const keep=m=>{materials.add(m);return m}
   rig.updateWorldMatrix(true,true)
   const skin=new Map()
   function scorch(m){
      if(!skin.has(m)){
        const dark=keep(m.clone())
        dark.color?.multiplyScalar(water?.84:.47)
        if(dark.roughness!=null)dark.roughness=.86
        if(dark.emissive)dark.emissive.setScalar(0)
        skin.set(m,dark)
      }
      return skin.get(m)
   }
   const model=rig.children[0]
   function visit(o){
     if(!o.visible||o.isSkinnedMesh||o.name==='FlightCrew'||o.name==='SeatedVisitor')return
     if(o.isMesh){
       const tag=groupOf(o,jet)
       if(!byPart.has(tag))byPart.set(tag,new T.Group())
       const piece=new T.Mesh(o.geometry,Array.isArray(o.material)?o.material.map(scorch):scorch(o.material))
       o.matrixWorld.decompose(piece.position,piece.quaternion,piece.scale)
       piece.castShadow=piece.receiveShadow=true
       byPart.get(tag).add(piece)
     }
     for(const child of o.children)visit(child)
   }
   visit(model);rig.visible=false
   const forward=velocity.clone().normalize()
   const side=new V(-forward.z,0,forward.x).normalize()
   const drift=velocity.clone().multiplyScalar(.27).clampLength(0,29)
   if(drift.dot(normal)<0)drift.addScaledVector(normal,-1.26*drift.dot(normal))
   const dark=keep(new T.MeshStandardMaterial({color:0x494d4b,metalness:.77,roughness:.53}))
   const hot=keep(new T.MeshBasicMaterial({color:0xffc55d,toneMapped:false}))
   function body(obj,tag,r){
      const large=tag==='core',chip=tag==='chip',sgn=tag==='left'?-1:tag==='right'?1:rand()*2-1
      const v=drift.clone().multiplyScalar(large?.72:.52+rand()*.64)
      v.addScaledVector(normal,energy*(large?1:rand()*6)).addScaledVector(side,sgn*energy*(large?1:6))
      const w=new V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(large?1.75:5)
      if(tag==='rotor'){w.y=9;w.x=.53;w.z=.61}
      if(chip)v.add(new V(rand()-.5,rand()*.75,rand()-.5).multiplyScalar(28*energy))
      else if(!large)v.y+=energy*(3+rand()*6)
      // At the impact pose, keep extremal hull samples in piece space.
      // A detached rotor must settle on a blade tip before its hub.
      const feet=[]
      if(!chip){
         const sample=new V()
         const extremes=[]
         for(const x of [-1,0,1])for(const y of [-1,0,1])for(const z of [-1,0,1])
           if(x||y||z)extremes.push({dir:new V(x,y,z),best:-Infinity,p:new V()})
         for(const m of obj.children){
            const a=m.geometry.attributes.position
            m.updateMatrix()
            for(let i=0;i<a.count;i+=Math.max(1,Math.floor(a.count/520))){
               sample.fromBufferAttribute(a,i).applyMatrix4(m.matrix)
               for(const e of extremes){
                  const dot=e.dir.dot(sample)
                  if(dot>e.best){e.best=dot;e.p.copy(sample)}
               }
            }
         }
         for(const e of extremes)feet.push(e.p)
      }
      const item={obj,v,w,r,large,chip,feet,settled:false}
      if(large)state.main=item
      bodies.push(item);root.add(obj)
   }
   for(const [tag,g] of byPart){
      const box=new T.Box3().setFromObject(g),centre=box.getCenter(new V())
      for(const m of g.children)m.position.sub(centre)
      g.position.copy(centre);g.name=tag
      const radius=tag==='core'?(jet?.96:1.28):tag==='tail'?.79:tag==='rotor'?.27:.31
      body(g,tag,radius)
   }
   state.centre.copy(state.main.obj.position)
   for(let i=0;i<(water?14:55);i++){
      const ember=blast&&i%2===0,mesh=new T.Mesh(chips,ember?hot:dark)
      mesh.position.copy(origin).addScaledVector(normal,.1)
      const size=ember?.034:.06+rand()*.16
      mesh.scale.set(size,size*(1+rand()*4),size*.61)
      body(mesh,'chip',size)
   }
   root.add(sun);sun.position.copy(origin).addScaledVector(normal,1.3)
   const add=(type,birth,life,color,glow=false)=>{
      const material=keep(new T.SpriteMaterial({map:type==='glow'?flare:plume,color,depthWrite:false,
         blending:glow?T.AdditiveBlending:T.NormalBlending,toneMapped:false,transparent:true,
         rotation:rand()*Math.PI*2,opacity:0}))
      const sp=new T.Sprite(material);sp.visible=false;root.add(sp)
      const p=new V(rand()-.5,rand()-.5,rand()-.5).multiplyScalar(2*energy)
      const v=new V(rand()-.5,rand()-.1,rand()-.5)
      if(type==='smoke')v.set(1.2+v.x,2.7+v.y,1.2*v.z)
      else if(type==='fire')v.multiplyScalar(3).addScaledVector(up,1.8)
      else if(type==='dust')v.multiplyScalar(11*energy).addScaledVector(normal,2)
      else if(type==='splash')v.multiplyScalar(14).addScaledVector(up,5)
      else if(type==='glow'){v.setScalar(0);p.setScalar(0)}
      clouds.push({sp,type,birth,life,p,v,a:rand(),spawned:false})
   }
   if(water){
      for(let i=0;i<64;i++)add('splash',rand()*.17,.84+rand()*1.66,0xe6fcff)
      for(let i=0;i<3;i++){
         const ring=new T.Mesh(rim,keep(new T.MeshBasicMaterial({color:0xeaffff,opacity:.65,transparent:true,depthWrite:false,side:T.DoubleSide})))
         ring.rotation.x=-Math.PI/2;ring.position.copy(origin);ring.position.y+=.14
         root.add(ring);clouds.push({sp:ring,type:'ring',birth:i*.34,life:3.6})
      }
   }else{
      for(let i=0;i<25;i++)add('dust',rand()*.12,1.2+rand()*1.35,0xb6a38c)
      if(blast){
         add('glow',0,.56,0xff9342,true)
         for(let i=0;i<44;i++)add('fire',i<15?rand()*.12:rand()*3,.4+rand()*.61,0xff8830,true)
      }
      for(let i=0;i<52;i++)add('smoke',.1+rand()*(blast?5:2),2.3+rand()*2.6,blast?0x302f33:0x797771)
   }
   const back=new V(-forward.x,.43,-forward.z)
   if(back.lengthSq()<.25)back.set(-1,.45,.6)
   if(Math.abs(normal.y)<.6)back.addScaledVector(normal,.91)
   back.normalize().addScaledVector(side,.67).normalize()
   state.eye=back;state.waterLine=hit.y
   frame(0)
 }
 const next=new V(),focus=new V(),offset=new V(),contact=new V(),toe=new V()
 function simulate(s,dt){
    for(const b of s.bodies){
       if(b.settled)continue
       const {obj,v,w,r}=b,p=obj.position
       v.y-=9.81*dt
       v.multiplyScalar(Math.exp(-(s.water?1.3:b.chip?.39:.12)*dt))
       next.copy(p).addScaledVector(v,dt)
       if(!s.water){
         const hit=collision.ray(p,next)
         if(hit&&Math.abs(hit.ny)<.7){
            axis.set(hit.nx,hit.ny,hit.nz).normalize()
            if(axis.dot(v)>0)axis.negate()
            v.addScaledVector(axis,-1.31*v.dot(axis))
            next.copy(p).addScaledVector(v,dt)
         }
         let below=b.chip?r:.03
         contact.set(0,0,0)
         for(const key of b.feet){
            toe.copy(key).applyQuaternion(obj.quaternion)
            if(-toe.y>below){below=-toe.y;contact.copy(toe)}
         }
         const floor=collision.support(next.x,next.z,p.y+.3)+below
         if(next.y<=floor&&v.y<=0){
            next.y=floor
            if(!b.chip&&contact.lengthSq()>.12){
              axis.crossVectors(contact,up)
              w.addScaledVector(axis,dt*4/(1+contact.lengthSq()*.36))
            }
            v.y=-v.y*(b.large?.19:.31)
            const drag=Math.exp(-(b.large?2.7:2)*dt)
            v.x*=drag;v.z*=drag;w.multiplyScalar(Math.exp(-5*dt))
            if(v.lengthSq()<.1&&w.lengthSq()<.05){b.settled=true;v.setScalar(0)}
         }
       }else if(next.y<s.waterLine-r){
          next.y=Math.max(next.y,s.waterLine-5);v.y=Math.max(-1.3,v.y)
          if(next.y<=s.waterLine-5)b.settled=true
       }
       p.copy(next)
       if(w.lengthSq()>1e-6)obj.quaternion.premultiply(spin.setFromAxisAngle(axis.copy(w).normalize(),w.length()*dt))
       if(b.chip&&s.time>1.32)obj.visible=false
    }
 }
 function frame(dt){
    const s=active
    if(!s)return
    for(let t=dt;t>1e-6;t-=1/90){
       const step=Math.min(t,1/90)
       s.time+=step
       if(s.time<13)simulate(s,step)
    }
    const t=s.time,core=s.main.obj.position
    s.centre.lerp(core,1-Math.exp(-dt*6))
    sun.intensity=s.blast?Math.max(0,780*Math.exp(-t*5.8)+Math.max(0,1-t/3.4)*(41+18*Math.sin(t*23))):0
    sun.position.lerp(core,1-Math.exp(-dt*7))
    for(const {obj} of s.bodies)if(obj.material?.color&&obj.material.isMeshBasicMaterial)obj.material.color.setRGB(1,.08+.73*Math.exp(-3*t),.03)
    for(const f of s.clouds){
       const {sp,type,birth,life}=f,age=t-birth,u=age/life
       sp.visible=u>=0&&u<1
       if(!sp.visible)continue
       if(type==='ring'){sp.scale.setScalar(1+u*18);sp.material.opacity=.67*(1-u);continue}
       if(!f.spawned){f.p.add(birth<.24?s.origin:core);f.spawned=true}
       sp.position.copy(f.p).addScaledVector(f.v,age)
       if(type==='splash')sp.position.y-=4.905*age*age
       let size=1,alpha=1-u
       if(type==='glow'){size=18+15*u;alpha*=.96}
       if(type==='dust'||type==='splash'){size=(1.35+u*6)*(1+f.a*.6);alpha*=.64}
       if(type==='fire'){
         size=(1+f.a)*Math.sin(Math.PI*(.12+.87*u))*(birth<.2?5.3:2.7)
         sp.material.color.setRGB(1.3,.11+.76*(1-u)**3,.02+.25*(1-u)**5)
       }
       if(type==='smoke'){
         size=(1+f.a*.54)*(1+Math.sqrt(u)*8)
         sp.position.x+=Math.sin(f.a*5+age*2)*u
         alpha*=Math.min(1,u*12)*.74
       }
       sp.material.rotation+=dt*(f.a-.5)
       sp.material.opacity=alpha;sp.scale.setScalar(size*s.energy)
    }
 }
 function cameraAt(camera,sky){
    const s=active,t=s.time,shake=Math.exp(-5*t)*s.energy*.32
    focus.copy(s.centre)
    if(s.water)focus.y=Math.max(s.waterLine,focus.y)
    focus.y+=.5
    offset.copy(s.eye).multiplyScalar(19+7*(1-Math.exp(-t*.9)))
    offset.y+=3+3*Math.min(t*.3,1)
    camera.position.copy(focus).add(offset)
    // If the chase ray crosses a tree or a wall, move the camera in
    // front of the occluder instead of filming inside its crown.
    const hit=collision.ray(focus,camera.position)
    if(hit&&hit.t>.03&&hit.t<.98){
       const d=hit.t*.89
       if(d<.43){
         camera.position.set(focus.x+offset.x*.24,focus.y+20,focus.z+offset.z*.24)
       }else camera.position.lerpVectors(focus,camera.position,d)
    }
    camera.position.y=Math.max(collision.ground(camera.position.x,camera.position.z)+1.8,camera.position.y)
    focus.x+=shake*Math.sin(129*t);focus.y+=shake*Math.cos(83*t)
    camera.up.copy(up);camera.fov=51;camera.lookAt(focus);camera.updateProjectionMatrix()
    sky.position.copy(camera.position)
 }
 return {start,clear,frame,cameraAt,get active(){return active}}
}
