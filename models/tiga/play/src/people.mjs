// Only drawables mounted by the campus participate. Their normal timeline
// pauses in giant mode. Keep the hit clock and ragdoll worlds private to the
// sandbox, including for footballers that do not have a social.people row.
const hz=90
const ease=x=>{x=Math.max(0,Math.min(x,1));return x*x*(3-2*x)}
const segments=[
  ['head','neck',.145],['neck','thorax',.195],['thorax','hip',.204],
  ...['L','R'].flatMap(k=>[['thigh'+k,'knee'+k,.11],['knee'+k,'foot'+k,.096],
    ['arm'+k,'elbow'+k,.084],['elbow'+k,'hand'+k,.075],['hand'+k,'tips'+k,.065]])
]

export function people({T,w,view,ph,motor}) {
  const crowd=view.neighbours, effects=new T.Group(), live=new Map(), struck=new Set()
  effects.name='校园人物 · 技能反馈'
  view.scene.add(effects)
  const V=T.Vector3, start=new V(), end=new V(), axis=new V(), v=new V()
  const a=new V(),b=new V(),origin=new V(),dir=new V()
  let clock=0,tracking=false
  const scope={physics:ph,state:w.state,events:w.events,society:{neighbours:[]}}
  const falls=new view.ragdolls.constructor(scope)
  const normal=crowd.update
  function follow(state,...args){
    const s=motor.s
    // Keep the actor's physical save point intact. Use the ground even
    // during high flight, otherwise the campus unloads everyone below.
    const p=[s.x,ph.stream.data.height(s.x,s.z),s.z]
    return normal.call(crowd,{...state,actor:{...state.actor,p}},...args)
  }
  function target(id){
    const rig=crowd.getRig(id)
    if(!rig || rig.root===view.player.root || !rig.root.parent || !rig.rig.hip.parent.visible)return
    for(let node=rig.root;node;node=node.parent)if(!node.visible)return
    return rig
  }
  function each(fn){
    function visit(root,id){
      const body=target(id)
      if(body?.root!==root)return
      root.updateMatrixWorld(true)
      fn(id,body)
    }
    crowd.local.visitMounted(visit)
    crowd.participants.visitMounted(visit)
  }

  // Finite capsule, including the rounded ends. Read the actual bones so
  // the hit follows a fallen player rather than an upright ghost at spawn.
  function cap(radius){
    const r2=radius*radius
    const sphere=c=>{
      v.subVectors(origin,c)
      const along=v.dot(dir),q=v.lengthSq()-r2
      if(q<=0)return 0
      return along<0&&along*along>=q ? -along-Math.sqrt(along*along-q) : Infinity
    }
    let t=Math.min(sphere(a),sphere(b))
    axis.subVectors(b,a);v.subVectors(origin,a)
    const ll=axis.lengthSq(),ld=axis.dot(dir),lv=axis.dot(v)
    if(ll<1e-10)return t
    const A=ll-ld*ld,B=ll*v.dot(dir)-ld*lv,C=ll*(v.lengthSq()-r2)-lv*lv
    if(C<=0&&lv>=0&&lv<=ll)return 0
    const det=B*B-A*C
    if(A>1e-10 && det>=0){
      const d=(-B-Math.sqrt(det))/A,h=lv+d*ld
      if(d>=0&&h>=0&&h<=ll)t=Math.min(t,d)
    }
    return t
  }
  function ray(from,d,range){
    if(!(range>0)||!d.lengthSq())return null
    origin.copy(from);dir.copy(d).normalize()
    let nearest=null
    each((id,{rig,root})=>{
      const scale=Math.abs(root.scale.y)
      for(const [p,q,r] of segments){
        a.setFromMatrixPosition(rig[p].matrixWorld);b.setFromMatrixPosition(rig[q].matrixWorld)
        const distance=cap(r*scale)
        if(distance<=range){nearest={id,distance};range=distance}
      }
    })
    return nearest
  }
  function aimPoints(){
    const points=[]
    each((id,{rig})=>points.push(new V().setFromMatrixPosition(rig.thorax.matrixWorld)))
    return points
  }
  function shielded(point,centre,dist){
    if(dist<.12)return false
    axis.subVectors(centre,point).normalize()
    start.copy(point).addScaledVector(axis,.05)
    if(motor.env.ray(start,axis,dist-.1))return true
    for(let i=.35;i<dist-.1;i+=.7){
      v.copy(point).addScaledVector(axis,i)
      if(ph.stream.data.height(v.x,v.z)>v.y+.04)return true
    }
    return false
  }

  // One local effect per participant. Never tint clothing or clone the
  // shared character geometry. Free all effect resources on reset/exit.
  function makeFx(kind){
    const group=new T.Group()
    const ice=kind==='freeze',lock=kind==='cyclone'
    const tint=ice?0x96eaff:lock?0xba8dff:kind==='flash'?0xfff4b4:0xffb474
    if(ice){
      const shell=new T.Mesh(new T.IcosahedronGeometry(1,1),new T.MeshStandardMaterial({
        color:tint,emissive:0x1679b3,emissiveIntensity:.55,flatShading:true,transparent:true,
        depthWrite:false,metalness:.24,roughness:.15
      }))
      shell.position.y=.95;shell.scale.set(.68,1.32,.69);group.add(shell)
    }
    const rings=lock?4:ice?2:3
    for(let i=0;i<rings;i++){
      const ring=new T.Mesh(new T.TorusGeometry(1,lock?.054:.035,6,40,lock?5.2:Math.PI*2),new T.MeshBasicMaterial({
        color:tint,transparent:true,depthWrite:false,toneMapped:false,blending:T.AdditiveBlending
      }))
      ring.rotation.order='YXZ';ring.rotation.x=Math.PI/2
      group.add(ring)
    }
    effects.add(group)
    return group
  }
  function displayFx({fx,kind,age,duration},root) {
    const ice=kind==='freeze',lock=kind==='cyclone',hold=ice||lock
    const opacity=hold?ease(age/.09)*ease((duration-age)/.34):1-ease(age/.54)
    fx.visible=opacity>.001
    if(!fx.visible)return
    fx.position.copy(root.position)
    fx.scale.setScalar(root.scale.y)
    for(const [i,mesh] of fx.children.entries()){
      if(ice&&!i){mesh.material.opacity=.54*opacity;continue}
      const phase=age*4.8+i*1.72
      mesh.rotation.y=phase
      mesh.position.y=hold?.35+i*.39+.105*Math.sin(phase):1.22+Math.sin(i*2)*age
      mesh.scale.setScalar(hold?.67+.065*Math.cos(phase):.15+age*(3+i))
      if(!hold)mesh.rotation.x=i*.83
      mesh.material.opacity=opacity*.88
    }
  }
  function release(entry){
    entry.fx.removeFromParent()
    for(const m of entry.fx.children){m.geometry.dispose();m.material.dispose()}
  }
  // Probe an unobstructed return corridor before displacing the actor.
  // The existing ragdoll solver handles contact against the actual floor.
  function corridor(id,p,away,reach) {
    const ignore=['player',id],dest=[0,0,0]
    for(let i=.1;i<=reach+.001;i+=.1){
      const at=[p[0]+i*away.x,p[1],p[2]+i*away.z]
      const ground=ph.support(at,.15,.24,ignore)
      if(!ground||Math.abs(ground.y-p[1])>.13)break
      at[1]=ground.y
      if(ph.standBlocker(at,ignore,.06,0,1.76)||ph.traceWalk(p,at,ignore,1.76))break
      for(let j=0;j<3;j++)dest[j]=at[j]-p[j]
    }
    return dest
  }
  function hit(point,radius,kind,id){
    let total=0
    each((key,{rig,root})=>{
      end.setFromMatrixPosition(rig.hip.matrixWorld)
      const d=end.distanceTo(point),direct=id===key
      if(!direct&&(d>radius||shielded(point,end,d)))return
      const prev=live.get(key)
      if(prev?.kind===kind && prev.age<.45)return
      if(prev)release(prev)
      const trap=kind==='freeze'||kind==='cyclone'
      const flash=kind==='flash'
      const duration=trap?kind==='freeze'?3.2:2.6:flash?.82:2.92
      const p=prev?.base.toArray()??root.position.toArray()
      axis.subVectors(end,point);axis.y=0
      if(axis.lengthSq()<.01)axis.set(p[0]-motor.s.x,0,p[2]-motor.s.z)
      if(axis.lengthSq()<.01)axis.set(0,0,-1)
      axis.normalize()
      const impact=trap?null:{at:clock,cause:clock,side:axis.x<0?-1:1,dir:axis.toArray(),response:flash?'flinch':'fall',
        from:[0,0,0],to:corridor(key,p,axis,flash?.1:.8)}
      live.set(key,{id:key,kind,age:0,duration,impact,fx:makeFx(kind),root,base:new V(...p)})
      struck.add(key);total++
    })
    return total
  }

  const restores=[]
  function restore(){
    falls.restorePose()
    for(const {root,base} of restores)root.position.copy(base)
    restores.length=0
  }
  function step(dt){clock+=dt*hz;for(const entry of live.values())entry.age+=dt}
  let showing=false
  function update(){
    if(!live.size&&!showing)return
    restore()
    const rows={},ids=scope.society.neighbours
    ids.length=0
    for(const [id,entry] of live){
      const body=target(id)
      const {root,age,duration,impact,base}=entry
      if(body?.root!==root || age>=duration){release(entry);live.delete(id);continue}
      base.copy(root.position)
      restores.push(entry)
      if(impact){
        const fall=impact.response==='fall', n=Math.max(0,clock-impact.at-4)
        const offset=ease(n/(fall?46:8))*(1-ease((n-(fall?191:12))/(fall?66:38)))
        root.position.addScaledVector(v.fromArray(impact.to),offset)
        rows[id]={p:base.toArray(),impact}
        ids.push({id})
      }else if(entry.kind==='cyclone'){
        root.position.y+=.35*ease(age/.32)*ease((duration-age)/.32)
      }
      displayFx(entry,root)
    }
    falls.residents({tick:clock,social:{people:rows}},target)
    showing=ids.length>0
  }
  function track(active){
    restore()
    if(active===tracking)return
    tracking=active
    if(active)crowd.update=follow
    else if(crowd.update===follow)crowd.update=normal
  }
  function reset(){
    track(false)
    falls.dispose()
    for(const entry of live.values())release(entry)
    live.clear();struck.clear();clock=0;showing=false
  }
  return {ray,aimPoints,hit,step,update,track,reset,get count(){return struck.size},get active(){return live.size}}
}
