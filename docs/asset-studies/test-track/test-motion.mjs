// SPDX-License-Identifier: GPL-3.0-only
// Sample the actual Wushan skin against closed vertical sections of the GLB.
// No browser, textures, per-triangle physics or saved motion capture required.
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {Group,Vector3} from 'three';
import {brace} from './support.js';
import {fitCabin} from './entrances.js';
import {makeBoarder} from './boarding.js';
import {motion} from './drive.js';

const here=dirname(fileURLToPath(import.meta.url));
const engine=resolve(process.env.WUSHAN_ENGINE||resolve(here,'../../../engine'));
const bytes=readFileSync(process.argv[2]);
const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)));
const nodes=new Map();
for(const item of json.nodes){
  const obj=new Group();
  obj.position.fromArray(item.translation||[0,0,0]);
  obj.userData=item.extras||{};
  nodes.set(item.name,obj);
}
const node=name=>nodes.get(name);
for(const item of json.nodes)for(const i of item.children||[])node(item.name).add(node(json.nodes[i].name));
const source=await build({entryPoints:[resolve(engine,'src/view/avatar.ts')],platform:'node',format:'esm',
  alias:{'three':resolve(here,'node_modules/three/build/three.module.js')},bundle:true,write:false});
const {createAvatar}=await import('data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].contents).toString('base64'));
const model=gunzipSync(readFileSync(resolve(engine,'public/models/player.bin.gz')));
const avatar=createAvatar(Uint8Array.from(model).buffer),bus=node('Zijing.04');
const skin=avatar.root.children.find(o=>o.isSkinnedMesh);
const board=makeBoarder(bus,node);
bus.add(avatar.root);
const cell=.005,index=x=>Math.floor(x/cell),key=(x,z)=>x*4096+z;
const planes=new Map();
function data(i){
  const a=json.accessors[i],view=json.bufferViews[a.bufferView];
  const T={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}[a.componentType];
  assert(T&&!view.byteStride);
  return new T(bytes.buffer,bytes.byteOffset+28+bytes.readUInt32LE(12)+(view.byteOffset||0)+(a.byteOffset||0),
    a.count*(a.type==='VEC3'?3:1));
}

function project(p,a,b,c,hits){
  const x=p[a],y=p[a+1],z=p[a+2];
  const dx=p[b]-x,dy=p[b+1]-y,dz=p[b+2]-z;
  const ex=p[c]-x,ey=p[c+1]-y,ez=p[c+2]-z;
  const det=dx*ez-dz*ex;
  if(Math.abs(det)<1e-10)return;
  for(let i=index(x+Math.min(dx,ex,0));i<=index(x+Math.max(dx,ex,0));i++){
    for(let j=index(z+Math.min(dz,ez,0));j<=index(z+Math.max(dz,ez,0));j++){
      const u=(i+.5013)*cell-x,v=(j+.4993)*cell-z;
      const s=(u*ez-v*ex)/det,t=(dx*v-dz*u)/det;
      if(s<0||t<0||s+t>1)continue;
      const k=key(i,j);
      if(!hits.has(k))hits.set(k,[]);
      hits.get(k).push(y+dy*s+ey*t);
    }
  }
}

const solid=/^(Benches\.(Backrests|GrabRail|Cushions|Stanchions|Lockers|Pan\.|BackMount)|Canopy\.(Header|Moulding|Valance|Luminaire)|CentrePost|ArchPanel|InnerWheelhouse|LadderPillars|Pillar\.(Knee|Spacer)|UpperPillar|Fare\.(Rail|Case)|Cab\.(Dashboard|Bulkhead|FireBottle)|Mirror\.(Arm|Housing)|Safety\.(Rail|Hooks)|Quarterlight\.(Frame|Channel)|RainRoll\..*roll|Windscreen\.Frame|EntryFloor|Footwell)/;
for(const item of json.nodes){
  if(item.mesh==null||!solid.test(item.name))continue;
  const hits=new Map();
  for(const primitive of json.meshes[item.mesh].primitives){
    const p=data(primitive.attributes.POSITION).slice(),tri=data(primitive.indices);
    fitCabin(item.name,p);
    if(item.translation)for(let j=0;j<p.length;j++)p[j]+=item.translation[j%3];
    for(let i=0;i<tri.length;i+=3)project(p,3*tri[i],3*tri[i+1],3*tri[i+2],hits);
  }
  for(const [k,ys] of hits){
    if(ys.length%2)continue; // open surfaces cannot define solid intervals
    ys.sort((a,b)=>a-b);
    if(!planes.has(k))planes.set(k,[]);
    for(let i=0;i<ys.length;i+=2)planes.get(k).push([item.name,ys[i],ys[i+1]]);
  }
}
assert(planes.size>10000&&skin,'missing body or vehicle');
const v=new Vector3(),up=1/60,stepCount=Math.round(motion.boarding/up);
let peak=0,checks=0;
const contacts=new Map();
for(const out of [false,true])for(const number of [1,2,4,6,8,10,11,13]){
  const seat=node('Seat.'+String(number).padStart(2,'0'));
  const prev=new Map();
  for(let frame=0;frame<=stepCount;frame++){
    const t=(out?stepCount-frame:frame)/stepCount;
    board(avatar,seat,t,up,checks*up,out,x=>x< -1.34?.115:0);
    brace(avatar,seat,t,out);
    avatar.root.updateMatrixWorld(true);
    for(const joint of ['hip','head','handL','handR','elbowL','elbowR','footL','footR']){
      const p=avatar.rig[joint].getWorldPosition(new Vector3());
      const distance=prev.has(joint)?p.distanceTo(prev.get(joint)):0;
      assert(distance<.11,'pose jump '+[number,out,t,joint,distance]);
      prev.set(joint,p);
    }
    checks++;
    if(!process.argv.includes('--dense')&&frame%3!==0&&frame!==stepCount)continue;
    const count=new Map();
    for(let i=0;i<skin.geometry.attributes.position.count;i++){
      skin.getVertexPosition(i,v).applyMatrix4(skin.matrixWorld);
      const spans=planes.get(key(index(v.x),index(v.z)));
      if(!spans)continue;
      for(const [name,lo,hi] of spans){
        if(v.y<=lo||v.y>=hi)continue;
        const hits=(count.get(name)||0)+1;
        count.set(name,hits);
        const prior=contacts.get(name);
        if(!prior||hits>prior.hits)contacts.set(name,{hits,number,out,frame});
        if(/Backrests|GrabRail|Canopy|Cushions/.test(name)){
          peak=Math.max(peak,hits);
          assert(hits<12,'check '+[number,out,frame,name,hits]);
        }
      }
    }
  }
}
avatar.dispose();
console.log('Boarding checks',checks,'peak seat/rail/roof contacts',peak);
for(const [name,info] of contacts)console.log(name,info);
