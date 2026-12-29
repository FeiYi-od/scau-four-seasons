// Destruction is scoped to this session. No edits to saved trips, shared
// geometry, vehicle positions or templates. A unit can switch between a live
// binding, a baked campus page and one or more parked instance batches.
export function targets({T,w,view,tank}){
  const removed=new Set(),units=new Map(),samples=[]
  const hidden=new Map(),matrices=new Map()
  const squash=new T.Matrix4().makeScale(0,0,0),local=new T.Ray()
  const rotation=new T.Quaternion(),hit=new T.Vector3()
  function unit(id,size,info){
    const half=new T.Vector3().fromArray(size).multiplyScalar(.5)
    // The thin mirrors and handlebar edges otherwise disappear between pixels
    // at a 50-metre eye height. Keep the generous margin below one handspan.
    const box=new T.Box3(half.clone().negate(),half).expandByScalar(.14)
    units.set(id,{id,box,radius:box.max.length(),...info})
  }
  function eligible(e){
    if(!e.body?.size||!e.view||e.ride?.boat||e.ride?.watercraft)return false
    const text=[e.id,e.name,e.view.asset,e.view.badge?.category,...(e.tags||[])].join(' ')
    return !/boat|ship|vessel|yacht|marine|watercraft|naval|submarine|yukikaze|船|艇|舰|雪风/i.test(text)
  }
  for(const e of w.rides)if(eligible(e))unit(e.id,e.body.size,{e})
  // West-lake roadside cars and mopeds are standalone LOD groups rather than
  // rides. Compute each vehicle's box once in its own chassis coordinates.
  const roadside=view.scene.children.find(node=>node.name==='华山 · 湖边路侧停车')
  for(const [i,lod] of (roadside?.children??[]).entries()){
    const parked=lod.levels?.[0]?.object
    if(!parked)continue
    const chassis=parked.children.some(child=>child.name==='路面 · 停车阴影')?parked.children[0]:parked
    chassis.updateWorldMatrix(true,true)
    const inverse=chassis.matrixWorld.clone().invert(),box=new T.Box3()
    chassis.traverseVisible(node=>{
      if(!node.isMesh)return
      const g=node.geometry
      if(!g.boundingBox)g.computeBoundingBox()
      box.union(g.boundingBox.clone().applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,node.matrixWorld)))
    })
    if(box.isEmpty())continue
    const center=box.getCenter(new T.Vector3()).applyMatrix4(chassis.matrixWorld)
    unit('target.lake.'+i,box.getSize(new T.Vector3()).toArray(),{center,mesh:lod,orientation:chassis.getWorldQuaternion(new T.Quaternion())})
  }
  // Unoccupied workshop copies on the north apron, outside the running
  // lanes. The original traffic roster is untouched and remains rideable.
  function park(asset,x,z,yaw,model=null){
    const e=w.rides.find(v=>v.view?.asset===asset)
    const mesh=model?new T.Group():e&&view.previewVehicle(e.id)
    if(!mesh)return
    if(model){
      const bounds=new T.Box3().setFromObject(model,true)
      model.position.y-=bounds.min.y
      mesh.add(model)
    }
    const size=model?[7.85,2.64,3.68]:e.body.size
    mesh.name='target.'+asset
    const h=(x,z)=>w.physics.stream.data.height(x,z)
    mesh.position.set(x,h(x,z)+.025,z)
    const a=Math.cos(yaw),b=Math.sin(yaw)
    mesh.rotation.set(Math.atan((h(x-b,z-a)-h(x+b,z+a))*.5),yaw,Math.atan((h(x+a,z-b)-h(x-a,z+b))*.5),'YXZ')
    mesh.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
    const shade=new T.Mesh(new T.PlaneGeometry(size[0]*1.45,size[2]*1.41),
      new T.ShaderMaterial({
        transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetUnits:-1,
        vertexShader:'varying vec2 uv0;void main(){uv0=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 uv0;void main(){vec2 d=abs(2.*uv0-1.);gl_FragColor=vec4(.015,.021,.027,.51*(1.-smoothstep(.21,1.,dot(d*d,d*d))));}'
      }))
    shade.position.y=.018;shade.rotation.x=-Math.PI/2
    mesh.add(shade)
    view.scene.add(mesh)
    const center=mesh.position.clone()
    center.y+=size[1]*.5
    const sample={id:mesh.name,center,mesh,yaw}
    samples.push(sample)
    unit(mesh.name,size,sample)
    if(model){
      const u=units.get(mesh.name)
      mesh.updateMatrixWorld(true)
      u.solid=model;u.radius=8
    }
  }
  park('sedan',-289.2,-718,Math.PI*.48)
  park('blue',-281,-718,Math.PI*.38)
  if(tank)park('m1',-302,-718,-.095,tank)
  const cast=new T.Raycaster()
  function ray(from,dir,range){
    let best=null
    for(const u of units.values()){
      if(removed.has(u.id))continue
      if(u.e){
        if(w.physics.stored.has(u.id))continue
        local.origin.fromArray(w.position(u.id))
      }else local.origin.copy(u.center)
      local.origin.sub(from)
      const along=local.origin.dot(dir)
      if(along< -u.radius||along>range+u.radius||local.origin.lengthSq()-along*along>u.radius*u.radius)continue
      if(u.solid){
        // Aiming between the hull and the end of the gun should miss.
        cast.set(from,dir);cast.far=range
        const exact=cast.intersectObject(u.solid,true)[0]
        if(exact){range=exact.distance;best={id:u.id,distance:range}}
        continue
      }
      if(u.e)rotation.fromArray(w.physics.q(u.id)).invert()
      else rotation.copy(u.orientation??u.mesh.quaternion).invert()
      local.origin.negate().applyQuaternion(rotation)
      local.direction.copy(dir).applyQuaternion(rotation)
      if(!local.intersectBox(u.box,hit))continue
      const distance=hit.distanceTo(local.origin)
      if(distance<=range){range=distance;best={id:u.id,distance}}
    }
    return best
  }
  function hide(id,obj){
    if(!obj||!obj.visible)return
    hidden.set(obj,id)
    obj.visible=false
  }
  function batch(rows){
    if(!rows)return
    for(const row of rows.values()){
      for(let i=0;i<row.count;i++){
        const id=row.ids[i]
        if(!removed.has(id))continue
        for(const {instance} of row.parts){
          // Pooled rows may be rewritten on a stream transition. Save the
          // latest matrix only while this index is still owned by this unit.
          if(!matrices.has(instance))matrices.set(instance,new Map())
          const saved=matrices.get(instance)
          const m=instance.instanceMatrix.array,k=i*16
          if(m[k]===0&&m[k+1]===0&&m[k+2]===0)continue
          saved.set(i,{id,matrix:new T.Matrix4().fromArray(m,k)})
          instance.setMatrixAt(i,squash)
          instance.instanceMatrix.needsUpdate=true
        }
      }
    }
  }
  function update(){
    if(!removed.size)return
    for(const id of removed){
      const binding=view.bindings.get(id)
      hide(id,units.get(id).mesh||binding?.mesh)
      hide(id,binding?.shadow)
      if(view.shared?.all.has(id))view.landscape.setStockHidden(id,true)
    }
    batch(view.shared?.batch?.rows)
    batch(view.shared?.resting?.batch?.rows)
  }
  function destroy(id){
    if(!units.has(id)||removed.has(id))return false
    removed.add(id)
    update()
    return true
  }
  function reset(){
    for(const id of removed){
      if(view.shared?.all.has(id)&&!view.shared.hidden.has(id))view.landscape.setStockHidden(id,false)
    }
    for(const [obj,id] of hidden){
      const binding=view.bindings.get(id)
      if(obj===units.get(id).mesh||obj===binding?.mesh||obj===binding?.shadow)obj.visible=true
    }
    for(const [instance,saved] of matrices){
      for(const [i,{id,matrix}] of saved)if(instance.userData.vehicles[i]===id){
        instance.setMatrixAt(i,matrix)
        instance.instanceMatrix.needsUpdate=true
      }
    }
    removed.clear();hidden.clear();matrices.clear()
  }
  return {ray,destroy,reset,update,removed,samples,get count(){return removed.size}}
}
