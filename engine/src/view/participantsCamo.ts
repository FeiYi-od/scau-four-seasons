// SPDX-License-Identifier: MIT
import {DataTexture,LinearFilter,LinearMipmapLinearFilter,MeshStandardMaterial,RepeatWrapping,
  SRGBColorSpace,type Material,type Mesh} from 'three'

// Each octave is periodic, so the dyed shapes continue across a
// rolled seam. Bake once per scene, not per garment or fragment.
function print(){
  const size=256,grid=new Float32Array(size*size)
  let seed=71837
  for(let i=0;i<grid.length;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    grid[i]=seed/4294967296-.5
  }
  const mix=(a:number,b:number,u:number)=>a+(b-a)*u
  const ease=(x:number)=>x*x*(3-2*x)
  function layer(u:number,v:number,n:number,shift:number){
    const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y),dx=ease(x-i),dy=ease(y-j)
    const a=i&(n-1),b=(i+1)&(n-1),r=((j&(n-1))+shift)*size,s=(((j+1)&(n-1))+shift)*size
    return mix(mix(grid[r+a],grid[r+b],dx),mix(grid[s+a],grid[s+b],dx),dy)
  }
  const pixels=new Uint8Array(size*size*4)
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const u=i/size,v=j/size
    const x=u+.064*layer(u,v,8,1),y=v+.14*layer(u,v,8,15)
    const rough=.18*layer(x,y,32,29)+.105*layer(u,v,64,87)+.063*layer(u,v,128,0)
    const body=layer(x,y,8,185)+.52*layer(x,y,16,65)+rough
    const shadow=layer(x,y,8,205)+.59*layer(u,v,16,227)-rough
    const shade=shadow<-.257?0x302d21:body<-.145?0x304533:
      body>.27?0xb9ac7b:shadow>.176?0x64503a:0x77794a
    const k=(j*size+i)*4
    pixels[k]=shade>>16;pixels[k+1]=shade>>8;pixels[k+2]=shade;pixels[k+3]=255
  }
  const map=new DataTexture(pixels,size,size)
  map.colorSpace=SRGBColorSpace;map.wrapS=map.wrapT=RepeatWrapping
  map.generateMipmaps=true;map.minFilter=LinearMipmapLinearFilter;map.magFilter=LinearFilter
  map.needsUpdate=true
  return map
}

const jacket=/* glsl */`
if(p.y<1.51&&p.y>.882&&cotton>.001){
  float front=1.-smoothstep(-.025,.025,p.z);
  float fore=smoothstep(.28,.72,arm);
  vec2 fieldUv=vec2(p.x+.61*p.z-.163*p.y,p.y+.29*p.z);
  vec3 dye=texture2D(woodland,fieldUv*1.61).rgb;
  float edge=max(.0003,texel);
  float row=p.y-.946;
  float hem=1.-smoothstep(-.011,.003,row);
  float zip=(1.-smoothstep(.007,.01+edge,x))*front;
  float tape=(1.-smoothstep(.0004,.0016+edge,x))*front;
  float pocket=max(abs(x-.084)-.052,abs(p.y-1.191+.117*x)-.067);
  float seam=1.-smoothstep(.001,.0024+edge,abs(pocket));
  float flap=1.-smoothstep(.011,.014+edge,abs(p.y-1.226+.117*x));
  float facing=front*(1.-fore)*(1.-smoothstep(.006,.022,abs(p.z+.079)-.065));
  vec3 rib=vec3(.035,.042,.026),thread=vec3(.48,.388,.187);
  float cuff=1.-smoothstep(.96,.982,p.y);
  dye=mix(dye,rib,max(mix(max(hem,zip),cuff,fore),facing*seam));
  dye=mix(dye,vec3(.067,.081,.043),.92*facing*flap*(1.-step(0.,pocket)));
  dye=mix(dye,thread,.71*tape);
  dye=mix(dye,rib,smoothstep(1.391,1.404,p.y-.56*x));
  float patchEdge=max(abs(p.x+.086)-.04,abs(p.y-1.282)-.012);
  float badge=1.-smoothstep(.0,.002+edge,patchEdge);
  float dash=1.-smoothstep(.002,.003+edge,abs(abs(p.x+.086+.41*(p.y-1.282))-.011));
  dye=mix(dye,mix(vec3(.96,.346,.032),rib,dash),badge*front);
  float fleck=1.+dot(grain,vec4(.101,.22,.169,.189));
  float shade=mix(clamp(.90+(brightness-.88)*1.25,.68,1.09),.92,fore);
  diffuseColor.rgb=mix(diffuseColor.rgb,dye*fleck*shade,cotton);
  relief+=cotton*(.0016*zip+.0021*facing*flap-.0008*seam);
}
if(p.y<.883&&p.y>.113&&arm<.22){
  float knee=1.-smoothstep(.067,.071,abs(p.y-.486+.084*p.z));
  float binding=1.-smoothstep(.002,.005+texel,abs(p.z-.04));
  vec3 panel=mix(vec3(.052,.064,.043),vec3(.074,.082,.053),knee);
  diffuseColor.rgb=mix(panel,vec3(.025,.029,.018),binding*smoothstep(.117,.184,x))
    *clamp(.78+.5*brightness,.78,1.15)*(1.+.14*grain.r);
}
if(p.y<.113&&diffuseColor.r>1.52*diffuseColor.g)diffuseColor.rgb=vec3(.115,.113,.058);
`

const trim=/* glsl */`
vec3 fabric=diffuseColor.rgb;
vec3 rib=vec3(.035,.045,.025),thread=vec3(.53,.429,.214),accent=vec3(.935,.24,.028);
if(fieldPoint.y>.028&&fieldPoint.y<.243){
  vec3 dye=texture2D(woodland,vec2(fieldPoint.x+.5*fieldPoint.z+.66,fieldPoint.y+.81*fieldPoint.z)*2.78).rgb;
  if(fieldPoint.z<-.123&&abs(fieldPoint.x)<.023&&fieldPoint.y>.145&&fieldPoint.y<.184)
    dye=rib;
  if(fieldPoint.z<-.092&&fieldPoint.y<.15&&fabric.g>.12&&fabric.g<.63)dye=accent;
  diffuseColor.rgb=dye;
}else{
  diffuseColor.rgb=fabric.g>.64?rib*1.45:fabric.g>.12?mix(rib,thread,.19):rib;
}
`

export class FieldCloth{
  private print?:DataTexture
  private knit?:MeshStandardMaterial
  private get texture(){return this.print??=print()}
  private edging(){
    if(this.knit)return this.knit
    const knit=new MeshStandardMaterial({vertexColors:true,roughness:.83})
    knit.customProgramCacheKey=()=>'wushan-field-cap'
    knit.onBeforeCompile=shader=>{
      shader.uniforms.woodland={value:this.texture}
      shader.vertexShader='varying vec3 fieldPoint;\n'+shader.vertexShader
        .replace('#include <begin_vertex>','#include <begin_vertex>\nfieldPoint=position;')
      shader.fragmentShader='varying vec3 fieldPoint; uniform sampler2D woodland;\n'+shader.fragmentShader
        .replace('#include <color_fragment>','#include <color_fragment>\n'+trim)
    }
    return this.knit=knit
  }
  // Switching a pool slot back to an ordinary student restores the exact
  // original shirt program and every accessory owned by the campus kit.
  tailor(material:MeshStandardMaterial){
    const original=material.onBeforeCompile,base=material.customProgramCacheKey
    const pieces=new Map<Mesh,Material|Material[]>()
    let active=false
    return (enabled:boolean,garments:Mesh[])=>{
      if(active===enabled)return
      active=enabled
      if(enabled){
        material.customProgramCacheKey=()=>'wushan-field-jacket'
        material.onBeforeCompile=(shader,renderer)=>{
          original.call(material,shader,renderer)
          shader.uniforms.woodland={value:this.texture}
          shader.fragmentShader='uniform sampler2D woodland;\n'+shader.fragmentShader
            .replace('#include <roughnessmap_fragment>',jacket+'\n#include <roughnessmap_fragment>')
        }
        for(const mesh of garments)if(mesh.name==='team-cap'||mesh.name.startsWith('knit-')){
          pieces.set(mesh,mesh.material)
          mesh.material=this.edging()
        }
      }else{
        material.customProgramCacheKey=base;material.onBeforeCompile=original
        for(const [mesh,trim] of pieces)mesh.material=trim
        pieces.clear()
      }
      material.needsUpdate=true
    }
  }
  dispose(){this.knit?.dispose();this.print?.dispose()}
}
