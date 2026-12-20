// SPDX-License-Identifier: GPL-3.0-only
// Fit the rear platform and replace the ink on Zijing-04's 16 placards.
import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {rows} from './fare-matrix.js';
import {rearPlatform} from './rear-platform.mjs';

// Coalesce horizontal runs, extending equal runs in consecutive rows.
function artwork(){
  const n=rows.length,rects=[];
  if(!n||rows.some(s=>s.length!==n||/[^01]/.test(s)))throw Error('二维码矩阵无效');
  let last=new Map();
  for(const [y,row] of rows.entries()){
    const next=new Map();
    for(const run of row.matchAll(/1+/g)){
      const x=run.index,end=x+run[0].length,key=x+':'+end;
      const rect=last.get(key)||[x,y,end,y];
      if(!last.has(key))rects.push(rect);
      rect[3]=y+1;
      next.set(key,rect);
    }
    last=next;
  }
  const pitch=.076/(n+8); // Four blank modules on each side.
  const corners=[],triangles=[];
  for(const [l,t,r,b] of rects){
    const i=corners.length;
    for(const [x,y] of [[l,b],[r,b],[r,t],[l,t]])corners.push([(x-n/2)*pitch,(n/2-y)*pitch]);
    triangles.push(i,i+1,i+2,i,i+2,i+3);
  }
  if(!corners.length||corners.length>=65535)throw Error('二维码网格超出索引范围');
  return {corners,triangles:new Uint16Array(triangles)};
}

export function stampGLB(input){
  if(input.toString('ascii',0,4)!=='glTF'||input.readUInt32LE(4)!==2||
      input.readUInt32LE(8)!==input.length||input.toString('ascii',16,20)!=='JSON')
    throw Error('需要二进制 glTF 2.0 文件');
  const end=20+input.readUInt32LE(12);
  const g=JSON.parse(input.toString('utf8',20,end));
  // The Blender export has one uncompressed accessor per buffer view.
  if(g.buffers.length!==1||g.buffers[0].uri||input.readUInt32LE(end+4)!==0x004e4942||
      g.nodes.find(o=>o.name==='Zijing.04')?.extras?.passenger_capacity!==16||
      g.accessors.length!==g.bufferViews.length||
      g.accessors.some((a,i)=>a.bufferView!==i||a.byteOffset||a.sparse||g.bufferViews[i].byteStride))
    throw Error('需要独立、未压缩的 Zijing-04.glb');
  const bin=input.subarray(end+8);
  const parts=g.bufferViews.map(v=>bin.subarray(v.byteOffset||0,(v.byteOffset||0)+v.byteLength));
  const {corners,triangles}=artwork(),normals=new Map(),plates=new Set();
  for(let seat=1;seat<=16;seat++){
    const name='Fare.QR'+String(seat).padStart(2,'0')+'.fare_ink';
    const node=g.nodes.find(o=>o.name===name);
    const p=node&&g.meshes[node.mesh].primitives[0];
    if(!p||p.indices==null||Object.keys(p.attributes).length!==2)throw Error('缺少付款贴网格 '+name);
    const {POSITION:pos,NORMAL:normal}=p.attributes,a=g.accessors[pos];
    // Stabilise scanner-centre coordinates across repeated float32 exports.
    const [x,y,z]=a.min.map((lo,i)=>Math.round((lo+a.max[i])*5e5)/1e6);
    const flat=seat===1,side=seat>=14?1:-1;
    const face=flat?0:side;
    if(!normals.has(face)){
      const direction=flat?[0,1,0]:[0,0,side];
      normals.set(face,new Float32Array(corners.flatMap(()=>direction)));
    }
    const xyz=new Float32Array(corners.flatMap(([u,v])=>
      flat?[x-u,y,z+v]:[x+side*u,y+v,z]));
    a.min=[Infinity,Infinity,Infinity];a.max=[-Infinity,-Infinity,-Infinity];
    xyz.forEach((v,i)=>{
      const k=i%3;
      a.min[k]=Math.min(a.min[k],v);a.max[k]=Math.max(a.max[k],v);
    });
    a.count=g.accessors[normal].count=corners.length;
    Object.assign(g.accessors[p.indices],{count:triangles.length,componentType:5123});
    parts[pos]=xyz;
    parts[normal]=normals.get(face);
    parts[p.indices]=triangles;
    plates.add(p);
  }
  // Index accessors can be shared between Blender objects. Never replace
  // one if this particular export also uses it outside the placards.
  for(const mesh of g.meshes)for(const p of mesh.primitives){
    if(plates.has(p))continue;
    for(const i of [p.indices,...Object.values(p.attributes)])
      if(i!=null&&!Buffer.isBuffer(parts[i]))throw Error('付款贴与车体共享几何数据');
  }
  rearPlatform(g,parts);
  // Repack rather than append. Reuse the triangle and normal byte ranges
  // while keeping every node, mesh, accessor and material index stable.
  const offsets=new Map(),chunks=[];
  let size=0;
  for(const [i,data] of parts.entries()){
    if(!offsets.has(data)){
      offsets.set(data,size);
      chunks.push(Buffer.from(data.buffer,data.byteOffset,data.byteLength));
      size+=data.byteLength;
      if(size%4){const pad=4-size%4;chunks.push(Buffer.alloc(pad));size+=pad}
    }
    Object.assign(g.bufferViews[i],{byteLength:data.byteLength,byteOffset:offsets.get(data)});
  }
  g.buffers[0].byteLength=size;
  const json=Buffer.from(JSON.stringify(g)),length=(json.length+3)&~3;
  const header=Buffer.alloc(28+length,32);
  input.copy(header,0,0,20);
  header.writeUInt32LE(header.length+size,8);
  header.writeUInt32LE(length,12);
  json.copy(header,20);
  header.writeUInt32LE(size,20+length);
  header.writeUInt32LE(0x004e4942,24+length);
  return Buffer.concat([header,...chunks]);
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const [src,dest]=process.argv.slice(2);
  if(!src||!dest)throw Error('用法：node stamp-glb.mjs <Zijing-04.glb> <新文件.glb>');
  const bytes=stampGLB(readFileSync(src));
  writeFileSync(dest,bytes,{flag:'wx'});
  console.log(dest,bytes.length);
}
