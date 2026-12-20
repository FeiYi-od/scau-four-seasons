// SPDX-License-Identifier: MIT
import * as T from 'three'
import type {RoadFinish,RoadSurface} from '../adapters/road'

const colors:Record<RoadFinish,number>={
  road:0x52606a,walk:0xbcb7a6,curb:0xd1cdbc,skirt:0x958d7e,
  center:0xedbf5c,edge:0xeee9d9,zebra:0xf0ebda,
}

function grit(){
  const bytes=new Uint8Array(128*128*4)
  let seed=4321
  for(let i=0;i<bytes.length;i++){
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    bytes[i]=seed>>>24
  }
  const map=new T.DataTexture(bytes,128,128,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// Share the source quadrilaterals with the compiler, including mitres, grade
// changes and dropped kerbs. The paint pass changes only the depth bias.
function batch(faces:RoadSurface[],paint:boolean,noise:T.Texture){
  const positions:number[]=[],colorsRGB:number[]=[],grain:number[]=[],triangles:number[]=[]
  const tint=new T.Color()
  for(const {kind,points} of faces){
    const n=positions.length/3
    tint.set(colors[kind])
    for(const [i,p] of points.entries()){
      positions.push(...p)
      const shade=kind==='skirt'&&i>=2?.56:1
      colorsRGB.push(tint.r*shade,tint.g*shade,tint.b*shade)
      grain.push(kind==='road'?1:kind==='walk'?2:kind==='skirt'?3:0)
    }
    // One end of a dropped curb face is a single vertex. Never send a
    // collapsed triangle through normal calculation or the shadow pass.
    const distinct=(a:number,b:number)=>points[a].some((v,i)=>Math.abs(v-points[b][i])>1e-7)
    if(distinct(1,2))triangles.push(n,n+1,n+2)
    if(distinct(0,3))triangles.push(n,n+2,n+3)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colorsRGB,3))
  g.setAttribute('finish',new T.Float32BufferAttribute(grain,1))
  g.setIndex(triangles)
  g.computeVertexNormals()
  const mat=new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,roughness:.93,metalness:0,
    polygonOffset:paint,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    depthWrite:!paint,
  })
  mat.onBeforeCompile=shader=>{
    shader.uniforms.grit={value:noise}
    shader.vertexShader='attribute float finish; varying vec4 roadPoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\n roadPoint=vec4(position,finish);')
    shader.fragmentShader='varying vec4 roadPoint; uniform sampler2D grit;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 xy=roadPoint.xz;
        if(roadPoint.w>2.5)xy=vec2(roadPoint.x+roadPoint.z,roadPoint.y);
        vec4 fleck=texture2D(grit,xy*.44)-.5;
        vec4 cloud=texture2D(grit,xy*.0021)-.5;
        vec4 dust=texture2D(grit,xy*.052)-.5;
        float tone=1.+.18*fleck.r+.062*dust.b+.08*cloud.a;
        if(roadPoint.w>.5&&roadPoint.w<1.5){
          tone+=.145*fleck.b+.094*dust.r+.078*cloud.r;
        } else if(roadPoint.w>1.5){
          vec2 uv=xy/(roadPoint.w<2.5?vec2(.6,.6):vec2(2.,.85));
          vec2 edges=.5-abs(fract(uv)-.5);
          float aa=clamp(length(fwidth(uv))*.4,.003,.4);
          float cut=1.-smoothstep(.001,.006+aa,min(edges.x,edges.y));
          tone-=.47*cut*min(1.,.019/aa);
        }
        diffuseColor.rgb*=tone;
      `)
  }
  const mesh=new T.Mesh(g,mat)
  mesh.name=paint?'Road markings':'Road, curb and sidewalks'
  mesh.castShadow=!paint
  mesh.receiveShadow=true
  mesh.renderOrder=paint?1:0
  return mesh
}

/** Two opaque batches, one small generated texture, no per-frame work. */
export function createRoad(scene:T.Scene,surfaces:RoadSurface[]){
  const root=new T.Group()
  root.name='Road'
  const texture=grit()
  const surface:RoadSurface[]=[],paint:RoadSurface[]=[]
  for(const q of surfaces)(['center','edge','zebra'].includes(q.kind)?paint:surface).push(q)
  const meshes=[batch(surface,false,texture)]
  if(paint.length)meshes.push(batch(paint,true,texture))
  root.add(...meshes)
  scene.add(root)
  return {root,dispose(){
    root.removeFromParent()
    for(const {geometry,material} of meshes){
      geometry.dispose()
      material.dispose()
    }
    texture.dispose()
  }}
}
