// SPDX-License-Identifier: GPL-3.0-only
import * as T from 'three';
import {tree,families,family} from 'wushan-trees';
import {twigs} from 'wushan-twigs';

// Keep the same triangular interpolation as SurfaceData.height. Sampling
// half-metre cells at build time avoids carrying the entire contact archive.
function sampler({x,z,step,cols,rows},mm) {
  return (worldX,worldZ)=>{
    const u=T.MathUtils.clamp((worldX-x)/step,0,cols-1);
    const v=T.MathUtils.clamp((worldZ-z)/step,0,rows-1);
    const i=Math.min(Math.floor(u),cols-2),j=Math.min(Math.floor(v),rows-2);
    const k=i+j*cols, a=mm[k],b=mm[k+1],c=mm[k+cols],d=mm[k+cols+1];
    return (a+(b-a)*(u-i)+(c-a)*(v-j)+Math.max(0,u-i+v-j-1)*(a-b-c+d))*.001;
  };
}

async function signMaterial(bytes) {
  const image=await createImageBitmap(new Blob([bytes],{type:'image/webp'}));
  const map=new T.Texture(image);
  map.colorSpace=T.SRGBColorSpace;
  map.flipY=false;map.anisotropy=4;map.needsUpdate=true;
  return new T.MeshLambertMaterial({map,flatShading:true,side:T.DoubleSide,
    alphaTest:.35,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
}

// Original WSP ink is sRGB plus a class code (the fourth byte is not alpha).
// Preserve the engine's survey/soil/asphalt/marking depth order and add fine
// road grain in world space so it tracks the pavement as the camera moves.
function campusPaint() {
  const paint=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
  paint.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float surfaceKind; varying vec3 roadPoint;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',`
        #include <project_vertex>
        float k=surfaceKind;
        float rank=k==9.?8.:(k==4.||k==7.)?6.:k==5.?3.:0.;
        gl_Position.z+=gl_Position.w*rank*1.1920928955e-7;
        roadPoint=vec3(position.xz,k);
      `);
    shader.fragmentShader='varying vec3 roadPoint;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',`
        #include <color_fragment>
        if (abs(roadPoint.z-5.)<.25) {
          vec2 uv=roadPoint.xy;
          vec2 cell=floor(uv*54.);
          vec3 p=fract(vec3(cell.xyx)*.1031);
          p+=dot(p,p.yzx+33.33);
          float grain=fract((p.x+p.y)*p.z)-.5;
          float proximity=1.-smoothstep(.008,.045,length(fwidth(uv)));
          diffuseColor.rgb*=.93+.19*grain*proximity;
        }
      `);
  };
  return paint;
}

// Batch fragments by tile and material, preserving frustum culling. Float32
// positions are expanded only for this small area, in native engine metres.
function attachPage(stage,page,materials,view) {
  const tint=new T.Color();
  for(const [material,paint] of materials.entries()) {
    const parts=page.parts.filter(p=>p[4]===material);
    if(!parts.length)continue;
    const count=parts.reduce((n,p)=>n+p[5][1]/6,0);
    const xyz=new Float32Array(count*3),label=material>=2;
    const color=label?new Uint16Array(count*2):new Uint8Array(count*3);
    const kinds=material===0?new Uint8Array(count):null;
    let cursor=0;
    for(const [x,y,z,step,,coords,pigment] of parts) {
      const p=view(coords,Int16Array);
      const ink=view(pigment,label?Uint16Array:Uint8Array);
      if(label)color.set(ink,cursor*2);
      for(let a=0;a<p.length;a+=3,cursor++) {
        xyz[3*cursor]=x+p[a]*step;
        xyz[3*cursor+1]=y+p[a+1]*step;
        xyz[3*cursor+2]=z+p[a+2]*step;
        if(label)continue;
        const k=4*Math.floor(a/9),kind=ink[k+3];
        if(kinds)kinds[cursor]=kind;
        if(a%9===0) {
          if(ink[k+2]===0&&(kind===4||kind===7||(kind>=100&&kind<=103)))
            tint.setHex(kind===4?0x99b761:kind===7?0x637f42:0xaeaa99);
          else tint.setRGB(ink[k]/255,ink[k+1]/255,ink[k+2]/255,T.SRGBColorSpace);
        }
        color[3*cursor]=Math.round(tint.r*255);
        color[3*cursor+1]=Math.round(tint.g*255);
        color[3*cursor+2]=Math.round(tint.b*255);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
    geometry.setAttribute(label?'uv':'color',new T.BufferAttribute(color,label?2:3,true));
    if(kinds)geometry.setAttribute('surfaceKind',new T.BufferAttribute(kinds,1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh=new T.Mesh(geometry,paint);
    mesh.name=page.name+'.'+material;
    mesh.receiveShadow=true;mesh.castShadow=material===0;
    mesh.matrixAutoUpdate=false;
    stage.add(mesh);
  }
}

// Use Wushan's own species and branch templates. Follow Forest.populate's
// survey transform, including the source index for each tree's rotation.
function plant(stage,trees) {
  const atlas=twigs(false);
  const bark=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  const canopy=new T.MeshLambertMaterial({map:atlas,vertexColors:true,side:T.DoubleSide,alphaTest:.28});
  // The engine atlas encodes brightness, petals and twigs in RGB. Decode
  // these masks into the spring palette before Three applies scene lights.
  canopy.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      vec4 tuft=texture2D(map,vMapUv);
      vec3 info=tuft.rgb/max(.001,tuft.a);
      vec3 twig=mix(vec3(.108,.234,.047),vec3(.122,.071,.032),info.b);
      diffuseColor.rgb*=mix(twig,vec3(.97,.184,.41),info.g)*(.153+1.31*info.r);
      diffuseColor.a*=tuft.a;
    `);
  };
  const batches=new Map();
  for(const [i,x,y,z,r,h,code] of trees) {
    const d=Math.hypot(Math.max(805-x,x-1010,0),z-483.8);
    const band=d<22?0:d<70?1:2;
    const species=families[family(code)];
    const key=species+'.'+band;
    if(!batches.has(key))batches.set(key,{species,band,items:[]});
    const seed=((Math.imul((x*10)|0,34712189)^Math.imul((z*10)|0,8489509))>>>0)/4294967296;
    const scale=new T.Vector3(r*.25,h*.1,r*(.219+.061*seed));
    const matrix=new T.Matrix4().makeRotationY(i*.243+seed*2.31).scale(scale).setPosition(x,y,z);
    batches.get(key).items.push({matrix,seed});
  }
  for(const {species,band,items} of batches.values()) {
    const {wood,leaves}=tree(species,band,false);
    const tone=leaves.attributes.color;
    for(let i=0;i<tone.count;i++) {
      const value=tone.getX(i)*(.85+.3*tone.getY(i));
      tone.setXYZ(i,value,value,value);
    }
    for(const [geometry,paint] of [[wood,bark],[leaves,canopy]]) {
      const batch=new T.InstancedMesh(geometry,paint,items.length);
      items.forEach(({matrix,seed},i)=>{
        batch.setMatrixAt(i,matrix);
        batch.setColorAt(i,new T.Color().setScalar(.84+.28*seed));
      });
      batch.name='五山 · '+species+'.'+band;
      batch.castShadow=band===0;batch.receiveShadow=true;
      stage.add(batch);
    }
  }
}

export async function mountCampus(scene,bytes,loader) {
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const data=await new Response(stream).arrayBuffer();
  const length=new DataView(data).getUint32(0,true);
  const {grid,models,textures,pages,trees}=JSON.parse(new TextDecoder().decode(new Uint8Array(data,4,length)));
  const view=([at,n],Type=Uint8Array)=>new Type(data,4+length+at,n/Type.BYTES_PER_ELEMENT);
  const height=sampler(grid,view(grid.span,Int16Array).slice());
  const stage=new T.Group();
  stage.name='五山 · 泰山九栋 · 紫荆路';
  const glass=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true,
    transparent:true,opacity:.42,depthWrite:false});
  glass.forceSinglePass=true;
  const materials=[campusPaint(),glass,...await Promise.all(textures.map(t=>t&&signMaterial(view(t))))];
  for(const page of pages)attachPage(stage,page,materials,view);
  plant(stage,trees);
  for(const {id,p,yaw,span} of models) {
    const {scene:root}=await loader.parseAsync(view(span).slice().buffer,'');
    root.name=id;root.position.fromArray(p);root.rotation.y=yaw;
    root.traverse(node=>{
      if(!node.isMesh)return;
      node.castShadow=!node.material.transparent;
      node.receiveShadow=true;
      if(node.material.transparent)node.material.depthWrite=false;
    });
    stage.add(root);
  }
  scene.add(stage);
  return {height};
}
