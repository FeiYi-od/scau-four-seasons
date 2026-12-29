// Generate all four surfaces from source. The joint names and measured
// landmarks follow the reference credited in the embedded glTF metadata.
import * as T from '../../../engine/node_modules/three/build/three.module.js'
import { GLTFLoader } from '../../../engine/node_modules/three/examples/jsm/loaders/GLTFLoader.js'
import { makeTiga } from '../play/src/tiga.mjs'
import { diffuserMap } from './opal.mjs'
import { encodeRGB } from './png.cjs'
import { pack } from './glb.cjs'
import { output } from './output.cjs'
import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const joints=[],jointId=new Map(),points=new Map()
function joint(name,parent,x,y,z){
  if(parent&&!points.has(parent)) throw Error(name+' references '+parent)
  if(points.has(name)) throw Error('duplicate joint '+name)
  const p=[x,y,z]
  points.set(name,p);jointId.set(name,joints.length)
  joints.push({name,parent,p})
}
function chain(parent,names,ps){
  for(let i=0;i<names.length;i++){
    joint(names[i],parent,...ps[i]); parent=names[i]
  }
}
// A neutral A-pose. Symmetry, digit chains and world-aligned joint frames
// are constructed here. Coordinates are in metres before the scene scaling.
chain(null,['hip','spineLower','spineUpper','spineChest','chestUpper','neckLower','neckUpper','head'],[
  [0,1.0305,.0386],[0,1.0782,.0043],[0,1.1587,.0107],[0,1.2251,.0037],
  [0,1.3369,-.041],[0,1.4782,-.0491],[0,1.5155,-.0333],[0,1.5559,-.0263]
])
joint('spineChest001','spineChest',0,1.2806,.0867)
joint('hip001','hip',0,1.03,-.045)
joint('CMIDF','hip',0,.947,-.002)
for(const side of [1,-1]){
  const tag=side===1?'_L':'_R'
  const limb=(parent,names,...ps)=>chain(parent,names.split(' ').map(n=>n+tag),ps.map(([x,y,z])=>[x*side,y,z]))
  limb('chestUpper','Back02',[.078,1.336,-.083])
  limb('spineChest','Back01',[.051,1.242,-.03])
  limb('spineUpper','Back',[.051,1.157,-.01])
  limb('spineLower','Back00',[.051,1.076,-.013])
  limb('chestUpper','Collar Shoulder Forearm ForearmTwist',[.0455,1.4376,-.0398],[.2103,1.3928,-.053],[.3816,1.193,-.0658],[.473,1.1065,-.0609])
  limb('Collar'+tag,'ShoulderFixB',[.1723,1.4189,-.0494])
  limb('Shoulder'+tag,'UpperArmCellulite',[.223,1.349,-.09])
  limb('Shoulder'+tag,'ShoulderTwist',[.2929,1.2954,-.0579])
  limb('Forearm'+tag,'elbow',[.36,1.198,-.086])
  limb('ForearmTwist'+tag,'Pinky1T',[.71,.876,-.157])
  const fingers=[
    [[.5737,1.017,-.0467],[.6366,.9593,-.0325],[.6592,.9339,-.0249],[.6737,.918,-.0194]],
    [[.5762,1.018,-.0574],[.6405,.9596,-.0539],[.6637,.9291,-.0507],[.6802,.9117,-.0492]],
    [[.5748,1.0173,-.0648],[.6385,.9576,-.0728],[.661,.9316,-.0825],[.6771,.9152,-.0884]],
    [[.5733,1.017,-.0721],[.6284,.9645,-.0929],[.6461,.9453,-.1068],[.6565,.933,-.116]]
  ]
  for(const [i,f] of ['Index','Mid','Ring','Pinky'].entries())
    limb('ForearmTwist'+tag,'Carpal0'+(i+1)+' '+f+'1 '+f+'2 '+f+'3',...fingers[i])
  limb('ForearmTwist'+tag,'Thumb1 Thumb2 Thumb3',[.5833,.9973,-.0316],[.5979,.9762,-.0043],[.6108,.9565,.0111])
  limb('hip','pelvis Thigh Shin Foot Foot2',[.0071,1.0093,.0151],[.1096,.9437,-.0232],[.152,.5232,-.0613],[.1816,.0903,-.0894],[.19,.053,-.056])
  limb('pelvis'+tag,'Buttock',[.036,.965,-.067])
  limb('Thigh'+tag,'ThighTwist',[.128,.781,-.029])
  joint('ThighTwist'+tag+'001','Shin'+tag,side*.139,.601,-.034)
  for(const [i,[x,z]] of [[.162,.064],[.188,.075],[.206,.068],[.222,.063],[.238,.052]].entries()){
    const f='Toe0'+(i+1)
    limb('Foot2'+tag,f+'_1 '+f+'_2',[x,.018,z],[x,.017,z+.018])
  }
}
assert.equal(joints.length,111)
function resolveBone(name){
 const k=String(name).replaceAll('.','')
 if(!jointId.has(k))throw Error('Unknown joint '+name)
 return k
}
const batches=new Map(),sources=[]
function emit(geometry,weights,material,region){
 const p=geometry.getAttribute('position')
 if(!p?.count)return
 if(!geometry.getAttribute('normal'))geometry.computeVertexNormals()
 material=material.replace(/^Tiga_HD_/,'').replace(/^Body_Multi$/,'Body')
 const skin=['Body','Armor_Silver','Armor_Gold'].includes(material)
 let anchor=''
 if(!skin){
   anchor=typeof weights==='string'?weights:Object.keys(Array.isArray(weights)?weights[0]:weights)[0]
   anchor=resolveBone(anchor)
 }
 const key=material+'@'+anchor
 if(!batches.has(key))batches.set(key,{material,skin,anchor,pieces:[],count:0,indices:0})
 const group=batches.get(key)
 if(Array.isArray(weights))assert.equal(weights.length,p.count,'weights on '+key)
 group.pieces.push({geometry,weights,region});group.count+=p.count;group.indices+=geometry.index?.count??p.count
}
for(const part of ['Head','Chest','Body','Arms']){
 const m=await import('./new'+part+'.mjs')
 await m['make'+part](T,(g,w,mat)=>emit(g,w,mat,part))
 sources.push(part)
}
console.log('Parts',sources,'bones',joints.length)
for(const [k,b] of batches)console.log(k,b.count,b.indices/3)

const doc={
 asset:{version:'2.0',generator:'Wushan field study • procedural surfaces + measured joint landmarks',extras:{reference:'User-provided image and Extrazhang study, https://blendswap.com/blend/26877, CC BY-NC 4.0. Reconstructed geometry, PBR and rig.'}},
 scene:0,scenes:[{name:'Wushan',nodes:[]}],nodes:[],skins:[],materials:[],meshes:[],buffers:[{}],bufferViews:[],accessors:[]
}
const chunks=[]
let offset=0
function bytes(a,target){
 const b=Buffer.from(a.buffer,a.byteOffset,a.byteLength)
 const i=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:b.length,...(target?{target}:{})})-1
 const padding=(-b.length)&3
 chunks.push(b,Buffer.alloc(padding));offset+=b.length+padding
 return i
}
function access(v,type,target,extras={}){
 const n={VEC2:2,VEC3:3,VEC4:4,SCALAR:1,MAT4:16}[type]
 assert(v.length%n===0)
 const componentType=v instanceof Float32Array?5126:v instanceof Uint32Array?5125:v instanceof Uint16Array?5123:5121
 return doc.accessors.push({bufferView:bytes(v,target),componentType,count:v.length/n,type,...extras})-1
}
function addNode(name,parent,data={}){
 const n=doc.nodes.push({name,...data})-1
 if(parent==null)doc.scenes[0].nodes.push(n)
 else (doc.nodes[parent].children??=[]).push(n)
 return n
}
const skinRoot=addNode('StageRig',null)
const ids=new Map(),ibm=new Float32Array(joints.length*16)
for(const [i,{name,parent,p}] of joints.entries()){
 const base=points.get(parent)??[0,0,0]
 ids.set(name,addNode(name,parent?ids.get(parent):skinRoot,{translation:p.map((v,j)=>v-base[j])}))
 new T.Matrix4().makeTranslation(-p[0],-p[1],-p[2]).toArray(ibm,i*16)
}
doc.skins.push({name:'Stage skeleton',joints:[...ids.values()],skeleton:ids.get('hip'),inverseBindMatrices:access(ibm,'MAT4')})
const clamp=t=>Math.max(0,Math.min(1,t))
const srgb=t=>Math.round(255*clamp(t<.0031308?12.92*t:1.055*t**(1/2.4)-.055))
async function pigments(){
 // Linear pigment triangle with margins around each corner, for the runtime
 // colour switch as well as baked variants. No source texture is imported.
 const side=4096,step=2
 const map=Buffer.allocUnsafe(side*side*3)
 for(let y=0;y<side;y+=step){
   const row=map.subarray(y*side*3,(y+1)*side*3)
   const v=clamp(((y+step/2)/side-.25)*2)
   for(let x=0;x<side;x+=step){
     const a=clamp(((x+step/2)/side-.25)*2),p=1/Math.max(a+v,1)
     const r=srgb(.72+(.08*a-.626*v)*p),g=srgb(.74-(.738*a+.728*v)*p),b=srgb(.76+(-.758*a+.047*v)*p)
     for(let i=3*x;i<3*(x+step);i+=3){row[i]=r;row[i+1]=g;row[i+2]=b}
   }
   for(let j=1;j<step;j++)map.set(row,(y+j)*side*3)
 }
 const png=encodeRGB(map,side,side,5)
 doc.images=[{name:'Three pigments • 4096',mimeType:'image/png',bufferView:bytes(png)}]
 doc.samplers=[{magFilter:9729,minFilter:9729,wrapS:33071,wrapT:33071}]
 doc.textures=[{source:0,sampler:0}]
}
// Bake the two diffuser patterns into the deliverable. No texture lookup
// is needed for the controller to change the lamp hue or cut the power.
const covers=new Map()
if(batches.has('Body@')){
  await pigments()
  for(const key of ['Eye_Glow','Timer_Glow']){
    const png=diffuserMap(key==='Eye_Glow')
    const image=doc.images.push({name:key+' · diffuser',mimeType:'image/png',bufferView:bytes(png)})-1
    covers.set(key,doc.textures.push({sampler:0,source:image})-1)
  }
}
const specs={
 Body:[[1,1,1],.035,.441],
 Mask_Silver:[[.791,.804,.839],.538,.409],
 Armor_Silver:[[.834,.845,.871],.497,.416],Armor_Gold:[[.725,.477,.198],.565,.422],
 Timer_Ring:[[.814,.842,.894],.66,.294],Timer_Glow:[[.006,.047,.145],.083,.131,[.023,.585,.99]],
 Eye_Glow:[[.136,.085,.039],.036,.186,[1,.902,.742]],Eye_Core:[[.022,.015,.013],.12,.37],
 Edge:[[.09,.105,.126],.64,.39],Crystal:[[.735,.704,.674],.72,.165]
}
const materialIds=new Map()
function mat(k){
 if(materialIds.has(k))return materialIds.get(k)
 const [base,metallicFactor,roughnessFactor,emissiveFactor]=specs[k]??[[1,1,1],.35,.325]
 const p={baseColorFactor:[...base,1],metallicFactor,roughnessFactor}
 if(k==='Body')p.baseColorTexture={index:0}
 const index=doc.materials.push({name:'Tiga_HD_'+(k==='Body'?'Body_Multi':k),pbrMetallicRoughness:p,emissiveFactor,doubleSided:true})-1
 // A satin lacquer over the aluminium pigment. The clear film is a second,
 // much weaker lobe, so raking light doesn't turn the whole face to chrome.
 if(k==='Mask_Silver'){
   doc.extensionsUsed=[...new Set([...(doc.extensionsUsed||[]),'KHR_materials_clearcoat'])]
   doc.materials[index].extensions={KHR_materials_clearcoat:{clearcoatFactor:.184,clearcoatRoughnessFactor:.304}}
 }
 if(covers.has(k)){
   doc.materials[index].emissiveTexture={index:covers.get(k)}
   doc.extensionsUsed=[...new Set([...(doc.extensionsUsed||[]),'KHR_materials_emissive_strength'])]
   doc.materials[index].extensions={KHR_materials_emissive_strength:{emissiveStrength:k==='Eye_Glow'?2.62:4.2}}
 }
 materialIds.set(k,index);return index
}
const shownNames=new Map()
// Resolve the supplied linear pigment vector as silver/red/violet coverage
// and an independent local occlusion term. Keep the latter as vertex colour
// so that recolouring always preserves creases on the boots and gloves.
const pigmentBasis=new T.Matrix3().set(.72,.8,.094,.74,.002,.012,.76,.002,.807).invert()
const tint=new T.Vector3()
// Approximate the soft occlusion from the two raised strips and the timer.
// Query the actual assembled flange, in bind-pose metres, before any rebasing.
// Use only the fixed tunic, never bake the proximity into a moving arm.
function trimContact() {
 const cell=.019, bins=new Map(), key=(x,y,z)=>x+128*y+16384*z
 const ix=v=>Math.floor(v/cell)
 for (const {material,pieces} of batches.values()){
   if(!['Armor_Silver','Timer_Ring'].includes(material))continue
   for(const {geometry} of pieces) {
     const p=geometry.attributes.position
     for(let k=0;k<p.count;k+=2){
       const x=p.getX(k),y=p.getY(k),z=p.getZ(k)
       const id=key(ix(x),ix(y),ix(z))
       if(!bins.has(id))bins.set(id,[])
       bins.get(id).push(x,y,z)
     }
   }
 }
 const indices=[]
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(let l=-1;l<=1;l++)indices.push(key(i,j,l))
 return (x,y,z)=>{
   if(y<1.235||y>1.50||Math.abs(x)>.215)return 1
   let nearest=cell*cell
   const id=key(ix(x),ix(y),ix(z))
   for(const di of indices){
     const b=bins.get(id+di)
     if(b)for(let a=0;a<b.length;a+=3){
       const d=(b[a]-x)**2+(b[a+1]-y)**2+(b[a+2]-z)**2
       if(d<nearest)nearest=d
     }
   }
   const t=Math.sqrt(nearest)/cell
   return 1-.345*(1-t*t*(3-2*t))**2
 }
}
const trimVisibility=trimContact()
// Keep the sleeve against the upper ribs. The rotating deltoid picks up
// the motion gradually, outside the hard edge of the chest trim.
function falloff(a,b,x){
 const t=clamp((x-a)/(b-a))
 return t*t*(3-2*t)
}
function sleeve(y,x,src){
 const t=falloff(.280,.215,Math.abs(x))*falloff(1.270,1.330,y)
 if(t<.00001)return src
 const w=falloff(1.272,1.417,y),n=falloff(1.417,1.49,y)
 const out={spineChest:t*(1-w),chestUpper:t*(w-n),neckLower:t*n}
 const arm=typeof src==='string'?{[src]:1}:src
 for(const [b,v] of Object.entries(arm))out[b]=(out[b]||0)+v*(1-t)
 return out
}
function assemble(group){
 const {material,skin,anchor,pieces,count}=group
 const base=skin?[0,0,0]:points.get(anchor)
 const P=new Float32Array(count*3),N=new Float32Array(count*3),UV=new Float32Array(count*2)
 const C=new Uint8Array(count*4);C.fill(255)
 const J=new Uint8Array(count*4),W=new Float32Array(count*4)
 const Ind=count<65535?Uint16Array:Uint32Array,I=new Ind(group.indices)
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 let start=0,k=0
 for(const {geometry:g,weights,region} of pieces){
  const {position:p,normal:n,color,ink,uv}=g.attributes
  const rgb=ink??color
  for(let i=0;i<p.count;i++){
   const j=i+start
   let norm=0
   for(let l=0;l<3;l++){
    const a=P[3*j+l]=Math.fround(p.getComponent(i,l)-base[l]),b=N[3*j+l]=n.getComponent(i,l)
    if(!Number.isFinite(a+b))throw Error(material+' contains invalid position or normal on '+i)
    norm+=b*b
    min[l]=Math.min(min[l],a);max[l]=Math.max(max[l],a)
    if(material!=='Body'&&rgb)C[j*4+l]=Math.round(255*clamp(rgb.getComponent(i,l)))
   }
   if(norm<1e-20)N[3*j+1]=1
   else if(Math.abs(norm-1)>1e-6)for(let l=0;l<3;l++)N[j*3+l]/=Math.sqrt(norm)
   if(material==='Body'){
     if(rgb)tint.fromBufferAttribute(rgb,i).applyMatrix3(pigmentBasis)
     else tint.set(1,0,0)
     const a=Math.max(0,tint.y),v=Math.max(0,tint.z)
     const g=Math.max(.0001,Math.max(0,tint.x)+a+v)
     UV[j*2]=.25+.5*a/g;UV[j*2+1]=.25+.5*v/g
     const contact=region==='Body'?trimVisibility(p.getX(i),p.getY(i),p.getZ(i)):1
     C[j*4]=C[j*4+1]=C[j*4+2]=Math.round(255*clamp(g)*contact)
   }else{
     UV[j*2]=uv?.getX(i)??(.5+.5*p.getX(i)+.21*p.getZ(i))
     UV[j*2+1]=uv?.getY(i)??(.5*p.getY(i)+.16*p.getZ(i))
   }
   if(skin){
    const rawWeight=Array.isArray(weights)?weights[i]:weights
    const w=region==='Arms'?sleeve(p.getY(i),p.getX(i),rawWeight):rawWeight
    if(!w)throw Error('No weight for '+material+' vertex '+i)
    if(typeof w==='string'){J[4*j]=jointId.get(resolveBone(w));W[4*j]=1}
    else {
     const pairs=Object.entries(w).filter(([,t])=>t>0).sort((a,b)=>b[1]-a[1]).slice(0,4)
     const sum=pairs.reduce((s,[,v])=>s+v,0)
     if(!Number.isFinite(sum)||sum<=0)throw Error('Empty skin influences '+material+' vertex '+i)
     for(let l=0;l<pairs.length;l++){
       J[j*4+l]=jointId.get(resolveBone(pairs[l][0]))
       W[j*4+l]=pairs[l][1]/sum
     }
    }
   }
  }
  for(let j=0,len=g.index?.count??p.count;j<len;j++){
    const id=g.index?g.index.getX(j):j
    if(!(id>=0&&id<p.count))throw Error(material+' invalid index '+id)
    I[k++]=start+id
  }
  start+=p.count
 }
 assert.equal(k,I.length);assert.equal(k%3,0)
 const attrs={
  POSITION:access(P,'VEC3',34962,{min,max}),
  NORMAL:access(N,'VEC3',34962),
  TEXCOORD_0:access(UV,'VEC2',34962)
 }
 attrs.COLOR_0=access(C,'VEC4',34962,{normalized:true})
 if(skin){
   attrs.JOINTS_0=access(J,'VEC4',34962)
   attrs.WEIGHTS_0=access(W,'VEC4',34962)
 }
 const name=({Eye_Glow:'TigaEyes',Timer_Glow:'TigaEnergy',Timer_Ring:'TigaEnergyContainer',Body:'TigaBody'})[material]??'Stage_'+material
 const ordinal=shownNames.get(name)??0
 shownNames.set(name,ordinal+1)
 const mesh=doc.meshes.push({name,primitives:[{attributes:attrs,indices:access(I,'SCALAR',34963),material:mat(material)}]})-1
 addNode(ordinal?name+'_'+anchor:name,skin?null:ids.get(anchor),{mesh,...(skin?{skin:0}:{})})
}
for(const g of batches.values())assemble(g)

doc.buffers[0].byteLength=offset
const raw=Buffer.concat(chunks,offset),glb=pack(doc,raw)
const test=structuredClone(doc)
for(const m of test.materials){delete m.pbrMetallicRoughness.baseColorTexture;delete m.emissiveTexture}
delete test.images;delete test.textures;delete test.samplers
const {scene}=await new GLTFLoader().parseAsync(pack(test,raw).buffer,'')
scene.updateMatrixWorld(true)
const bounds=scene=>new T.Box3().setFromObject(scene,true)
const size=bounds(scene)
console.log('Bounding box',size.min.toArray(),size.max.toArray(),'GLB',glb.length)
assert.ok(size.max.y>0&&size.max.y<2)
{
  const rig=makeTiga(T,scene)
  for(const params of [{},{shiftTime:.7},{walk:1,phase:Math.PI/2},{air:1}]){
    rig.pose(params);rig.root.updateMatrixWorld(true)
    const box=bounds(rig.root),h=box.max.y-box.min.y
    console.log('Height',params,h,box.min.y)
    if(!Object.keys(params).length)assert.ok(Math.abs(h-53)<.001)
    assert.ok(h>36&&h<72)
  }
}
writeFileSync(output('new.glb'),glb)
