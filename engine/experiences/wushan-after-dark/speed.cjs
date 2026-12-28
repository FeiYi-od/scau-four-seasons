// Local build adapters, upstream sources are read only.
const fs=require('fs'),p=require('path')
module.exports=function(ctx,engine,root){
 ctx.onResolve({filter:/^night-surface$/},()=>({path:p.join(root,'src/surfaceIndex.ts')}))
 ctx.onLoad({filter:/[/\\]src[/\\]content[/\\]surface\.ts$/},r=>{
   let s=fs.readFileSync(r.path,'utf8')
   const a='if(!v){v=this.triangles(row);cache.set(row,v)}\n    for(let k=0;k<v.length;k+=9){'
   s=s.replace(/\r\n/g,'\n')
   if(!s.includes(a))throw Error('unexpected surface archive layout')
   return {loader:'ts',contents:"import {nightFaces} from 'night-surface'\n"+s.replace(a,
    'if(!v){v=this.triangles(row);cache.set(row,v)}\n    const keys=nightFaces(v,x,z);const size=keys?keys.length:v.length/9;for(let cursor=0;cursor<size;cursor++){const k=keys?keys[cursor]:cursor*9;')}
 })
 // The campus vertex program computes surface normals from the pixel
 // derivatives. It never reads HAS_NORMAL. The optional, unused buffer
 // should not cause an otherwise identical program to be linked twice.
 ctx.onLoad({filter:/[/\\]three[/\\]build[/\\]three\.module\.js$/},r=>{
   const s=pageRuns(depthSlots(reuseLighting(fs.readFileSync(r.path,'utf8')))),key='vertexNormals: !! geometry.attributes.normal,'
   if(!s.includes(key))throw Error('unexpected WebGLPrograms layout')
   const shadow='shadowMap.render( shadowsArray, scene, camera );'
   const at=s.indexOf(shadow)
   if(at<0)throw Error('unexpected scene layout')
   // Issue all links for the real first view before the first use queries
   // uniform locations. The normal renderer still owns all program variants.
   const ready=`
   const cast=scene.userData.nightFirstDraw
   if(cast){
     delete scene.userData.nightFirstDraw
     currentRenderState.setupLights()
     const sent=new Set()
     const submit=(object,material)=>{
       const count=object.geometry.morphAttributes.position?.length||0
       if(!material || material.isNodeMaterial || (!count && sent.has(material)))return
       sent.add(material)
       prepareMaterial(material,scene,camera,object)
     }
     for(const {object,material} of currentRenderList.opaque)submit(object,material)
     for(const skin of cast)submit(skin,skin.material)
     for(const {object,material} of currentRenderList.transparent)submit(object,material)
     _gl.flush()
   }
   `
   return {loader:'js',contents:s.replace(shadow,ready+shadow).replace(key,'vertexNormals: !! geometry.attributes.normal && ! material.userData.nightSurface,')}
 })
 ctx.onResolve({filter:/^night-paint$/},()=>({path:p.join(root,'src/nightSurface.ts')}))
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]campus\.ts$/},r=>{
   const s=fs.readFileSync(r.path,'utf8')
   if(!s.includes('fragmentShader:fragment,side:'))throw Error('no campus surface')
   const tagged=s.replace('mesh.userData.chunk=chunks.length','if(material===0&&paint===this.paints[0])mesh.userData.nightPage=paint.id;mesh.userData.chunk=chunks.length').replace('Object.assign(mat.defaultAttributeValues', 'mat.userData.nightSurface=true;Object.assign(mat.defaultAttributeValues')
   return {loader:'ts',contents:"import {nightSurface} from 'night-paint'\n"+tagged.replace('fragmentShader:fragment,side:',"fragmentShader:params.get('quality')==='fast'?nightSurface:fragment,side:")}
 })
 ctx.onLoad({filter:/[/\\]src[/\\]view[/\\]avatar[/\\]outfit\.ts$/},r=>{
   let s=fs.readFileSync(r.path,'utf8')
   const a=s.indexOf('if(collection==10){'),b=s.indexOf('$'+'{lowerCloth}',a)
   if(a<0||b<a)throw Error('unexpected uniform code')
   s=s.slice(0,a)+'$'+"{quick?nightFabric:"+String.fromCharCode(96)+s.slice(a,b)+String.fromCharCode(96)+'}\n'+s.slice(b)
   // The selector has a single value between wardrobe changes. Let the
   // compiler fold only impossible branches. A style change rekeys the
   // material even when the previous program is still in Three's cache.
   s=s.replace('material.customProgramCacheKey=',`
   const select=()=>{
     const choice=separates.uniforms.layersChosen.value
     const defs=material.defines
     if(defs.NIGHT_STYLE===collection.value&&defs.NIGHT_SPORT===uniform.value&&
       defs.NIGHT_PANTS===choice.x&&defs.NIGHT_SHOES===choice.y)return
     defs.NIGHT_STYLE=collection.value
     defs.NIGHT_SPORT=uniform.value
     defs.NIGHT_PANTS=choice.x
     defs.NIGHT_SHOES=choice.y
     material.needsUpdate=true
   }
   select()
   material.customProgramCacheKey=`)
   .replace('setSeparates:separates.set,','setSeparates:(v)=>{separates.set(v);select()},')
   .replace('uniform.value=Number(style===\'court\')',"uniform.value=Number(style==='court');select()")
   .replace("return {material,depth,fibreMap,strain,",`
    const surface=material.onBeforeCompile
    material.onBeforeCompile=(program,r)=>{
      surface.call(material,program,r)
      if(program.defines?.NIGHT_STYLE==null)return
      program.fragmentShader=program.fragmentShader
        .replace('uniform int collection;','const int collection=NIGHT_STYLE;')
        .replace('uniform float sport;','const float sport=float(NIGHT_SPORT);')
        .replace('uniform vec2 layersChosen;','const vec2 layersChosen=vec2(NIGHT_PANTS,NIGHT_SHOES);')
      program.vertexShader=program.vertexShader.replace('uniform int collection;','const int collection=NIGHT_STYLE;')
    }
    return {material,depth,fibreMap,strain,`)
   return {loader:'ts',contents:"import {nightFabric} from 'night-paint'\nconst quick=new URLSearchParams(location.search).get('quality')==='fast'\n"+s}
 })
}
// Lights in the mirror and the camera have different state objects.
// Rebind the actual uniforms on every switch. Only reuse the linked
// program if *all* lighting parameters and the normal geometry,
// clipping, material and colour-space checks match.
function reuseLighting(src){
 const cut=(begin,after)=>{
   const start=src.indexOf(begin),end=src.indexOf(after,start)
   if(start<0||end<0)throw Error('unexpected lights bindings')
   return src.slice(start,end).trimEnd()
 }
 const wiring=cut('uniforms.ambientLightColor.value = lights.state.ambient;', '// TODO (abelnation)')
 const entry='function getProgram( material, scene, object ) {'
 const branch='materialProperties.needsLights && ( materialProperties.lightsStateVersion !== lights.state.version )'
 const before='let needsProgramChange = false;'
 const save='materialProperties.lightsStateVersion = lightsStateVersion;'
 if(![entry,branch,before,save].every(s=>src.includes(s)))throw Error('unexpected lights pipeline')
 // setupLights computes a new layout only when a count changes. Preserve
 // every WebGLPrograms light count, including maps shared with a shadow.
 return src.replace(wiring,'nightBindLights( uniforms, lights );')
 .replace(entry,`
   function nightBindLights(uniforms,lights){${wiring}}
   function nightLayout(s){
     if(s.nightVersion!==s.version||s.nightSpotMaps!==s.numSpotLightShadowsWithMaps){
       s.nightVersion=s.version
       s.nightSpotMaps=s.numSpotLightShadowsWithMaps
       s.nightLayout=[s.sun.length,s.directional.length,s.point.length,s.spot.length,
         s.spotLightMap.length,s.rectArea.length,s.hemi.length,s.sunShadowMap.length,
         s.directionalShadowMap.length,s.pointShadowMap.length,s.spotShadowMap.length,
         s.numSpotLightShadowsWithMaps,s.numLightProbes].join('/')
     }
     return s.nightLayout
   }
   ${entry}`)
 .replace(save,save+`
   materialProperties.nightLayout=nightLayout(lights.state)
   materialProperties.nightShadows=parameters.shadowMapEnabled
   materialProperties.nightType=parameters.shadowMapType
 `)
 .replace(branch,'lightsChanged && (materialProperties.nightLayout!==nightLayout(lights.state) || materialProperties.nightShadows!==(_this.shadowMap.enabled && currentRenderState.state.shadowsArray.length>0) || materialProperties.nightType!==_this.shadowMap.type)')
 .replace(before,'const lightsChanged='+branch+';'+before)
 .replace('if ( needsProgramChange === true || needsProgramVariant === true ) {',`
   if(lightsChanged && !needsProgramChange && !needsProgramVariant){
     nightBindLights(materialProperties.uniforms,lights)
     materialProperties.lightsStateVersion=lights.state.version
   }
   if ( needsProgramChange === true || needsProgramVariant === true ) {`)
}
// Instanced scenery and rigid meshes alternate many times in the same
// shadow pass. Keep separate slots for their two depth programs. Preserve
// the native branch for custom depth, skinning, maps and point lights.
function depthSlots(src){
 const slot='_depthMaterial = new MeshDepthMaterial(),'
 const use='? _distanceMaterial : _depthMaterial;'
 if(!src.includes(slot)||!src.includes(use))throw Error('unexpected shadow material')
 return src.replace(slot,slot+' _nightInstances=new MeshDepthMaterial(),')
  .replace(use,'? _distanceMaterial : object.isInstancedMesh ? _nightInstances : _depthMaterial;')
}
// The opaque campus pages share one program and one unchanged set of
// samplers. Each page still submits its own matrices, vertex array, draw
// range and per-pass visibility. End the run on any other draw or camera.
function pageRuns(src){
 const declaration='this.renderBufferDirect = function ( camera, scene, geometry, material, object, group ) {'
 const bind='const program = setProgram( camera, scene, geometry, material, object );'
 const first=src.indexOf('// common matrices',src.indexOf('function setProgram( camera'))
 const last=src.indexOf('// UBOs',first)
 if(!src.includes(declaration)||!src.includes(bind)||first<0||last<0)throw Error('unexpected draw pipeline')
 const matrices=src.slice(first,last).trimEnd()
 return src.replace(declaration,`
   let tiles, tileProgram, tileVersion, tileTarget
   ${declaration}`)
 .replace(bind,`
   const page=object.userData.nightPage===material.id && material.isShaderMaterial &&
     !material.uniformsNeedUpdate && !_clippingEnabled && !material.wireframe &&
     !material.uniformsGroups.length && object.receiveShadow
   let program
   if(page && tiles===material && material.version===tileVersion &&
      _currentCamera===camera && _currentMaterialId===material.id && tileTarget===_currentRenderTarget){
     program=tileProgram
     const p_uniforms=program.getUniforms()
     ${matrices}
   }else{
     program=setProgram(camera,scene,geometry,material,object)
     tiles=page?material:undefined
     tileProgram=page?program:undefined
     tileTarget=page?_currentRenderTarget:undefined
     tileVersion=material.version
   }
 `)
}
