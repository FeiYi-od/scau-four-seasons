// A compact HDR sky for this actor only. Three caches one PMREM across the
// lit surfaces. The high soft sources follow the daylight on the pitch.
function reflectedSky(T) {
  const w=512,h=256, data=new Uint16Array(w*h*4);
  const half=T.DataUtils.toHalfFloat, sq=x=>x*x;
  const soft=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)};
  for(let row=0;row<h;++row){
    const theta=Math.PI*((row+.5)/h-.5),y=Math.sin(theta),r=Math.cos(theta);
    const upper=soft(-.10,.14,y);
    for(let col=0;col<w;++col){
      const l=2*Math.PI*((col+.5)/w-.5), x=r*Math.cos(l), z=r*Math.sin(l);
      const main=6.75*Math.exp(-18*sq(x+.58)-8*sq(y-.5))*soft(.0,.45,z);
      const rim=6*Math.exp(-110*sq(x-.67)-2.4*sq(y-.27))*soft(.02,.43,-z);
      const fill=3.46*Math.exp(-41*sq(z-.32)-1.81*sq(y-.32))*soft(.0,.52,x);
      const sky=upper*(.84-.32*y+.30*z);
      const earth=(1-upper)*(.09+.18*Math.max(0,-y));
      // Separate the long reflection on the cheek from the soft overhead source.
      const strip=1.76*Math.exp(-56*sq(x-.29)-2.8*sq(y-.06))*soft(.22,.75,z);
      const overhead=8.46*Math.exp(-49*sq(y-.883)-7.5*sq(x+.03))*soft(.04,.29,-z);
      const card=main+rim+fill+strip+overhead;
      const k=(row*w+col)*4;
      data[k]=half(card+.78*sky+.95*earth);
      data[k+1]=half(.969*card+.89*sky+earth);
      data[k+2]=half(.935*card+1.11*sky+.89*earth);
      data[k+3]=half(1);
    }
  }
  const env=new T.DataTexture(data,w,h,T.RGBAFormat,T.HalfFloatType);
  env.name='Wushan · daylight soft reflections';
  env.mapping=T.EquirectangularReflectionMapping;
  env.minFilter=env.magFilter=T.LinearFilter;
  env.needsUpdate=true;
  return env;
}

// The eye lenses and chest timer have rounded, optically denser edges.
// Preserve the emissive pulse at their centres. No change to other meshes.
function lensGlow(material, isEye) {
  material.customProgramCacheKey=()=>isEye?'TigaOpalEye_R7':'TigaPrism_R6';
  material.onBeforeCompile=shader=>{
    {
      shader.vertexShader='varying vec2 lampP;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        lampP=uv*2.-1.;`)
      shader.fragmentShader='varying vec2 lampP;\n'+shader.fragmentShader
    }
    const common=`
      #include <emissivemap_fragment>
      float incidence=saturate(abs(dot(normal,normalize(vViewPosition))));
      float beam=smoothstep(.1,.92,incidence);`
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',common+(isEye?`
      // The opal's transmission and the stipple inside the cover live in
      // the GLB. A narrow amber return is visible only near the folded rim.
      float radius=length(lampP);
      float edge=smoothstep(.774,1.,radius);
      vec2 spot=lampP-vec2(.043,.54);
      float fleck=exp(-14.*spot.x*spot.x-162.*spot.y*spot.y);
      float localLight=mix(.79,1.,beam)*mix(1.,.91,edge);
      totalEmissiveRadiance*=localLight*mix(vec3(1.,.991,.992),vec3(1.,.89,.685),edge)
          *(1.+.71*fleck+.18*exp(-91.*dot(spot-vec2(.236,-.038),spot-vec2(.236,-.038))));
      #ifdef USE_COLOR
        totalEmissiveRadiance*=max(vColor.rgb,vec3(.025));
      #endif
    `:`
      // Six small reflector wells under one blue or red cover.
      // Perturb their view through a shallow curved surface. Light is
      // multiplied by the timer state so it dims on reversion.
      vec2 q=lampP;
      float rr=length(q);
      float d=1.-smoothstep(.72,.995,rr);
      float rotation=1.04719755;
      float a=atan(q.y+1.e-5,q.x)+.24;
      float ang=mod(a+.5*rotation,rotation)-.5*rotation;
      vec2 cell=vec2(cos(ang),sin(ang))*rr-vec2(.47,0.);
      vec2 nearestCell=(rr<.228?q:cell);
      float l=length(nearestCell);
      float spark=exp(-115.*dot(nearestCell-vec2(.032,.051),nearestCell-vec2(.032,.051)));
      float spec=exp(-500.*dot(nearestCell-vec2(.075,.088),nearestCell-vec2(.075,.088)));
      float cup=exp(-1050.*(l-.193)*(l-.193));
      float focus=exp(-1.48*rr*rr);
      float clearEdge=exp(-730.*(rr-.907)*(rr-.907));
      // Fine scalloped reflector under the continuous domed front.
      float spokes=pow(.5+.5*cos(24.*ang),6.)*smoothstep(.32,.9,rr)*d;
      float glint=.05*cup+.31*spark+.576*spec+.04*spokes;
      vec2 lensOffset=q-vec2(-.256,.415);
      glint+=.57*exp(-15.*lensOffset.x*lensOffset.x-48.*lensOffset.y*lensOffset.y);
      float activeLight=length(totalEmissiveRadiance);
      float bluePulse=saturate(totalEmissiveRadiance.b-totalEmissiveRadiance.r);
      totalEmissiveRadiance*=mix(.37,1.,beam)*(.155+.42*d+.58*focus+.216*clearEdge+glint);
      totalEmissiveRadiance+=activeLight*(glint+.022*focus)
        *mix(vec3(.85,.10,.04),vec3(1.,.975,1.),bluePulse);
      totalEmissiveRadiance+=vec3(.06,.136,.076)*focus*bluePulse;
    `));
  };
}

// Unmix the embedded 4K map in linear space using its red and violet inks.
// Fractional coverage survives the original anti-aliased seams and mipmaps.
// The neutral channel is the silver paint. It has a smoother, more reflective
// finish than the dyed rubber. Switch uniforms without compiling new programs.
function pigments(m,colors){
  m.customProgramCacheKey=()=> 'tigaSatin_v3';
  m.onBeforeCompile=shader=>{
    shader.uniforms.suitRed={value:colors.red};
    shader.uniforms.suitViolet={value:colors.violet};
    shader.fragmentShader='uniform vec3 suitRed, suitViolet;\n'+shader.fragmentShader
      .replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 ink = diffuseColor.rgb;
        float violetCov = saturate((ink.b-ink.g)/.795);
        float redCov = saturate((ink.r-ink.g-.082*violetCov)/.797);
        float dyed = saturate(redCov+violetCov);
        float silver = max(0.,ink.g-.012*violetCov-.002*redCov);
        vec3 coating = vec3(.96,.975,.995)*silver + redCov*suitRed + violetCov*suitViolet;
        diffuseColor.rgb = mix(ink,coating,smoothstep(.017,.095,dyed));
      `)
      .replace('#include <metalnessmap_fragment>',`
        #include <metalnessmap_fragment>
        metalnessFactor = mix(.392,metalnessFactor,dyed);
        roughnessFactor = mix(roughnessFactor*.824,roughnessFactor,dyed);
      `);
  };
}

// Shared, neutral roughness variation. Mipmaps average out the finish at a distance.
function satinFinish(T) {
  const side = 128, pixels = new Uint8Array(side * side * 4);
  let seed = 7919;
  for (let k = 0; k < pixels.length; k += 4) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    pixels[k] = pixels[k + 1] = pixels[k + 2] = 235 + (seed >>> 28);
    pixels[k + 3] = 255;
  }
  const tex = new T.DataTexture(pixels, side, side);
  tex.name = 'Satin finish';
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.repeat.set(163, 132);
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Keep the source albedo, UVs, vertex colours and all skinning attributes intact.
// Small coating variation in bind coordinates. Fade the grain below one
// screen pixel so it does not shimmer with a moving hand or a distant camera.
// One small seamless volume for all three forms. Hardware trilinear
// interpolation avoids visible voxel faces at macro distances.
function finishVolume(T){
  const size=64, data=new Uint8Array(size**3)
  let seed=31783
  for(let k=0;k<data.length;k++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    data[k]=seed>>>24
  }
  const tex=new T.Data3DTexture(data,size,size,size)
  tex.name='Pearl lacquer microfinish'
  tex.format=T.RedFormat
  tex.type=T.UnsignedByteType
  tex.magFilter=tex.minFilter=T.LinearFilter
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping
  tex.needsUpdate=true
  return tex
}
function surfaceFinish(m, part, volume, flux) {
  const previous=m.onBeforeCompile.bind(m),key=m.customProgramCacheKey()
  const rubber=part==='Body_Multi',metal=part.startsWith('Armor_')
  m.customProgramCacheKey=()=>key+'_finishR5_'+part
  m.onBeforeCompile=(shader,renderer)=>{
    previous(shader,renderer)
    shader.uniforms.finishNoise={value:volume}
    shader.uniforms.costumeFlux={value:flux}
    shader.vertexShader='varying vec3 coatingPosition;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      coatingPosition=position;
    `)
    shader.fragmentShader=`
      varying vec3 coatingPosition;
      uniform highp sampler3D finishNoise;
      uniform vec3 costumeFlux;
      float microGrain(vec3 p){
        float fade=1.-smoothstep(.74,1.96,length(fwidth(p)));
        return (texture(finishNoise,p/64.).r-.5)*fade;
      }
    `+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      #include <roughnessmap_fragment>
      // Layer two non-aligned, band-limited scales. The same point in
      // model space has the same flecks regardless of tile or camera.
      vec3 p=coatingPosition*vec3(${metal?'11230.,13291.,12043.':'10601.,9949.,10091.'});
      vec3 q=mat3(.8,.0,.6,.36,.8,-.48,-.48,.6,.64)*p;
      float grain=microGrain(p)+.67*microGrain(.4783*q);
      float satin=microGrain(.18675*p+vec3(.18,.31,.23))*.55+.45*microGrain(.134*q);
      roughnessFactor=clamp(roughnessFactor+.043*satin+grain*${rubber?'.079':'.063'},.12,.92);
      diffuseColor.rgb*=1.+grain*${rubber?'.071':'.053'}+.017*satin;
      // The rolling gloss on the flexible suit is wider than the metallic
      // trim. Forming the grain in rest space keeps it registered to a knee
      // or elbow during motion. Painted silver catches a finer highlight.
      vec3 stretch=coatingPosition*vec3(213.,136.,219.);
      float peel=.58*microGrain(stretch)+.42*microGrain(stretch.zyx*1.57+.57);
      float finishFlex=${rubber?'mix(.67,1.,dyed)':metal?'.28':'.35'};
      float textureRise=finishFlex*(.0000052*grain+.000016*satin+.000067*peel);
      // Dielectric lacquer over powdered aluminium, versus the shallower
      // pebbling of stretched, pigmented latex. Both are fixed to the mesh.
      vec3 bodyTex=coatingPosition*vec3(852.,713.,973.);
      float powder=microGrain(bodyTex)+.59*microGrain(2.48*bodyTex.yzx+2.);
      float silverCover=${rubber?'1.-.77*dyed':metal?'.61':'1.'};
      diffuseColor.rgb*=1.+powder*mix(.045,.104,silverCover);
      roughnessFactor+=.049*powder*silverCover;
      textureRise+=powder*mix(.000004,.0000087,silverCover);
      ${part==='Mask_Silver'?`
        // Different spatial frequencies for the mould, the metallic coat
        // and the varnish. Bind coordinates keep the finish stable in motion.
        vec3 form=coatingPosition*vec3(33.,28.,35.);
        float waviness=.66*microGrain(form)+.34*microGrain(form.yzx*2.43+1.6);
        vec3 silverQ=vec3(q.x,q.z,-q.y)*.3339;
        float silverDust=microGrain(silverQ)+.46*microGrain(p*.688);
        float mica=smoothstep(.21,.515,silverDust);
        roughnessFactor+=.057*waviness+.033*peel-.044*mica;
        diffuseColor.rgb*=1.+.059*waviness+.071*silverDust+.053*mica;
        textureRise+=.000157*waviness+.000023*peel+.0000029*silverDust;
      `:''}
      ${part==='Armor_Gold'?`float brushed=microGrain(coatingPosition*vec3(101.,3630.,1730.));
      roughnessFactor+=.082*brushed;
      diffuseColor.rgb*=1.+.104*brushed;`:''}
      roughnessFactor=clamp(roughnessFactor+.066*peel*finishFlex,.14,.89);
      diffuseColor.rgb*=1.+.043*peel*finishFlex;
    `).replace('#include <emissivemap_fragment>',`
      #include <emissivemap_fragment>
      ${part==='Mask_Silver'?`
        // Local metres relative to the head bone. This is light spill on
        // the silver paint only, and disappears when the lamps switch off.
        vec3 d=vec3(abs(coatingPosition.x),coatingPosition.yz)-vec3(.047,.072,.133);
        vec2 l=vec2(dot(d.xy,vec2(.913,.408))/.041,dot(d.xy,vec2(-.408,.913))/.026);
        float spill=exp(-3.35*abs(length(l)-.941)-94.*abs(d.z+.54*d.x));
        totalEmissiveRadiance+=vec3(.227,.134,.051)*spill*costumeFlux.x;`:rubber||metal?`
        vec3 lamp=coatingPosition-vec3(0.,1.397,.104);
        float falloff=exp(-47.*length(lamp));
        totalEmissiveRadiance+=falloff*(vec3(.026,.62,.957)*costumeFlux.y
           +vec3(.69,.022,.009)*costumeFlux.z);`:''}
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      // Surface gradient in the current view, converted from local metres.
      vec3 dpdx=-dFdx(vViewPosition),dpdy=-dFdy(vViewPosition);
      vec3 dsdx=cross(dpdy,normal),dsdy=cross(normal,dpdx);
      float area=dot(dpdx,dsdx);
      float units=(length(dpdx)+length(dpdy))/max(1.e-8,length(dFdx(coatingPosition))+length(dFdy(coatingPosition)));
      vec3 slope=(dFdx(textureRise)*dsdx+dFdy(textureRise)*dsdy)*units*sign(area)/max(abs(area),1.e-12);
      normal=normalize(normal-slope*min(1.,.075/max(1.e-7,length(slope))));
    `)
  }
}

const finishes = {
  Mask_Silver:  [0.538, 0.409],
  Crystal:      [0.72, 0.165],
  Armor_Silver: [0.497, 0.416],
  Armor_Gold:   [0.565, 0.422],
  Body_Multi:   [0.035, 0.441],
  Timer_Ring:   [0.66, 0.294],
  Eye_Glow:     [0.036, 0.186],
  Timer_Glow:   [0.083, 0.131],
};

export function suit(T, model) {
  const materials = new Map();
  let satin,env,volume;
  const flux=new T.Vector3()
  const red=new T.Color(.423,.009,.018), violet=new T.Color(.046,.019,.154);
  const colors={red:red.clone(),violet:violet.clone()};
  function setForm(form){
    colors.red.copy(form==='sky'?violet:red);
    colors.violet.copy(form==='power'?red:violet);
  }
  function refine(source) {
    if (materials.has(source)) return materials.get(source).material;
    const part = source.name.replace(/^Tiga_HD_/, '');
    if (!source.isMeshStandardMaterial || !Object.hasOwn(finishes, part)) return source;
    const material = source.clone();
    [material.metalness, material.roughness] = finishes[part];
    if(part==='Eye_Glow'||part==='Timer_Glow')lensGlow(material,part==='Eye_Glow');
    if(part==='Eye_Glow'||part==='Timer_Glow'){
      material.envMap=env??=reflectedSky(T)
      material.envMapIntensity=part==='Eye_Glow'?.69:.866
    }
    if(part==='Mask_Silver'||part==='Crystal'){
      material.envMap=env??=reflectedSky(T)
      material.envMapIntensity=part==='Crystal'? .304 : .242
    }
    if (part.startsWith('Armor_') || part==='Timer_Ring' || part==='Body_Multi') {
      // The new suit is built from continuous patches, not photographic UVs.
      // PBR and the model-space finish below do not introduce UV streaks.
      material.envMap = env ??= reflectedSky(T);
      material.envMapIntensity = part==='Body_Multi' ? .139 : .236;
      if(part==='Armor_Gold') material.color.setRGB(.725,.477,.198);
      if(part!=='Body_Multi')material.roughnessMap=satin??=satinFinish(T);
    }
    if (part === 'Body_Multi' && material.map) {
      material.map.anisotropy = 8;
      material.bumpMap = null;
      pigments(material,colors);
      material.map.needsUpdate = true;
    }
    if(part.startsWith('Armor_')||part==='Mask_Silver'||part==='Body_Multi')surfaceFinish(material,part,volume??=finishVolume(T),flux);
    materials.set(source, { material, part });
    return material;
  }

  model.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(refine) : refine(mesh.material);
  });

  const parts = [...materials.values()];
  const gold = new T.Color(1, 0.77, 0.4);
  const ice = new T.Color(0.04, 0.48, 1);
  const warmWhite = new T.Color(1, 0.967, 0.879);
  const cyan = new T.Color(0.019, 0.583, .92);
  const pulse = new T.Color();

  function update({ time = 0, form = "multi", low=false, pulseOn=false, empty=false, flash = 0, impact = 0, air = 0, speed = 0 } = {}) {
    setForm(form);
    // The same two beats drive both emitters. Avoid phase jumps on speed changes.
    const phase = (time * 1.16) % 1;
    const beat = Math.exp(-360 * (phase - 0.17) ** 2)
      + 0.38 * Math.exp(-220 * (phase - 0.36) ** 2);
    const power = 0.06 * air + Math.min(.19, .005 * Math.abs(speed));
    flux.set(empty?0:1,empty||low?0:1+.26*beat,empty||!low?0:pulseOn?1:.018)
    for (const { material, part } of parts) {
      const glow = material.emissive;
      material.emissiveIntensity = 1;
      if (part === 'Eye_Glow') {
        glow.copy(gold).lerp(warmWhite, .854+.146*flash)
          .multiplyScalar(2.18 + beat * 0.186 + power + 2.4 * flash)
          .add(pulse.copy(ice).multiplyScalar(0.26 * impact));
        if(empty)glow.setScalar(0)
      } else if (part === 'Timer_Glow') {
        material.color.setHex(empty?0x494b4e:low?(pulseOn?0xff3818:0x641218):0x071e46)
        if(empty)glow.setScalar(0)
        else if(low)glow.setRGB(1,.019,.004).multiplyScalar(pulseOn?5.15:.081)
        else glow.copy(cyan).multiplyScalar(5.19 + .83 * beat + power + impact * 5.7)
          .add(pulse.copy(warmWhite).multiplyScalar(flash * 4.8));
      } else {
        const body = part === 'Body_Multi';
        const ring = part === 'Timer_Ring';
        glow.copy(part === 'Armor_Gold' || ring ? gold : warmWhite)
          .multiplyScalar(flash * (body ? 0.42 : 1.05))
          .add(pulse.copy(ice).multiplyScalar(impact * (ring ? 0.79 : body ? 0.045 : 0.16)));
      }
    }
  }
  update();
  return update;
}
