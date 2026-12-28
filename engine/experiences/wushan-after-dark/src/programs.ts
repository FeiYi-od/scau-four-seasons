// Keep references only. Attaching meshes to another group would detach
// their bones from the people they belong to. Morph counts and the light
// set are final only once the first camera has run.
export function preparePrograms(view,actors){
 if(view.software||view.fast||!view.renderer.extensions.has('KHR_parallel_shader_compile'))return
 const parts=[]
 for(const actor of actors){
   // The root may be offstage. Its equipped pieces still use the same
   // materials in dialogue, during combat and once the driver sits down.
   for(const child of actor.root.children)child.traverseVisible(part=>{
     if(part.isMesh&&!Array.isArray(part.material))parts.push(part)
   })
 }
 view.scene.userData.nightFirstDraw=parts
}
