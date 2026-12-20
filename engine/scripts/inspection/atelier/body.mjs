// SPDX-License-Identifier: MIT
// Optional browser-side pass. Use only the dressed CC0 campus body, cut at
// the same collar as the game. No head triangles or source atlas are exported.
import {
  BufferGeometry,Vector3,Matrix3,Matrix4,ShaderMaterial,Points,Camera,
  WebGLRenderer,WebGLRenderTarget,FloatType,NearestFilter
} from 'three'

const programs=(material,vertexShader,fragmentShader)=>{
  const hooks={uniforms:{map:{value:material.map}},vertexShader,fragmentShader}
  material.onBeforeCompile(hooks)
  return hooks
}

// Capture the actual jacket and cuff displacement in the game's neutral pose.
// One point per vertex in an RGBA32F target avoids reconstructing the cut in JS.
function tailoring(geometry,material){
  const size=Math.ceil(Math.sqrt(geometry.attributes.position.count))
  const program=programs(material,`
    varying vec3 shape;
    uniform bool sampleNormals;
    void main(){
      #include <beginnormal_vertex>
      #include <begin_vertex>
      shape=sampleNormals?objectNormal:transformed;
      int i=gl_VertexID;
      vec2 cell=vec2(i%${size},i/${size});
      gl_PointSize=1.;
      gl_Position=vec4((cell+.5)*${2/size}-1.,0.,1.);
    }`,`varying vec3 shape;void main(){gl_FragColor=vec4(shape,1.);}`)
  const renderer=new WebGLRenderer()
  const target=new WebGLRenderTarget(size,size,{type:FloatType,depthBuffer:false,
    minFilter:NearestFilter,magFilter:NearestFilter})
  const sample=new BufferGeometry().setAttribute('position',geometry.attributes.position)
    .setAttribute('sleeve',geometry.attributes.sleeve)
    .setAttribute('normal',geometry.attributes.normal)
  program.uniforms.sampleNormals={value:false}
  const shader=new ShaderMaterial(program)
  try{
    renderer.debug.onShaderError=(gl,prog,vs,fs)=>{
      throw Error(gl.getProgramInfoLog(prog)+' '+gl.getShaderInfoLog(vs)+' '+gl.getShaderInfoLog(fs))
    }
    const points=new Points(sample,shader)
    points.frustumCulled=false
    if(!renderer.extensions.has('EXT_color_buffer_float'))throw Error('全身导出需要 WebGL2 浮点颜色缓冲')
    renderer.setRenderTarget(target)
    renderer.render(points,new Camera())
    const values=new Float32Array(size*size*4)
    renderer.readRenderTargetPixels(target,0,0,size,size,values)
    for(let i=0;i<geometry.attributes.position.count;i++){
      const d=new Vector3().fromArray(values,i*4)
        .distanceTo(new Vector3().fromBufferAttribute(geometry.attributes.position,i))
      if(values[4*i+3]!==1||!Number.isFinite(d)||d>.15)throw Error('衣装版型烘焙失败')
    }
    shader.uniforms.sampleNormals.value=true
    renderer.render(points,new Camera())
    const normals=new Float32Array(values.length)
    renderer.readRenderTargetPixels(target,0,0,size,size,normals)
    return {cut:values,normals}
  }finally{
    sample.dispose();shader.dispose();target.dispose();renderer.dispose();renderer.forceContextLoss()
  }
}

// Preserve original atlas UVs for readings but rasterize into an independent
// atlas. Otherwise the original face and unused part labels would leak through.
function fabric(material,collar){
  const varying=collar?'varying vec3 rib;':'varying vec2 sampleUV;'
  return programs(material,`attribute vec2 island;
    ${collar?'attribute vec3 color;':''}
    ${varying}
    void main(){
      #include <begin_vertex>
      #include <skinning_vertex>
      ${collar?'rib=color;':'sampleUV=uv;'}
      gl_Position=vec4(island*2.-1.,0.,1.);
    }`,`
    ${varying}
    uniform sampler2D map;
    void main(){
      vec4 diffuseColor=${collar?'vec4(rib,1.)':'texture2D(map,sampleUV)'};
      #include <color_fragment>
      gl_FragColor=linearToOutputTexel(vec4(diffuseColor.rgb,1.));
    }`)
}

export function costume({makeHuman,attachNeck,neckline,complexion,headOffset,proportion,torso,bakeTorso,frameRig,coveredByHair}){
  return async function dress(parts,cage,p,raw,selected){
    const style=selected??(p.attire!=='authored'?p.attire:p.bodyFrame>.5?'relay':'sprig')
    const human=makeHuman(raw)
    await human.ready
    // Neutral skeleton, not the uninitialised channels of a freshly loaded
    // avatar. A sleeve can be first tried on after fitting the frame.
    const body=human.rig.hip.parent
    body.skeleton.pose()
    human.rig.helmet.visible=human.rig.phone.visible=false
    const frame=frameRig(body)
    frame.fit(p.bodyFrame,0,p)
    human.setOutfit(style)
    frame.pose()
    human.root.updateMatrixWorld(true)
    human.setComplexion(complexion(p))
    const fit=torso(body.geometry),g=fit.geometry,{count,indices:rim}=neckline(g)
    fit.fit(body,p)
    const {cut,normals}=tailoring(g,body.material)
    // The game applies the shoulder offsets after jacket displacement and
    // before skinning. Freeze that fitted shape into the exported bind pose.
    bakeTorso(g,p,cut)
    const bones=body.skeleton.bones.map(b=>b.name)
    const bind=body.skeleton.boneInverses.map(m=>m.clone().invert())
    const at=name=>bind[bones.indexOf(name)]
    const {bodyY:h,ratio,vertical,lift}=proportion(p)
    // The campus actor faces -Z. Rotate the entire assembled bind pose to
    // face +Z, matching the stand-alone head and Blender's front view.
    const world=new Matrix4().makeScale(-1000*p.build,1000*h,-1000*p.build)
    const hair=new Matrix4().makeScale(-.001*ratio,.001*vertical,-.001*ratio)
    const offset=new Vector3(...headOffset)
    offset.y+=lift
    offset.z+=.074*(ratio-1)
    hair.setPosition(offset).premultiply(at('head')).premultiply(world)
    const transforms=new Map([['Face',world],['Hair',hair],['Body',world]])
    const vectors=(position,matrix,ids,values)=>{
      const out=[],v=new Vector3()
      for(const i of ids){
        if(values)v.fromArray(values,i*4)
        else v.fromBufferAttribute(position,i)
        v.applyMatrix4(matrix).toArray(out,out.length)
      }
      return out
    }
    const all=g=>Array.from({length:g.attributes.position.count},(_,i)=>i)
    const weight=(g,ids)=>({
      joint:ids.flatMap(i=>Array.from(g.attributes.skinIndex.array.subarray(i*4,i*4+4))),
      weight:ids.flatMap(i=>Array.from(g.attributes.skinWeight.array.subarray(i*4,i*4+4)))
    })
    const face=parts.get('Face'),baseCount=face.index.count
    attachNeck(face,cage,g,ratio,vertical,lift)
    const hairGeo=parts.get('Hair')
    const entries=new Map()
    const Face={points:vectors(face.attributes.position,world,all(face)),...weight(face,all(face)),
      keys:face.morphAttributes.position.map(a=>vectors(a,world,all(face))),baseCount}
    entries.set('Face',Face)
    entries.set('Hair',{points:vectors(hairGeo.attributes.position,hair,all(hairGeo)),rigid:'head'})

    const indices=Array.from(g.index.array.subarray(0,count))
    const ids=[...new Set(indices)],toLocal=new Map(ids.map((k,i)=>[k,i]))
    const uv=g.attributes.uv
    const Body={points:vectors(null,world,ids,cut),...weight(g,ids),
      triangles:indices.map(i=>toLocal.get(i)),uv:ids.map(i=>[uv.getX(i),uv.getY(i)])}
    // Resolve UV-split vertices on the shoulder ring by bind coordinates.
    const positions=new Map()
    const point=i=>[0,1,2].map(d=>Math.round(g.attributes.position.getComponent(i,d)*1e5)).join(',')
    for(const i of ids)positions.set(point(i),toLocal.get(i))
    const seam=rim.map((r,j)=>{
      const i=positions.get(point(r)),k=cage.tag.length+j
      if(i===undefined)throw Error('领口没有对应的身体顶点')
      for(let d=0;d<3;d++)Face.points[3*k+d]=Body.points[3*i+d]
      for(let d=0;d<4;d++){
        Face.joint[4*k+d]=Body.joint[4*i+d]
        Face.weight[4*k+d]=Body.weight[4*i+d]
      }
      return [k,i]
    })
    const shell=g.clone().setIndex(indices)
    shell.morphAttributes={} // Colour sampling stays in the source atlas.
    shell.setDrawRange(0,count)
    entries.set('Body',Body)
    parts.set('Body',shell)
    // Keep the same visible slots as the dressing room. Colour is sampled
    // from each actual garment material, including the woven detail shader.
    // Shoes and some collars are painted on the Body surface itself.
    const surface=({material:{roughness,metalness}})=>({roughness,metalness})
    const surfaces={Body:surface(body)},shaders={Body:fabric(body.material,false)}
    const slots={}
    human.root.traverseVisible(piece=>{
      if(!piece.isMesh||piece===body||coveredByHair(piece.name))return
      if(piece.parent!==human.root&&!piece.parent?.isBone)return
      const g=piece.geometry,source=piece.name
      const name=source.endsWith('-collar')?'Collar':source
      if(!/^[a-zA-Z][a-zA-Z0-9-]{0,47}$/.test(name)||parts.has(name)||!g.index||!g.attributes.color)
        throw Error('无法导出衣装部件 '+source)
      const matrix=world.clone().multiply(piece.matrixWorld)
      const ids=all(g),points=vectors(g.attributes.position,matrix,ids)
      if(piece.isSkinnedMesh){
        if(piece.skeleton!==body.skeleton||!piece.bindMatrix.equals(new Matrix4()))
          throw Error('独立骨架不支持直接合并 '+source)
        entries.set(name,{points,...weight(g,ids),slot:source})
      }else{
        const rigid=piece.parent.name
        if(!bones.includes(rigid))throw Error('无挂接点 '+source)
        entries.set(name,{points,rigid,slot:source})
      }
      slots[source]=name
      parts.set(name,g)
      transforms.set(name,matrix)
      surfaces[name]=surface(piece)
      shaders[name]=fabric(piece.material,true)
    })

    // Preserve the original seam normals including the bottom loop of the head.
    for(const [name,matrix] of transforms){
      const geometry=parts.get(name),v=new Vector3(),out=[],normal=new Matrix3().getNormalMatrix(matrix)
      const terms=name==='Body'?g.morphAttributes.normal:[]
      const delta=new Vector3()
      for(const i of name==='Body'?ids:all(geometry)){
        if(name==='Body')v.fromArray(normals,4*i)
        else v.fromBufferAttribute(geometry.attributes.normal,i)
        for(let j=0;j<terms.length;j++)v.addScaledVector(delta.fromBufferAttribute(terms[j],i),body.morphTargetInfluences[j])
        v.applyNormalMatrix(normal).toArray(out,out.length)
      }
      entries.get(name).normals=out
    }
    fit.dispose()
    const landmarks=bind.map(m=>new Vector3().setFromMatrixPosition(m).applyMatrix4(world).toArray())
    return {entries,rig:{bones,landmarks,seam,style,slots},surfaces,shaders}
  }
}
