// SPDX-License-Identifier: MIT
import * as T from 'three'

// finish.py projects the aircraft onto a repeating, 0.97 m square. A second,
// smaller period prevents the close-up grain from repeating with the paint wear.
// The normal texture's fourth channel stores local changes in finish. Sampling
// both at the same LOD keeps highlights stable as the aircraft recedes.
const tiles=new Map(),done=new WeakSet()
const {floor,min,max,cos,PI,sqrt}=Math
const clamp=x=>max(0,min(1,x))
function buildTile(type){
  const size=type==='paint'?384:256
  const span={paint:.139,cloth:.077,hide:.084,rubber:.089,alloy:.131,cast:.117}[type]
  const height=new Float32Array(size*size)
  const pixels=new Uint8Array(height.length*4)
  let seed=0x79391a21
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648)-1
  // Periodic interpolation at three scales, generated once across all models.
  function noise(n,rows=n){
    const v=Float32Array.from({length:n*rows},rand)
    return (u,w)=>{
      let a=u*n,b=w*rows
      const x=floor(a),y=floor(b),x1=(x+1)%n,y1=(y+1)%rows
      a-=x;b-=y;a*=a*(3-2*a);b*=b*(3-2*b)
      return (1-b)*(v[y*n+x]*(1-a)+v[y*n+x1]*a)+b*(v[y1*n+x]*(1-a)+v[y1*n+x1]*a)
    }
  }
  const broad=noise(13),grain=noise(size/2),speck=noise(size/4)
  const brushed=noise(7,size),thread=noise(32,8)
  const cells=20
  const jitter=Float32Array.from({length:cells*cells*2},rand)
  // Soft, uneven creases between the raised islands of seat upholstery.
  function leather(u,v){
    let a=5,b=5
    const x=floor(u),y=floor(v)
    for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++){
      const k=((j+cells)%cells*cells+(i+cells)%cells)*2
      const dx=i+.5+jitter[k]*.42-u,dy=j+.5+jitter[k+1]*.42-v
      const q=dx*dx+dy*dy
      if(q<a){b=a;a=q}else if(q<b)b=q
    }
    const edge=1-clamp((sqrt(b)-sqrt(a))*5.7)
    return .183-edge*edge
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=y*size+x,u=x/size,v=y/size
    const n=rand(),g=grain(u,v),s=speck(u,v),c=broad(u,v)
    let h,a
    if(type==='cloth'){
      // Alternate the warp and weft over each crossing. Fibres change
      // tension gradually along each yarn rather than across a whole panel.
      const ox=cos(PI*(32*u+.048*c+.018*s)),oy=cos(PI*(32*v+.046*broad(v,u)))
      const raised=ox*oy>0?ox*ox:oy*oy
      const fiber=ox*oy>0?thread(u,v):thread(v,u)
      const interlace=raised-.5+.19*fiber+.052*n
      h=.46*interlace+.067*g
      a=.49*interlace+.048*g
    }else if(type==='hide'){
      const pore=leather(u*cells+.15*c+.031*s,v*cells+.12*broad(v,u)+.026*g)
      h=pore*.31+.098*g+.044*n
      a=pore*.231+.052*g+.028*c
    }else if(type==='alloy'){
      const cut=brushed(u,v)
      h=.074*cut+.021*g+.012*n
      a=.091*cut+.022*c+.017*n
    }else if(type==='cast'){
      h=.112*g+.094*s+.043*n
      a=.077*g+.062*s+.043*c
    }else if(type==='rubber'){
      const grain=.17*g+.092*n+.074*s
      h=grain-.21*max(0,s+g-1.1)
      a=.64*grain+.055*c
    }else{
      // Fine spray texture with only a low-amplitude ripple in grazing light.
      h=.066*g+.097*s+.034*n+.091*c
      a=.038*g+.026*n+.037*s+.024*c
    }
    height[k]=h
    pixels[k*4+3]=Math.round(clamp(.5+a)*255)
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const k=(y*size+x)*4
    const dx=height[y*size+(x+size-1)%size]-height[y*size+(x+1)%size]
    const dy=height[((y+size-1)%size)*size+x]-height[((y+1)%size)*size+x]
    const scale=127.5/sqrt(dx*dx+dy*dy+1)
    pixels[k]=Math.round(127.5+dx*scale)
    pixels[k+1]=Math.round(127.5+dy*scale)
    pixels[k+2]=Math.round(127.5+scale)
  }
  const tex=new T.DataTexture(pixels,size,size)
  tex.name='Aircraft finish • '+type
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
  tex.repeat.setScalar(.97/span)
  tex.anisotropy=4;tex.generateMipmaps=true;tex.needsUpdate=true
  return tex
}

// Keep Three's normal conversion, tangent-frame calculation and lighting.
// If Three changes its normal-map chunk, standard normal mapping still works.
const sample=/vec3\s+mapN\s*=\s*texture2D\(\s*normalMap\s*,\s*vNormalMapUv\s*\)\.xyz/
const detailChunk=T.ShaderChunk.normal_fragment_maps.replace(sample,`
  vec4 avFinish = texture2D( normalMap, vNormalMapUv );
  float avGrain = avFinish.a - 0.5;
  diffuseColor.rgb *= 1.0 + avGrain * 0.53;
  roughnessFactor = clamp(roughnessFactor - avGrain * 0.207, 0.20, 0.98);
  vec3 mapN = avFinish.xyz`)
function coating(shader){
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_maps>',detailChunk)
}
const cacheKey=()=> 'av-finish-1'

// Explicit GLB material names only. The HUD, windows, signs, screens, maps,
// insignia and crew are independent assets and never receive this pass.
const shared={
  fabric:['cloth',.81,.84],canvas:['cloth',.89,.86],
  seat:['hide',.68,.645],pad:['rubber',1,.785],
  tire:['rubber',.88,.792],rubber:['rubber',.79,.749],
  steel:['alloy',.64,.35],pipe:['alloy',.48,.282],
  case:['cast',.66,.522],gun:['alloy',.67,.392],
  frame:['paint',.65,.614],haze:['paint',.69,.591],
  olive:['paint',.74,.625],ODshade:['paint',.77,.638],
  ODlight:['paint',.63,.58]
}
const finish={
  u:{
    service:['paint',.76,.585],antiglare:['paint',.74,.764],
    rubberseal:['rubber',.71,.738]
  },
  z:{
    Z20skin:['paint',.81,.521],Z20light:['paint',.79,.528],
    Z20dark:['paint',.79,.558],Z20chine:['paint',.75,.558],
    Z20deck:['paint',.85,.671],Z20rubber:['rubber',.81,.75,.015],
    Z20metal:['alloy',.78,.47,.35],Zcast:['cast',.84,.482],
    ZdriveMetal:['alloy',.71,.409],Ztitanium:['alloy',.59,.354]
  },
  f:{
    Viper_Gunship:['paint',.76,.489],Viper_Gray:['paint',.76,.504],
    Viper_Belly:['paint',.73,.523],Viper_Radome:['paint',.72,.612],
    Viper_Seal:['rubber',.53,.61,.094],Viper_Joint:['paint',.57,.649],
    Viper_Ti:['alloy',.67,.369],Viper_Burn:['alloy',.72,.405],
    Viper_Blade:['alloy',.56,.286],Viper_Gear:['paint',.55,.426]
  }
}

export function refineSurfaces(unit){
  const configs=finish[unit?.kind]
  if(!configs||!unit.rig)return
  unit.rig.traverse(o=>{
    if(!o.isMesh||!o.geometry.attributes.uv)return
    const mat=o.material
    if(!mat?.isMeshStandardMaterial||mat.transparent||done.has(mat))return
    if(!mat.name.startsWith('AV_'))return
    const key=mat.name.slice(3),spec=configs[key]||shared[key]
    if(!Array.isArray(spec))return
    const [style,strength,rough,metal]=spec
    if(!tiles.has(style))tiles.set(style,buildTile(style))
    mat.normalMap=tiles.get(style)
    mat.normalScale.setScalar(strength)
    mat.roughness=rough
    if(metal!==undefined)mat.metalness=metal
    mat.onBeforeCompile=coating
    mat.customProgramCacheKey=cacheKey
    mat.needsUpdate=true
    done.add(mat)
  })
}
