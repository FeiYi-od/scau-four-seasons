// SPDX-License-Identifier: MIT
import {BufferGeometry,Float32BufferAttribute,Group,Matrix4,Mesh,MeshStandardMaterial,Object3D,
  Skeleton,SkinnedMesh,Uint8BufferAttribute,type Texture} from 'three'
import {Tailor} from './geometry'
import {parts,type Part} from './model'
import type {BodyRig,AvatarModel} from './identity'
import type {OutfitId} from './outfit'
import {eyeCut} from './retarget'
import {guard,launcher,lens,shell,webBelt,winch} from './flight'
import {band,hood,satchel,thighPocket,wrist} from './trail'
import {cableRack,clasp,frontPockets,harness,neckSeal,ribCollar,ribCuff,rollCuff,
  rucksack,scarf,shinGuard,teamCap} from './accessories'
import {gaiter,hoodShell,windscreen} from './balaclava'
import {silkMask} from './silk'
import {relayCollar,sprigCollar} from './season'
import {fleeceCuff,fleeceHood,oxfordCuff,shirtCollar,sling} from './daywearDetails'

type Pattern=(m:Tailor)=>void
type Garment=[Part,Pattern]
function make(draw:Pattern){
  const m=new Tailor()
  draw(m)
  return m.build()
}

// Merge equipment sewn to multiple joints into one draw. Bring each
// piece out of its own joint frame into the shared rest coordinates.
function garment(pattern:Garment[],skeleton:Skeleton,material:MeshStandardMaterial,rest=skeleton.boneInverses){
  const positions:number[]=[],colors:number[]=[],indices:number[]=[],bone:number[]=[],weight:number[]=[]
  for(const [name,draw] of pattern){
    const id=parts.indexOf(name),g=make(draw)
    g.applyMatrix4(rest[id].clone().invert())
    const at=positions.length/3
    for(const i of g.index!.array)indices.push(at+i)
    for(let i=0;i<g.attributes.position.count;i++){bone.push(id,0,0,0);weight.push(1,0,0,0)}
    positions.push(...g.attributes.position.array)
    colors.push(...g.attributes.color.array)
    g.dispose()
  }
  const g=new BufferGeometry()
  g.setIndex(indices)
  g.setAttribute('position',new Float32BufferAttribute(positions,3))
  g.setAttribute('color',new Float32BufferAttribute(colors,3))
  g.setAttribute('skinIndex',new Uint8BufferAttribute(bone,4))
  g.setAttribute('skinWeight',new Float32BufferAttribute(weight,4))
  g.computeVertexNormals()
  const mesh=new SkinnedMesh(g,material)
  mesh.bind(skeleton,new Matrix4())
  return mesh
}

// A cuff moves with the wrist as well as the forearm. Match the skin's
// hand/wrist and wrist/sleeve blend zones without changing the body rig.
function cuffs(pattern:Pattern,skeleton:Skeleton,material:MeshStandardMaterial,rest:Matrix4[]){
  const mesh=garment([['sleeveL',pattern],['sleeveR',pattern]],skeleton,material,rest)
  const {position,skinIndex,skinWeight}=mesh.geometry.attributes
  for(let i=0;i<position.count;i++){
    // Measured section centres of the scanned sleeve at the rib and at
    // the wrist differ from the line between the elbow and palm joints.
    const x=position.getX(i),side=x<0?'L':'R',y=position.getY(i)-.009
    const end=Math.min(1,Math.max(0,(.97-y)/.05))
    position.setXYZ(i,x+Math.sign(x)*(.004+.007*end),y,position.getZ(i)-.005*end)
    const upper=y>=.945
    const back=parts.indexOf(upper?'sleeve'+side as Part:'hand'+side as Part)
    const t=Math.max(0,Math.min(1,upper?(y-.949)/.088:(.94-y)/.079))
    const blend=t*t*(3-2*t)
    skinIndex.setXYZW(i,parts.indexOf('wrist'+side as Part),back,0,0)
    skinWeight.setXYZW(i,1-blend,blend,0,0)
  }
  mesh.geometry.computeVertexNormals()
  return mesh
}

function flexibleNeck(skeleton:Skeleton,material:MeshStandardMaterial){
  const cloth=garment([['neck',gaiter]],skeleton,material)
  const {position,skinIndex,skinWeight}=cloth.geometry.attributes
  const base=parts.indexOf('thorax'),mid=parts.indexOf('neck'),top=parts.indexOf('head')
  for(let i=0;i<position.count;i++){
    const t=Math.max(0,Math.min(1,(position.getY(i)-1.432)/.106))
    skinIndex.setXYZW(i,base,mid,top,0)
    skinWeight.setXYZW(i,(1-t)**2,2*t*(1-t),t*t,0)
  }
  return cloth
}

export function equipment(root:Group,rig:BodyRig,skeleton:Skeleton,fibreMap:Texture,body:BufferGeometry){
  // A sleeve may first be tried on after a frame edit. Always cut its
  // pattern in the neutral bind so a cached cuff can fit another actor.
  const rest=skeleton.boneInverses
  const detail=new MeshStandardMaterial({vertexColors:true,roughness:.66,metalness:.061})
  const textile=new MeshStandardMaterial({vertexColors:true,roughness:.81,metalness:.019})
  // The same mipmapped loops as on the moving sleeves, projected in
  // bind space. With angled yarn, the crown is legible even from above.
  textile.onBeforeCompile=shader=>{
    shader.uniforms.threads={value:fibreMap}
    shader.vertexShader='varying vec3 weavePoint;\n'+shader.vertexShader
      .replace('#include <begin_vertex>','#include <begin_vertex>\nweavePoint=position;')
    shader.fragmentShader='uniform sampler2D threads; varying vec3 weavePoint;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        vec2 bias=vec2(weavePoint.x+.82*weavePoint.z,weavePoint.y-.49*weavePoint.z);
        vec4 yarn=texture2D(threads,bias*14.5)-.5;
        diffuseColor.rgb*=1.+dot(yarn,vec4(.088,.193,.28,.184));`)
  }
  const glass=new MeshStandardMaterial({vertexColors:true,roughness:.213,metalness:.19})
  // A grazing highlight slides with the reflected eye vector, including
  // in scenes with no environment texture.
  glass.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 edgeView=normalize(vViewPosition);
      vec3 reflected=reflect(-edgeView,normal);
      float edge=pow(1.-clamp(dot(normal,edgeView),0.,1.),3.);
      float sky=smoothstep(.025,.183,reflected.y+.137*reflected.x);
      float streak=1.-smoothstep(.0,.19,abs(reflected.x+.27*reflected.y+.59));
      outgoingLight+=vec3(.093,.174,.206)*sky+vec3(.113,.185,.193)*edge;
      outgoingLight+=vec3(.163,.287,.327)*sky*streak*streak;
      #include <opaque_fragment>`)
  }
  // Both mechanisms share the same tooling. Mirror the left shell, but
  // keep each socket in the bone's own unscaled coordinates. Filament
  // owners can retain their node across changes of jacket and model.
  const outlets=[rig.sleeveL,rig.sleeveR].map((bone,index)=>{
    const outlet=new Object3D()
    outlet.name='line-outlet'
    outlet.position.set(index?.059:-.059,-.230,-.006)
    outlet.visible=false
    bone.add(outlet)
    return outlet
  })
  let spool:BufferGeometry|undefined
  function reel(side:number){
    const m=new Mesh(spool??=make(launcher),detail)
    m.scale.x=side
    return m
  }
  const slots=new Map<string,{mesh:Mesh;cut?:(yes:boolean)=>void}>()
  let active:AvatarModel='human',style:OutfitId|'track'='home',line=false,near=false,mask=false
  let styled=false
  let cover:'silk'|'visor'='silk',fitted:ReturnType<typeof silkMask>|undefined
  const covered=()=>mask&&active==='human'
  function slot(name:string,parent:Object3D,enabled:boolean,build:()=>Mesh,cut=false){
    if(styled&&(name==='team-cap'||name==='court-band'||name==='storm-hood'))enabled=false
    let kit=slots.get(name)
    if(enabled&&!kit){
      const mesh=build()
      mesh.name=name
      mesh.receiveShadow=mesh.castShadow=true;mesh.frustumCulled=false
      parent.add(mesh)
      kit={mesh,cut:cut?eyeCut(mesh):undefined}
      kit.cut?.(near)
      slots.set(name,kit)
    }
    if(kit)kit.mesh.visible=enabled
  }
  function refresh(){
    const kite=active==='kite',local=active==='custom',sport=!local&&style==='court',trail=!local&&style==='trail'
    const weave=!local&&style==='weave',school=!local&&style==='varsity',field=!local&&style==='expedition'
    const lineOn=kite||line,hooded=covered()
    for(const outlet of outlets)outlet.visible=lineOn
    slot('wrist-launcher',rig.sleeveR,lineOn,()=>reel(1))
    slot('wrist-launcher-left',rig.sleeveL,lineOn,()=>reel(-1))
    slot('belay',root,kite,()=>garment([
      ['thorax',winch],['hip',webBelt],['kneeL',guard],['kneeR',guard]
    ],skeleton,detail))
    slot('storm-hood',rig.thorax,trail&&!kite,()=>new Mesh(make(m=>hood(m,false)),detail),true)
    slot('flight-hood',rig.thorax,trail&&kite,()=>new Mesh(make(m=>hood(m,true)),detail),true)
    slot('travel',root,trail,()=>garment([
      ['spine',satchel],['thighL',m=>thighPocket(m,-1)],['thighR',m=>thighPocket(m,1)]
    ],skeleton,detail))
    slot('court-wrap',rig.sleeveL,sport&&!lineOn,()=>new Mesh(make(m=>wrist(m,true)),detail))
    slot('court-right',rig.sleeveR,sport&&!lineOn,()=>new Mesh(make(m=>wrist(m,false)),detail))
    slot('shell',rig.head,kite,()=>new Mesh(make(shell),detail),true)
    slot('visor',rig.head,kite,()=>new Mesh(make(m=>lens(m)),glass),true)
    slot('court-band',rig.head,!local&&(sport||style==='track')&&!kite&&!hooded,()=>new Mesh(make(band),detail),true)
    // The harness occupies the pack and knee sockets on the belay rig.
    // A functional line always takes precedence over a decorative cuff.
    slot('tension-rig',root,weave&&!kite,()=>garment([
      ['thorax',cableRack],['hip',harness],['shinL',m=>shinGuard(m,-1)],['shinR',m=>shinGuard(m,1)]
    ],skeleton,detail))
    slot('seal',rig.thorax,weave&&!kite&&!hooded,()=>new Mesh(make(neckSeal),detail),true)
    slot('tension-left',rig.sleeveL,weave&&!lineOn,()=>new Mesh(make(m=>clasp(m,-1)),detail))
    slot('tension-right',rig.sleeveR,weave&&!lineOn,()=>new Mesh(make(m=>clasp(m,1)),detail))
    slot('team-cap',rig.head,school&&!kite&&!hooded,()=>new Mesh(make(teamCap),textile),true)
    slot('knit-collar',rig.thorax,school&&!kite&&!hooded,()=>new Mesh(make(ribCollar),textile),true)
    slot('knit-left',rig.sleeveL,school&&!lineOn,()=>new Mesh(make(ribCuff),detail))
    slot('knit-right',rig.sleeveR,school&&!lineOn,()=>new Mesh(make(ribCuff),detail))
    slot('field-pack',rig.thorax,field&&!kite,()=>new Mesh(make(m=>{rucksack(m);frontPockets(m)}),textile))
    slot('field-scarf',rig.thorax,field&&!kite,()=>new Mesh(make(scarf),textile),true)
    slot('rolled-sleeves',root,field,()=>garment([
      ['sleeveL',rollCuff],['sleeveR',rollCuff]
    ],skeleton,detail,rest))
    const oxford=active==='human'&&style==='scholar',camp=active==='human'&&style==='kapok'
    const fleece=active==='human'&&style==='mist'
    slot('oxford-collar',rig.thorax,oxford&&!hooded,()=>new Mesh(make(shirtCollar),textile),true)
    slot('oxford-cuffs',root,oxford&&!lineOn,()=>cuffs(oxfordCuff,skeleton,textile,rest))
    slot('camp-collar',rig.thorax,camp&&!hooded,()=>new Mesh(make(m=>shirtCollar(m,true)),textile),true)
    slot('canvas-sling',rig.thorax,camp,()=>new Mesh(make(sling),textile),true)
    slot('fleece-hood',rig.thorax,fleece&&!hooded,()=>new Mesh(make(fleeceHood),textile),true)
    slot('fleece-cuffs',root,fleece&&!lineOn,()=>cuffs(fleeceCuff,skeleton,textile,rest))
    const open=active==='human'&&!hooded
    slot('sprig-collar',rig.thorax,open&&style==='sprig',()=>new Mesh(make(sprigCollar),textile),true)
    slot('relay-collar',rig.thorax,open&&style==='relay',()=>new Mesh(make(relayCollar),textile),true)
    slot('silk-hood',rig.head,hooded&&cover==='visor',()=>new Mesh(make(hoodShell),textile),true)
    slot('silk-shield',rig.head,hooded&&cover==='visor',()=>new Mesh(make(windscreen),glass),true)
    const knit=hooded&&cover==='silk'
    const knitwear=()=>fitted??=silkMask(body,fibreMap,detail)
    slot('silk-knit',rig.head,knit,()=>knitwear().face,true)
    slot('silk-yarn',rig.head,knit,()=>knitwear().yarn,true)
    slot('silk-eyes',rig.head,knit,()=>knitwear().eyes,true)
    slot('silk-neck',root,hooded,()=>flexibleNeck(skeleton,textile),true)
    sample()
  }
  function sample(){
    if(styled||covered()||active!=='human'||(style!=='court'&&style!=='varsity'&&style!=='track'))return
    const wrap=slots.get(style==='varsity'?'team-cap':'court-band')
    if(wrap)wrap.mesh.visible=!rig.helmet.visible||rig.helmet.userData.inHand!==false
  }
  return {
    sample,
    set(model:AvatarModel,outfit:OutfitId|'track'){
      if(active===model&&style===outfit)return
      active=model;style=outfit;refresh()
    },
    setHair(value:boolean){if(styled!==value){styled=value;refresh()}},
    setLine(value:boolean){if(line!==value){line=value;refresh()}},
    covered,
    blink(amount:number){fitted?.blink(amount)},
    setMask(value:boolean,type:'silk'|'visor'='silk'){
      if(value!==mask||cover!==type){mask=value;cover=type;refresh()}
    },
    firstPerson(value:boolean){
      // The scene can keep a helmet after a rolling departure. Its host
      // sets this flag after the bone pose but before choosing a camera.
      sample()
      if(near===value)return
      near=value
      for(const {cut} of slots.values())cut?.(near)
    },
    dispose(){
      for(const {mesh} of slots.values()){
        mesh.removeFromParent()
        if(mesh.geometry!==spool)mesh.geometry.dispose()
      }
      spool?.dispose()
      for(const outlet of outlets)outlet.removeFromParent()
      slots.clear();detail.dispose();glass.dispose();textile.dispose()
      fitted?.dispose()
    }
  }
}
