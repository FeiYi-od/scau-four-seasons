// Original host InstancedMesh pairs own all tree positions, LOD selection and culling.
// Never append a second tree, mutate instance attributes or replace a host material.
import * as T from 'three';
import {templates} from './groveData.js';
const V=T.Vector3;
const triangleCount=g=>g.index.count/3;
const geometryBytes=g=>g.index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);

function geometry(name,positions,colors,indices,normals,uv){
 const g=new T.BufferGeometry();
 g.name='EZ-Tree · '+name;
 g.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 g.setIndex(indices);
 if(normals)g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
 else g.computeVertexNormals();
 g.computeBoundingSphere();return g
}

// Keep exactly the host's middle/far leaf layers, including seasonal UVs. Only
// the old local sprays are removed. Distance fades are applied by both existing
// colour and depth shaders, at the same radii as their other species.
function core(original){
 const {position,normal,color,uv}=original.attributes;
 const out={p:[],n:[],c:[],uv:[],i:[]};
 const remap=new Int32Array(position.count).fill(-1);
 for(let i=0;i<position.count;i++){
  if(color.getZ(i)<.5)continue;
  remap[i]=out.p.length/3;
  out.p.push(position.getX(i),position.getY(i),position.getZ(i));
  out.n.push(normal.getX(i),normal.getY(i),normal.getZ(i));
  out.c.push(color.getX(i),color.getY(i),color.getZ(i));out.uv.push(uv.getX(i),uv.getY(i))
 }
 const indices=original.index.array;
 for(let i=0;i<indices.length;i+=3){
  const a=remap[indices[i]],b=remap[indices[i+1]],c=remap[indices[i+2]];
  if(a>=0&&b>=0&&c>=0)out.i.push(a,b,c)
 }
 return out
}
// Re-anchor the inherited core sprays to the closest new branch. The outer
// half of each fan stays put so it still meets the middle band's silhouette.
function seat(out,stems,limit,floor){
 const root=new V(),joint=new V(),test=new V(),delta=new V();
 for(let i=0;i<limit;i+=18){
  root.fromArray(out.p,i+3);
  let best=Infinity;
  for(const line of stems){
   line.closestPointToPoint(root,true,test);
   if(test.y<floor)continue;
   const d=test.distanceToSquared(root);
   if(d<best){joint.copy(test);best=d}
  }
  if(best<.0001||!Number.isFinite(best))continue;
  delta.subVectors(joint,root);
  for(let j=0;j<3;j++){
   const blend=j===1?1:.63;
   out.p[i+3*j]+=delta.x*blend;
   out.p[i+3*j+1]=Math.max(floor,out.p[i+3*j+1]+delta.y*blend);
   out.p[i+3*j+2]+=delta.z*blend
  }
 }
}
function rebuild(name,hostLeaves){
 const {data,floor,top,spread}=templates[name];
 // Host compact mode has half as many terminal sprays per fork. Read this
 // from the source mesh so the cap follows its real budget, including mobile.
 const compact=triangleCount(hostLeaves)<500;
 const d=atob(data);
 let cursor=0;
 const byte=()=>d.charCodeAt(cursor++);
 const coord=()=>((byte()|byte()<<8)<<16>>16)/2500;
 const point=()=>new V(coord(),coord(),coord());
 const bark=new T.Color(name==='banyan'?0x776855:name==='flower'?0x785c49:0x695745);
 const pos=[],col=[],idx=[],stems=[];
 const branches=byte();
 for(let k=0;k<branches;k++){
  const n=byte(),m=byte(),offset=pos.length/3;
  // EZ-Tree gives continuation leaders the same rings as its entire trunk.
  // Retain their endpoints and sample alternate rings for those short spans.
  const stride=(k>0&&m===8||compact&&m===2)?2:1;
  let prev;
  for(let i=0;i<=m;i++){
   const centre=new V();
   if(i%stride){cursor+=6*n;continue}
   for(let j=0;j<n;j++){
    const p=point();centre.add(p);
    const gain=(.91+.093*Math.cos(4*j+1.17*k)+.043*Math.sin(3*i+j))*(p.y<.27?.73:1);
    pos.push(p.x,p.y,p.z);col.push(bark.r*gain,bark.g*gain,bark.b*gain);
    if(i<m){
     const row=offset+i/stride*n;
     const a=row+j,b=row+(j+1)%n;
     idx.push(a,a+n,b,b,a+n,b+n)
    }
   }
   centre.multiplyScalar(1/n);
   if(prev)stems.push(new T.Line3(prev,centre));
   prev=centre
  }
 }
 const out=core(hostLeaves),count=byte(),middleVertices=out.p.length;
 const v=new V(),normal=new V();
 for(let k=0;k<count;k++){
  // Keep the terminal leaf and one of its two secondary sprays on compact.
  if(compact&&k%3===2){cursor+=18;continue}
  const base=point(),tip=point(),span=point();
  const start=out.p.length/3;
  const phase=(k*.754877666+.238)%1;
  const slot=name==='flower'?2:phase<.48?0:1;
  const sun=.7+.31*(base.y-floor)/(top-floor)+.124*phase;
  for(let end=0;end<2;end++)for(let edge=-1;edge<=1;edge++){
   // Bend the two flanks away from their shared rib. Each varied card is
   // anchored to the generated shoot and bounded in the 10 m stand frame.
   const side=Math.abs(edge);
   v.lerpVectors(base,tip,end+side*(.085-end*.24));
   v.addScaledVector(span,edge*(.97+.11*(phase-.5)));
   v.y=Math.min(top,Math.max(floor,v.y-side*(.14+.13*phase)));
   const r=Math.hypot(v.x,v.z);
   if(r>spread){v.x*=spread/r;v.z*=spread/r}
   out.p.push(v.x,v.y,v.z);
   normal.set(v.x*.79,1.26+(v.y-6.5)*.41+end*.43-side*.56,v.z*.79).addScaledVector(span,.61*edge).normalize();
   out.n.push(normal.x,normal.y,normal.z);out.c.push(sun*(end?1.08:.69),phase,0);
   out.uv.push(.125+.25*slot+.122*edge,end?.994:.5546875)
  }
  for(let j=start;j<start+2;j++)out.i.push(j,j+1,j+4,j,j+4,j+3)
 }
 if(cursor!==d.length)throw Error('Unexpected canopy geometry');
 seat(out,stems,compact?out.p.length:middleVertices,floor);
 const wood=geometry(name+' / trunk',pos,col,idx);
 const leaves=geometry(name+' / leaves',out.p,out.c,out.i,out.n,out.uv);
 return {wood,leaves}
}

export function createGrove(view,P){
 const started=performance.now();
 const enabled=new URLSearchParams(globalThis.location?.search||'').get('trees')!=='0';
 const pairs=[];
 let active=false,disposed=false;
 const stats={enabled,active:false,templates:0,bytes:0,extraDrawCalls:0,initMs:0,
  get trees(){let n=0;if(active)for(const p of pairs)if(p.trunk.visible)n+=p.trunk.count;return n},
  get triangles(){let n=0;if(active)for(const p of pairs)if(p.trunk.visible)n+=p.trunk.count*p.tris;return n},
  get originalTriangles(){let n=0;if(active)for(const p of pairs)if(p.trunk.visible)n+=p.trunk.count*p.original;return n}
 };
 function apply(on){
  if(on===active||disposed)return;
  for(const p of pairs){
   if(p.trunk.geometry===(on?p.oldTrunk:p.wood))p.trunk.geometry=on?p.wood:p.oldTrunk;
   if(p.crown.geometry===(on?p.oldCrown:p.leaves))p.crown.geometry=on?p.leaves:p.oldCrown
  }
  active=stats.active=on
 }
 if(enabled){
  for(const name of Object.keys(templates)){
   // Both meshes have the same host name. Only the foliage has the atlas.
   const group=view.scene.children.filter(m=>m.isInstancedMesh&&m.name==='五山 · '+name+' 0');
   const crown=group.find(m=>m.geometry.attributes.uv&&m.material.map);
   const trunk=group.find(m=>m!==crown);
   if(group.length!==2||!trunk||!crown||trunk.instanceMatrix!==crown.instanceMatrix||
      !trunk.geometry.index||!crown.geometry.index||!crown.geometry.attributes.color||
      !crown.geometry.attributes.normal||crown.geometry.name?.startsWith('EZ-Tree'))continue;
   const oldTrunk=trunk.geometry,oldCrown=crown.geometry;
   const {wood,leaves}=rebuild(name,oldCrown);
   stats.bytes+=geometryBytes(wood)+geometryBytes(leaves);
   pairs.push({trunk,crown,oldTrunk,oldCrown,wood,leaves,
     tris:triangleCount(wood)+triangleCount(leaves),original:triangleCount(oldTrunk)+triangleCount(oldCrown)})
  }
 }
 stats.templates=pairs.length;stats.initMs=performance.now()-started;
 const bounds=P?.bounds;
 function update(rig,game,dt,reset){
  if(disposed||!pairs.length)return;
  const inSector=!bounds||rig.x>=bounds[0]&&rig.z>=bounds[1]&&rig.x<=bounds[2]&&rig.z<=bounds[3];
  // Host bands use horizontal distances. Switch back to stock geometry on an
  // overview so an elevated camera cannot pay for unseen high-detail crowns.
  apply(inSector&&rig.d<(active?68:56))
 }
 update.dispose=()=>{
  if(disposed)return;
  apply(false);disposed=true;
  for(const p of pairs){p.wood.dispose();p.leaves.dispose()}
  pairs.length=0;stats.bytes=0
 };
 update.stats=stats;
 return update
}



