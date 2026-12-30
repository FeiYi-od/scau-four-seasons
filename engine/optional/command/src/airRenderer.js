import * as T from 'three';
import {airMeshes} from './aviation.js';
import {assetURL} from './assets.js';

const TAU=2*Math.PI;
const color=new Float32Array(Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4));
const up=new T.Vector3(0,1,0),side=new T.Vector3(0,0,1);
const canted=new T.Vector3(0,Math.sin(Math.PI/10),Math.cos(Math.PI/10));
function unpack(bytes,mat){
 const stream=new DataView(bytes),len=stream.getUint32(0,true);
 if(len>4096||len+4>bytes.byteLength)throw Error('无效航空模型');
 const table=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,4,len)));
 const root=new T.Group(),levels=[new T.Group(),new T.Group()];
 root.add(...levels);
 let at=len+4;
 for(const [name,lod,pivot,n,m] of table){
  if(!(n>0&&n<65536&&m>0&&m%3===0&&at+n*12+m*2<=bytes.byteLength&&levels[lod]))throw Error('航空模型长度不符');
  const geometry=new T.BufferGeometry(),xyz=new Float32Array(3*n),normal=new Int8Array(3*n),rgb=new Float32Array(3*n);
  const indices=new Uint16Array(m);
  for(let i=0;i<n;i++,at+=12){
   for(let j=0;j<3;j++){
    xyz[3*i+j]=stream.getInt16(at+2*j,true)*.001;
    normal[3*i+j]=stream.getInt8(at+6+j);
    rgb[3*i+j]=color[stream.getUint8(at+9+j)]
   }
  }
  for(let i=0;i<m;i++,at+=2)indices[i]=stream.getUint16(at,true);
  geometry.setAttribute('position',new T.BufferAttribute(xyz,3));
  geometry.setAttribute('normal',new T.BufferAttribute(normal,3,true));
  geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
  geometry.setIndex(new T.BufferAttribute(indices,1));geometry.computeBoundingSphere();
  const mesh=new T.Mesh(geometry,mat);
  mesh.name=name;mesh.position.fromArray(pivot);
  mesh.castShadow=mesh.receiveShadow=true;levels[lod].add(mesh)
 }
 if(at!==bytes.byteLength)throw Error('航空模型尾段不符');
 return root
}
// Visible enemy contacts use clones sharing geometry with the local models.
export function airRenderer(scene,cam){
 const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.19,roughness:.56,side:T.DoubleSide});
 const models=new Map(),others=new Map(),pending=new Set(),errors=[],abort=new AbortController();
 async function load(k){
  if(pending.has(k)||abort.signal.aborted)return;
  pending.add(k);
  try{
   const res=await fetch(assetURL(airMeshes[k]+'.air'),{signal:abort.signal});
   if(!res.ok)throw Error('模型载入失败 '+res.status);
   const bytes=await res.arrayBuffer();
   if(abort.signal.aborted)return;
   const model=unpack(bytes,mat);model.name=airMeshes[k];model.visible=false;
   models.set(k,model);scene.add(model)
  }catch(e){if(!abort.signal.aborted){errors.push(String(e));console.warn(e)}}
 }
 function draw(planes,clock,eye,quality){
  for(const m of models.values())m.visible=false;
  for(const m of others.values())m.visible=false;
  for(const a of planes||[]){
   if(a.mode==='down')continue;
   let root=models.get(a.k);
   if(!root){load(a.k);continue}
   if(!a.mode){
    if(!others.has(a.k)){
     const clone=root.clone();others.set(a.k,clone);scene.add(clone)
    }
    root=others.get(a.k)
   }
   root.position.set(a.x,a.y,a.z);
   const dist=eye.distanceTo(root.position);
   if(dist>Math.min(1100,cam.far+20))continue;
   root.visible=true;
   root.rotation.set(-a.bank,a.yaw-Math.PI/2,a.k===2?.02:-.0037*a.v,'YXZ');
   const close=dist<(quality==='low'?65:106);
   root.children[0].visible=close;root.children[1].visible=!close;
   for(const o of root.children[close?0:1].children){
    if(o.name==='MainRotor')o.quaternion.setFromAxisAngle(up,clock*(a.k?20:18)%TAU);
    if(o.name==='TailRotor')o.quaternion.setFromAxisAngle(a.k?side:canted,-clock*42%TAU)
   }
  }
 }
 function dispose(){
  abort.abort();
  for(const model of models.values()){model.removeFromParent();model.traverse(o=>o.geometry?.dispose())}
  for(const m of others.values())m.removeFromParent();others.clear();mat.dispose();models.clear()
 }
 return {draw,dispose,material:mat,get state(){return {loaded:models.size,errors}}}
}
