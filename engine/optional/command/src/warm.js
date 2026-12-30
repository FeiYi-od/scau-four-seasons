import * as T from 'three';
import {makeUnit} from './units.js';
// Standalone game only. The host keeps its original avatar and interactive
// equipment in the scene even in witness mode. Leave their update and
// ownership alone; skip them during this game's draw calls and warmup.
export function exerciseView(view){
 const {scene,player,shade,bindings}=view;
 const omit=new Set([player.root,shade]);
 for(const {mesh,shadow} of bindings.values()){
  if(mesh?.parent===scene)omit.add(mesh);
  if(shadow)omit.add(shadow)
 }
 const watch=o=>{if(o.name.startsWith('participant:'))omit.add(o)};
 scene.children.forEach(watch);
 scene.addEventListener('childadded',e=>watch(e.child));
 scene.addEventListener('childremoved',e=>omit.delete(e.child));
 // SiteBudget stages new buildings before the engine swaps out the old
 // facade. Finish linking there while the previous representation is intact.
 const {renderer,camera,finish}=view,sites=view.landscape?.sites;
 if(sites?.prepare&&!view.software&&renderer.getContext().getExtension('KHR_parallel_shader_compile')){
  const prepare=sites.prepare;
  sites.prepare=async function(root,work,signal){
   const result=await prepare.call(this,root,work,signal);
   signal.throwIfAborted();
   const target=renderer.getRenderTarget();
   let linked;
   try{
    if(finish)renderer.setRenderTarget(finish.target);
    linked=renderer.compileAsync(root,camera,scene);
   }finally{renderer.setRenderTarget(target)}
   // Release the frame buffer before awaiting the driver.
   await linked;
   signal.throwIfAborted();
   return result
  }
 }
 const render=view.renderScene,hidden=[];
 view.renderScene=function(...args){
  const first=hidden.length;
  try{
   for(const o of omit)if(o?.visible){o.visible=false;hidden.push(o)}
   return render.apply(this,args)
  }finally{while(hidden.length>first)hidden.pop().visible=true}
 };
 return omit
}
// Prepare the actual command camera, its visible meshes and the native HDR
// finish. Keep all WebGL state, scene ownership and shader checks intact.
export async function warm(view,draw,status,mark,omit=new Set(),airMaterial){
 const {renderer,scene,camera,finish}=view;
 const extension=renderer.getContext().getExtension('KHR_parallel_shader_compile');
 if(!extension||!view.renderScene||view.software){draw();return}
 const own=Object.hasOwn(view,'renderScene'),renderScene=view.renderScene;
 let drawn=false;
 // Let the normal scene update its culling, sun and terrain once. Defer just
 // this first GPU submission until the visible shader variants are linked.
 view.renderScene=()=>{drawn=true};
 try{draw()}finally{
  if(own)view.renderScene=renderScene;else delete view.renderScene
 }
 if(!drawn)return;
 const prev=renderer.getRenderTarget(),jobs=[];
 try{
  scene.updateMatrixWorld(true);camera.updateMatrixWorld(true);
  const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  const objects=[];
  const collect=obj=>{
   if(!(obj.isMesh||obj.isLine||obj.isPoints||obj.isSprite)||!obj.layers.test(camera.layers))return;
   if(obj.frustumCulled&&!(obj.isSprite?frustum.intersectsSprite(obj):frustum.intersectsObject(obj)))return;
   if(obj.material?.visible===false)return;
   objects.push(obj)
  };
  const prepared=new Set();
  // Aircraft downloads may still be pending. Compile the shared variant
  // using the same material without loading or submitting any geometry.
  if(airMaterial){
   const attributes=new T.BufferGeometry();
   for(const name of ['position','normal','color'])attributes.setAttribute(name,new T.Float32BufferAttribute([],3));
   const sample=new T.Mesh(attributes,airMaterial);
   sample.castShadow=sample.receiveShadow=true;
   objects.push(sample);prepared.add(airMaterial)
  }
  // A building can enter the wide view for the first time far from spawn.
  // Link one copy of each resident material, including named campus sites
  // outside the initial frustum. First zoom must not compile a whole building.
  for(const root of scene.children){
   if(omit.has(root))continue;
   if((root.isGroup&&(!root.name&&root.visible||/^五山[_\s]*·/.test(root.name)))||/^(campus\.crossing\.|Wushan \/ (campus relief|extent|skyline)|Z-20$|UH-1H$|F-16C$)/.test(root.name)){
    root.traverse(o=>{
     if(!o.isMesh||!o.material||prepared.has(o.material))return;
     prepared.add(o.material);objects.push(o)
    })
   }else root.traverseVisible(collect)
  }
  // Include one friendly brigade's hidden high-detail meshes. Switching to
  // the follow camera can then reuse the armour, track and infantry programs.
  for(const group of scene.children)if(/^(Field \/ (?:[01] \/ [0-3]$|dust|firing|wreck|infantry)|WS · (?:rebar|rubble|precut|fallen trunks)|黄河路 · 路缘草簇)/.test(group.name)){
   group.traverse(o=>{if(o.isMesh&&o.material&&!objects.includes(o))objects.push(o)})
  }
  // The first wave in breakthrough is infantry. A tank kept off-scene
  // warms both mesh and instanced-track shaders, including the HDR conversion.
  const example=makeUnit(1,0,1);
  example.root.traverse(o=>{if(o.isMesh)objects.push(o)});
  // A read-only traversal avoids attaching the meshes to a second scene.
  const batch=new T.Group();
  batch.traverse=cb=>objects.forEach(cb);
  if(finish)renderer.setRenderTarget(finish.target);
  jobs.push(renderer.compileAsync(batch,camera,scene));
  if(finish){
    for(const key of ['occlusion','threshold','spread','finish']){
     if(!finish[key])continue;
     if(key==='finish')renderer.setRenderTarget(null);
     jobs.push(renderer.compileAsync(finish[key],finish.camera))
    }
  }
 }finally{renderer.setRenderTarget(prev)}
 mark('compiled');
 let finished=0;
 let timer,cancelled=false;
 try{
  await Promise.race([
   Promise.all(jobs.map(async op=>{await op;if(!cancelled)status(90+Math.round(++finished*7/jobs.length),'准备光影与材质')})),
   new Promise(resolve=>timer=setTimeout(resolve,18000))
  ]);
 }finally{clearTimeout(timer);cancelled=true}
 mark('linked');
 draw();
}

// A flyover can leave a district before its staged meshes have been
// uploaded. In command mode defer compiling regional shaders to first
// visibility. Keep the host upload budget, geometry and distances intact.
export function guardSiteLinks(view){
 const sites=view.landscape?.sites;
 if(!sites?.prime||view.software)return;
 const prime=sites.prime;
 sites.prime=undefined;
 return ()=>{if(sites.prime===undefined)sites.prime=prime}
}
