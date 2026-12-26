// SPDX-License-Identifier: MIT
import * as T from 'three';

// Material-local coordinates avoid sliding textures as parts rotate. Match the
// vehicle library: cool metals, clear paint, rough dark seals, enamel edge light.
export function paintFinish(){
  const n=256,bytes=new Uint8Array(n*n);
  let seed=1945;
  for(let i=0;i<bytes.length;i++){seed=(1664525*seed+1013904223)>>>0;bytes[i]=seed>>>24}
  const tile=new T.DataTexture(bytes,n,n,T.RedFormat);
  tile.wrapS=tile.wrapT=T.RepeatWrapping;
  tile.magFilter=T.LinearFilter;tile.minFilter=T.LinearMipmapLinearFilter;
  tile.generateMipmaps=true;tile.needsUpdate=true;
  return mat=>{
    const wood=/railwood|seam|Teak|Leather/i.test(mat.name);
    const trim=/Nickel|Brass|Steel|Iron|Copper|Propeller|Chrome|Gunmetal/i.test(mat.name)&&mat.metalness>.34;
    const glass=/lens|Glass/i.test(mat.name);
    const finish=glass?3:wood?2:trim?1:0;
    mat.customProgramCacheKey=()=> 'finish_'+finish;
    mat.onBeforeCompile=shader=>{
      shader.uniforms.grain={value:tile};
      shader.vertexShader='varying vec3 paintCoord;\n'+shader.vertexShader.replace(
        '#include <begin_vertex>','#include <begin_vertex>\npaintCoord=position;');
      shader.fragmentShader='#define FINISH '+finish+'\nuniform sampler2D grain;\nvarying vec3 paintCoord;\n'+shader.fragmentShader.replace(
        '#include <color_fragment>',`
        #include <color_fragment>
        vec3 p=paintCoord;
        vec3 gn=abs(cross(dFdx(p),dFdy(p)));
        vec2 uv=gn.y>max(gn.x,gn.z)?p.xz:(gn.x>gn.z?p.zy:p.xy);
        float visibility=1.-smoothstep(.008,.19,length(fwidth(uv)));
        float tarnish=texture2D(grain,uv*.009).r-.5;
        float pores=(texture2D(grain,uv*.245).r-.5)*visibility;
        float woven=texture2D(grain,uv*vec2(.026,.15)).r-.5;
        #if FINISH == 2
          float woodgrain=sin(uv.y*480.+woven*4.+12.*tarnish)*visibility;
          diffuseColor.rgb*=1.+.14*woven+.082*woodgrain+.18*tarnish;
        #elif FINISH == 1
          diffuseColor.rgb*=1.+.094*pores+.086*tarnish+.032*woven;
        #elif FINISH == 0
          diffuseColor.rgb*=1.+.095*pores+.063*tarnish+.021*woven;
        #endif
        `).replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(roughnessFactor+.069*pores+.07*tarnish,.16,.96);
        `).replace('#include <opaque_fragment>',`
        float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        #if FINISH == 3
          outgoingLight+=vec3(.23,.327,.396)*rim;
          diffuseColor.a=min(1.,diffuseColor.a+rim*.26);
        #elif FINISH == 1
          float metalEdge=pow(max(0.,1.-abs(inverseTransformDirection(normal,viewMatrix).y)),6.);
          outgoingLight+=vec3(.077,.09,.102)*(.54*metalEdge+rim);
        #elif FINISH == 0
          outgoingLight+=vec3(.024,.036,.045)*rim;
        #endif
        #include <opaque_fragment>
        `);
    };
  };
}

export function illumination(scene,renderer,key){
  const hemi=new T.HemisphereLight(0xfff9f4,0xb3cbd4,1.69);
  const fill=new T.DirectionalLight(0xd9eeff,1);
  const edge=new T.DirectionalLight(0xe0faff,3.2);
  fill.position.set(2.5,2.4,2.3);edge.position.set(.94,2.75,-3.12);
  const mat=new T.ShadowMaterial({opacity:.28,color:0x142a31,depthWrite:false});
  const ground=new T.Mesh(new T.PlaneGeometry(390,390),mat);
  ground.rotation.x=-Math.PI/2;ground.position.y=-3.94;ground.receiveShadow=true;
  scene.add(hemi,fill,edge,ground);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.10;
  key.shadow.mapSize.set(3072,3072);key.shadow.radius=2.1;
  let cruising=null,az=null;
  const dir=new T.Vector3(),up=new T.Vector3(0,1,0);
  return (sea,heading,wet,eye)=>{
    if(sea!==cruising){
      cruising=sea;
      key.color.setHex(sea?0xffefd5:0xfff4e5);
      key.intensity=sea?3.54:1.84;
      hemi.color.setHex(sea?0xe9f2ff:0xfff9f4);
      hemi.groundColor.setHex(sea?0xbbad9e:0xb3cbd4);
      hemi.intensity=sea?1.35:1.69;fill.intensity=sea?.104:1;
      edge.intensity=sea?0:3.2;
      scene.environmentIntensity=sea?.165:.27;
      key.shadow.bias=sea?-.00029:-.00012;
      key.shadow.normalBias=sea?.032:.019;
      az=null;
    }
    ground.visible=!wet&&!sea&&eye.position.y>0;
    if(az===null||Math.abs(heading-az)>.006||renderer.shadowMap.needsUpdate){
      az=heading;
      if(sea)dir.set(-.688,.531,.494).applyAxisAngle(up,-heading);
      else dir.set(-3,3.4,2.5);
      key.position.copy(key.target.position).addScaledVector(dir.normalize(),170);
      renderer.shadowMap.needsUpdate=true;
    }
  };
}
