// GPL-3.0-only. Build tactical display meshes from FeiYi-od's Wushan Flight.
// node bakeAircraft.cjs <directory with PR 75 export and pngjs> <engine> <fresh output directory>
const fs=require('node:fs'),path=require('node:path');
const [base,stage,out]=process.argv.slice(2).map(v=>path.resolve(v));
const T=require(stage+'/node_modules/three'),{MeshoptSimplifier:S}=require(stage+'/node_modules/meshoptimizer');
const {PNG}=require(base+'/node_modules/pngjs');
const clamp=x=>Math.max(0,Math.min(x,1));
function compress(name){
 const b=fs.readFileSync(base+'/build/'+name+'.glb'),end=20+b.readUInt32LE(12);
 const gl=JSON.parse(b.subarray(20,end)),raw=b.subarray(end+8),cache=new Map();
 function values(id){
  const a=gl.accessors[id],v=gl.bufferViews[a.bufferView],T={5121:Uint8Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}[a.componentType];
  if(v.byteStride)throw Error('Unexpected stride');
  return new T(raw.buffer,raw.byteOffset+(v.byteOffset||0)+(a.byteOffset||0),a.count*({SCALAR:1,VEC2:2,VEC3:3,VEC4:4})[a.type])
 }
 function tex(id){
  if(id==null)return;
  if(!cache.has(id)){
   const image=gl.images[gl.textures[id].source],v=gl.bufferViews[image.bufferView];
   cache.set(id,PNG.sync.read(raw.subarray(v.byteOffset,v.byteOffset+v.byteLength)))
  }
  return cache.get(id)
 }
 const groups=new Map();
 function walk(id,parent,part='body'){
  const n=gl.nodes[id],o=new T.Object3D();
  if(/^(ZDrive_(?!TailBearing)|ZFrame_Bulk|Z20_(Map|Transport|Instrument)|UHFrame|UH_(Airspeed|Collective|Stick|Altimeter|Cabin_Fur|Instru)|T53|F11_|F30_|F40_|JetFrame|F_(Gear|Tuck|Wheel|Door)_|F16_(Stick|Throttle|Airspeed|Altimeter|Instruments))/.test(n.name))return;
  if(n.matrix)o.matrix.fromArray(n.matrix);else{
   if(n.translation)o.position.fromArray(n.translation);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);o.updateMatrix()
  }
  const m=parent.clone().multiply(o.matrix),normal=new T.Matrix3().getNormalMatrix(m);
  if(n.name==='MainRotor'||n.name==='TailRotor')part=n.name;
  if(!groups.has(part))groups.set(part,{origin:new T.Vector3().setFromMatrixPosition(m),pos:[],nor:[],rgb:[],idx:[]});
  const g=groups.get(part);
  if(n.mesh!=null)for(const p of gl.meshes[n.mesh].primitives){
   const a=p.attributes,mat=gl.materials[p.material],prop=mat.pbrMetallicRoughness||{};
   const pos=values(a.POSITION),norm=values(a.NORMAL),col=values(a.COLOR_0),uv=a.TEXCOORD_0==null?null:values(a.TEXCOORD_0),face=values(p.indices);
   const mul=col instanceof Uint16Array?65535:col instanceof Uint8Array?255:1;
   const factor=prop.baseColorFactor||[1,1,1],diff=tex(prop.baseColorTexture?.index),glass=/window|glass|transpar|glazing|canopy glazing/i.test(mat.name)||mat.alphaMode==='BLEND';
   const v=new T.Vector3(),first=g.pos.length/3;
   for(let i=0;i<pos.length/3;i++){
    v.fromArray(pos,i*3).applyMatrix4(m).sub(g.origin);g.pos.push(v.x,v.y,v.z);
    v.fromArray(norm,i*3).applyMatrix3(normal).normalize();g.nor.push(v.x,v.y,v.z);
    const index=diff&&uv?4*(Math.floor((uv[i*2]%1+1)%1*diff.width)+diff.width*Math.floor((uv[i*2+1]%1+1)%1*diff.height)):0;
    for(let k=0;k<3;k++){
     const srgb=clamp(factor[k]*col[4*i+k]/mul)**.4545*(diff?diff.data[index+k]/255:1);
     g.rgb.push(glass?[52,80,95][k]:Math.max(8,Math.round(Math.min(1,srgb*1.12)*255)))
    }
   }
   for(const x of face)g.idx.push(x+first)
  }
  for(const child of n.children||[])walk(child,m,part)
 }
 for(let root of gl.scenes[gl.scene||0].nodes)walk(root,new T.Matrix4());
 const blocks=[],table=[];
 for(let lod=0;lod<2;lod++)for(const [key,g] of groups){
  if(!g.idx.length)continue;
  const pos=new Float32Array(g.pos),ix=new Uint32Array(g.idx),target=(key==='body'?(lod?3200:33000):(lod?280:5300))*3;
  let idx=ix.length<=target?ix:S.simplify(ix,pos,3,target,lod?.10:.009,['Prune','Permissive'])[0];
  if(idx.length>target*1.11||new Set(idx).size>65000||lod)idx=S.simplifySloppy(ix,pos,3,null,Math.min(ix.length,target),lod?.16:.017)[0];
  if(idx.length<6)idx=ix;
  const ids=[...new Set(idx)],lut=new Uint32Array(pos.length/3);
  if(ids.length>=65535)throw Error('Too many vertices: '+ids.length);
  const packed=Buffer.alloc(ids.length*12),faces=Buffer.alloc(idx.length*2);
  ids.forEach((v,i)=>{
   lut[v]=i;for(let j=0;j<3;j++){
    packed.writeInt16LE(Math.round(pos[v*3+j]*1000),12*i+j*2);
    packed.writeInt8(Math.round(g.nor[v*3+j]*127),12*i+j+6);
    packed[12*i+j+9]=g.rgb[v*3+j]
   }
  });
  for(let i=0;i<idx.length;i++)faces.writeUInt16LE(lut[idx[i]],2*i);
  table.push([key,lod,g.origin.toArray(),ids.length,idx.length]);blocks.push(packed,faces)
 }
 const header=Buffer.from(JSON.stringify(table)),prefix=Buffer.alloc(4);prefix.writeUInt32LE(header.length);
 const bytes=Buffer.concat([prefix,header,...blocks]);
 fs.writeFileSync(out+'/'+name+'.air',bytes,{flag:'wx'});
 console.log(name,bytes.length,table.map(a=>a.at(-1)/3))
}
S.ready.then(()=>{fs.mkdirSync(out,{recursive:true});for(const n of ['Z-20','UH-1H','F-16C'])compress(n)}).catch(e=>{console.error(e);process.exitCode=1})
