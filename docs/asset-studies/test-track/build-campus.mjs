// SPDX-License-Identifier: GPL-3.0-only
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {gzipSync, gunzipSync} from 'node:zlib';

// Use the engine's own manifest checks, terrain and geometry decoders. The
// code checkout can be sparse when the matching atlas lives in a snapshot.
async function importEngine(engine, sources) {
  const compiled=await build({
    absWorkingDir:engine, bundle:true, platform:'node', format:'cjs',
    write:false, metafile:true, external:['three'],
    stdin:{resolveDir:engine,contents:`
      export {compileAtlas, readSpatialAsset} from './src/content/compileAtlas';
      export {unpack} from './src/content/surface';
      export {checkLayout, decodeFragment} from './src/view/pageGeometry';
      export {alignJoints} from './src/view/joints';
      export {allowance, drape} from './src/view/botany/ground';
      export {pavingUnder} from './src/view/botany/paving';
      export {RoadOverlay} from './src/view/roadOverlay';
      export {default as apron} from './src/view/gateApron.json';
    `}
  });
  for(const name of Object.keys(compiled.metafile.inputs))if(name.startsWith('src/'))sources.add(name);
  const mod={exports:{}};
  new Function('module','exports','require',compiled.outputFiles[0].text)(mod,mod.exports,createRequire(import.meta.url));
  return mod.exports;
}

// The dorm GLB has a complete furnished lab and individual plant leaves.
// Retain the exterior, balcony instances and lettering without modifying
// any of their vertex, index or per-instance attributes.
function dormExterior(glb) {
  const end=20+glb.readUInt32LE(12);
  const doc=JSON.parse(glb.subarray(20,end));
  const old=glb.subarray(end+8);
  if(doc.scenes.length!==1||doc.images?.length||doc.nodes.some(n=>n.children?.length))
    throw Error('Unexpected dorm9 GLB layout');
  const nodes=doc.nodes.filter(n=>['structure','sign'].includes(n.extras?.siteZone));
  if(!nodes.length)throw Error('Missing dorm9 exterior');
  const meshes=[], accessors=[], bufferViews=[], parts=[];
  let length=0;
  function copyAccessor(i) {
    const a=doc.accessors[i], view=doc.bufferViews[a.bufferView];
    const from=view.byteOffset??0, size=view.byteLength;
    const bufferView=bufferViews.push({...view,byteOffset:length})-1;
    parts.push(old.subarray(from,from+size),Buffer.alloc((-size)&3));
    length+=(size+3)&~3;
    return accessors.push({...a,bufferView})-1;
  }
  function attributes(attrs) {
    return Object.fromEntries(Object.entries(attrs).map(([key,i])=>[key,copyAccessor(i)]));
  }
  for(const node of nodes) {
    const mesh=doc.meshes[node.mesh];
    node.mesh=meshes.push({...mesh,primitives:mesh.primitives.map(p=>({
      ...p,attributes:attributes(p.attributes),indices:copyAccessor(p.indices)
    }))})-1;
    const inst=node.extensions?.EXT_mesh_gpu_instancing;
    if(inst)inst.attributes=attributes(inst.attributes);
  }
  Object.assign(doc,{nodes,meshes,accessors,bufferViews,buffers:[{byteLength:length}]});
  doc.scenes[0].nodes=nodes.map((_,i)=>i);
  const json=Buffer.from(JSON.stringify(doc)), pad=Buffer.alloc((-json.length)&3,32);
  const head=Buffer.from(glb.subarray(0,20)), bin=Buffer.from(glb.subarray(end,end+8));
  head.writeUInt32LE(28+json.length+pad.length+length,8);
  head.writeUInt32LE(json.length+pad.length,12);
  bin.writeUInt32LE(length,0);
  return Buffer.concat([head,json,pad,bin,...parts]);
}

// Relative byte offsets, aligned for typed-array views on the client.
export async function buildCampus(engine,root=engine) {
  engine=resolve(engine); root=resolve(root);
  const sources=new Set(), chunks=[];
  let size=0;
  function store(bytes) {
    const b=Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const at=size,pad=(-b.length)&3;
    chunks.push(b,Buffer.alloc(pad));size+=b.length+pad;
    return [at,b.length];
  }
  function file(name) {
    sources.add(name);
    return readFileSync(resolve(root,name));
  }
  const api=await importEngine(engine,sources);
  const manifest='content/campus/atlas.json';
  const atlas=JSON.parse(file(manifest));
  const {surface,meta}=api.compileAtlas(manifest,root);
  const {data}=api.unpack(api.readSpatialAsset(meta.geometry,root));
  for(const ref of [atlas.contact,atlas.cover,atlas.finishes,atlas.navigation,...atlas.layers,...atlas.textures])
    if(ref)sources.add('public/'+ref.path);
  const storage=atlas.geometry.storage;
  for(const ref of storage?[storage.base,storage.revision]:[atlas.geometry]) {
    const count=Math.ceil(ref.bytes/8388608);
    for(let i=0;i<count;i++)sources.add('public/'+(count===1?ref.path:ref.path.replace(/\.wsp$/,'.'+String(i).padStart(3,'0')+'.wsp')));
  }
  const overlay=new api.RoadOverlay(atlas.geometry.sha256,api.apron);
  const layers=surface.layers;
  const pages=[], models=[], textures=[];
  // Keep 100 m of scenery beyond the drivable area on every side. Do not
  // truncate triangles crossing an edge, even on coarse terrain pages.
  const overlaps=(x0,z0,x1,z1)=>x1>=705&&z1>=367&&x0<=1110&&z0<=620;
  let offset=0;
  for(const [level,tx,tz,faces,x0,,z0,x1,,z1,length,hash] of meta.pages) {
    const packet=data.subarray(offset,offset+=length);
    if(!overlaps(x0,z0,x1,z1))continue;
    const {header,data:body}=api.unpack(gunzipSync(packet));
    api.checkLayout(header,body.length,faces,meta.textures.length+2);
    let cursor=0, first=0, allowance=api.allowance(faces);
    const parts=[];
    for(const [i,part] of header.entries()) {
      const [n,x,y,z,step,mat]=part;
      const decoder=api.decodeFragment(body,cursor,part);
      let next=decoder.next();
      while(!next.done)next=decoder.next();
      let {position,ink,at}=next.value;
      cursor=at;
      layers?.elevation?.adjust(hash,first,position);
      layers?.cuts?.render(hash,i,first,position);
      layers?.roadbed?.render(hash,i,first,position);
      first+=n;
      if(mat===0) {
        api.alignJoints(surface.shape.joins,position,x,y,z,step);
        layers?.fit?.render(hash,i,first-n,position,ink);
        let parents;
        if(level===0) {
          const covered=api.pavingUnder(meta,hash,i);
          const soil=api.drape(surface,position,ink,x,y,z,step,allowance,layers?.roadbed?.protect(hash,i,covered)??covered);
          allowance-=soil.added;
          ({position,ink,parents}=soil);
        }
        const fit=overlay.fit(hash,i,part,position,ink,parents);
        if(fit)({position,ink}=fit);
      }
      // Pack each face once. Ink is a constant sRGB pigment plus a surface
      // class, or three independent UV pairs for the campus sign atlases.
      const paint=mat>=2?new Uint16Array(position.length/9*6):new Uint8Array(position.length/9*4);
      let kept=0;
      for(let a=0,k=0;a<position.length;a+=9,k+=12) {
        const ax=position[a],bx=position[a+3],cx=position[a+6];
        const az=position[a+2],bz=position[a+5],cz=position[a+8];
        if(!overlaps(x+Math.min(ax,bx,cx)*step,z+Math.min(az,bz,cz)*step,
          x+Math.max(ax,bx,cx)*step,z+Math.max(az,bz,cz)*step))continue;
        if(kept*9!==a)position.copyWithin(kept*9,a,a+9);
        if(mat>=2) {
          for(let j=0;j<3;j++)for(let axis=0;axis<2;axis++)
            paint[kept*6+j*2+axis]=Math.round(ink[k+4*j+axis]*65535);
        }else paint.set(ink.subarray(k,k+4),kept*4);
        kept++;
      }
      if(kept)parts.push([x,y,z,step,mat,store(position.subarray(0,kept*9)),store(paint.subarray(0,kept*(mat>=2?6:4)))]);
    }
    if(parts.length)pages.push({name:'campus.'+[level,tx,tz].join('.'),parts});
  }
  // Most glyphs in this district are actual GLB geometry. Only carry a
  // full-campus label atlas if one of its labels is visible in this cut.
  const used=new Set(pages.flatMap(page=>page.parts.map(p=>p[4])));
  for(const [i,texture] of meta.textures.entries())
    textures.push(used.has(i+2)?store(gunzipSync(file('public/'+texture.path))):null);
  const trees=[];
  for(let i=0;i<surface.trees.length;i+=6) {
    const [x,y,z,r,h,code]=surface.trees.subarray(i,i+6);
    if(overlaps(x,z,x,z))trees.push([i,x,y,z,r,h,code]);
  }
  for(const [pack,assets] of [['shuttle76',['s76taishan']],['dorm9',['dorm9']],['taishan',['tsnorth','eastpool']]]) {
    const spec=JSON.parse(file('content/packs/campus.'+pack+'.json'));
    for(const asset of assets) {
      const {id,p,yaw=0}=spec.entities.find(e=>e.view?.asset===asset);
      const glb=gunzipSync(file('public/'+spec.models[asset]));
      models.push({id,p,yaw,span:store(asset==='dorm9'?dormExterior(glb):glb)});
    }
  }
  const grid={x:795,z:457,step:.5,cols:451,rows:147};
  const heights=new Int16Array(grid.rows*grid.cols);
  for(let j=0,k=0;j<grid.rows;j++)for(let i=0;i<grid.cols;i++,k++) {
    const mm=Math.round(surface.roadHeight(grid.x+i*grid.step,grid.z+j*grid.step)*1000);
    if(!Number.isFinite(mm)||Math.abs(mm)>32767)throw Error('Invalid road sample');
    heights[k]=mm;
  }
  grid.span=store(heights);
  const json=Buffer.from(JSON.stringify({grid,pages,textures,models,trees}));
  const header=Buffer.alloc(4+json.length+((-json.length)&3),32);
  header.writeUInt32LE(header.length-4);json.copy(header,4);
  const result=gzipSync(Buffer.concat([header,...chunks]),{level:9});
  return {data:result,sources:[...sources].sort()};
}
