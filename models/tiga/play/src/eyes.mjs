// Eye mount follows the imported eye meshes, including head tilt, stride and jump.
// Hide face polygons only in the colour pass. Keep their full ground shadow.
export function firstPerson(T,rig){
 const head=rig.bones.head,block={value:0}
 const optics=rig.model.getObjectByName('TigaEyes')
 const local=new T.Box3().setFromObject(optics,true).getCenter(new T.Vector3())
 head.worldToLocal(local)
 const point=new T.Vector3()
 const lenses=[]
 head.traverse(n=>{if(n.isMesh)lenses.push(n)})
 for(const m of new Set(rig.meshes.map(o=>o.material))){
   const init=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey()
   m.customProgramCacheKey=()=>key+'_eyeCut2'
   m.onBeforeCompile=(shader,renderer)=>{
     init(shader,renderer)
     shader.uniforms.firstPerson=block
     shader.vertexShader='varying float originalY;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
       #include <begin_vertex>
       originalY=position.y;
     `)
     shader.fragmentShader='uniform float firstPerson; varying float originalY;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
       #include <clipping_planes_fragment>
       if(firstPerson>.5 && originalY>1.476) discard;
     `)
   }
 }
 function active(on){
   block.value=on?1:0
   for(const m of lenses)m.visible=!on
   if(on)return active.position(point).toArray()
 }
 // Sample the same eye point on every physics tick, even between two
 // renders. Entry and exit also animate scale between physics ticks.
 active.position=out=>head.localToWorld(out.copy(local))
 return active
}
